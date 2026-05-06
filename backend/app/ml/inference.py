"""
Multi-Model ML Inference Layer — NASA CMAPSS Trained Models
============================================================
Loads all pre-trained Scikit-Learn models from disk and provides:
  - detect_anomaly()          → IsolationForest predictions
  - predict_rul()             → Default model RUL prediction
  - predict_rul_all_models()  → All models predict simultaneously (benchmark)
  - get_model_info()          → Active model metadata
  - get_all_models_info()     → All models with metrics
  - compute_statistics()      → RMS, Kurtosis, Peak-to-Peak, Crest Factor
  - compute_fft()             → FFT spectrum of vibration data

Falls back to rule-based logic if models are not yet trained.
"""

import os
import json
import logging
import numpy as np
import joblib
from scipy import stats as scipy_stats

logger = logging.getLogger(__name__)

# --- Paths ---
MODELS_DIR   = os.path.join(os.path.dirname(__file__), "models")
ANOMALY_PATH = os.path.join(MODELS_DIR, "anomaly_model.pkl")
SCALER_PATH  = os.path.join(MODELS_DIR, "scaler.pkl")
STD_SCALER_PATH = os.path.join(MODELS_DIR, "standard_scaler.pkl")
META_PATH    = os.path.join(MODELS_DIR, "meta.json")

# --- Global state ---
_anomaly_model = None
_minmax_scaler = None
_standard_scaler = None
_meta = None
_feature_cols = None
_models_loaded = False
_rul_models = {}          # {key: model_object}
_active_model_key = None  # which model drives the main RUL display


def load_models():
    """Load all trained models from disk."""
    global _anomaly_model, _minmax_scaler, _standard_scaler, _meta
    global _feature_cols, _models_loaded, _rul_models, _active_model_key

    if not all(os.path.exists(p) for p in [ANOMALY_PATH, SCALER_PATH, META_PATH]):
        logger.warning("Trained model files not found. Using rule-based fallback. Run `python -m app.ml.train` to train.")
        return False

    try:
        _anomaly_model = joblib.load(ANOMALY_PATH)
        _minmax_scaler = joblib.load(SCALER_PATH)
        if os.path.exists(STD_SCALER_PATH):
            _standard_scaler = joblib.load(STD_SCALER_PATH)

        with open(META_PATH) as f:
            _meta = json.load(f)

        _feature_cols = _meta["feature_cols"]
        _active_model_key = _meta.get("default_model", "gradient_boosting")

        # Load all RUL models
        models_info = _meta.get("models", {})
        for key, info in models_info.items():
            if info.get("file"):
                model_path = os.path.join(MODELS_DIR, info["file"])
                if os.path.exists(model_path):
                    _rul_models[key] = joblib.load(model_path)
                    logger.info(f"  ✓ Loaded {info['display_name']} (RMSE={info.get('rmse')})")

        _models_loaded = True
        logger.info(f"✓ {len(_rul_models)} ML models loaded. Default: {_active_model_key}")
        return True
    except Exception as e:
        logger.error(f"Failed to load models: {e}. Falling back to rule-based logic.")
        return False


# Attempt to load on import
load_models()


# --- Sensor buffer for rolling features ---
_sensor_buffer: list[dict] = []
# Extended buffer for statistics and FFT
_vibration_buffer: list[float] = []
_temperature_buffer: list[float] = []
_pressure_buffer: list[float] = []
STATS_BUFFER_SIZE = 128  # ~64 seconds at 500ms


def update_sensor_buffer(temperature: float, vibration: float, pressure: float):
    """Append current reading to rolling buffers."""
    global _sensor_buffer, _vibration_buffer, _temperature_buffer, _pressure_buffer

    _sensor_buffer.append({
        "temperature": temperature,
        "vibration": vibration,
        "pressure": pressure,
    })
    if len(_sensor_buffer) > 5:
        _sensor_buffer.pop(0)

    _vibration_buffer.append(vibration)
    _temperature_buffer.append(temperature)
    _pressure_buffer.append(pressure)
    if len(_vibration_buffer) > STATS_BUFFER_SIZE:
        _vibration_buffer.pop(0)
        _temperature_buffer.pop(0)
        _pressure_buffer.pop(0)


def _build_feature_vector(temperature: float, vibration: float, pressure: float) -> np.ndarray:
    """
    Map live telemetry → CMAPSS feature vector.

    Sensor mapping (from training metadata):
      temperature → s4  (engine heat proxy)
      vibration   → s9  (mechanical stress proxy)
      pressure    → s2  (pressure inlet proxy)

    All other CMAPSS sensors are filled with their training-set mean.
    """
    if not _models_loaded or _minmax_scaler is None:
        return None

    n_features = _minmax_scaler.n_features_in_
    base = (_minmax_scaler.data_min_ + _minmax_scaler.data_max_) / 2.0
    vec = base.copy()

    n_sensors = len(_meta["selected_sensors"])
    live = {"s4": temperature, "s9": vibration, "s2": pressure}

    for sensor_name, live_val in live.items():
        if sensor_name in _feature_cols[:n_sensors]:
            idx = _feature_cols.index(sensor_name)
            vec[idx] = live_val

            roll_mean_key = f"{sensor_name}_roll_mean"
            roll_std_key  = f"{sensor_name}_roll_std"

            # map sensor name back to telemetry key
            reverse_map = {"s4": "temperature", "s9": "vibration", "s2": "pressure"}
            telem_key = reverse_map.get(sensor_name)

            if telem_key and len(_sensor_buffer) > 0:
                vals = [b[telem_key] for b in _sensor_buffer]
                if roll_mean_key in _feature_cols:
                    vec[_feature_cols.index(roll_mean_key)] = float(np.mean(vals))
                if roll_std_key in _feature_cols:
                    vec[_feature_cols.index(roll_std_key)] = float(np.std(vals)) if len(vals) > 1 else 0.0

    return vec.reshape(1, -1)


def _get_scaled_input(vec: np.ndarray, model_key: str):
    """Return the correctly scaled input for a given model."""
    models_info = _meta.get("models", {})
    info = models_info.get(model_key, {})
    needs_std = info.get("needs_standard_scaler", False)

    if needs_std and _standard_scaler is not None:
        return _standard_scaler.transform(vec)
    return _minmax_scaler.transform(vec)


# =============================================================
# PUBLIC API
# =============================================================

def set_active_model(model_key: str) -> bool:
    """Change which model drives the main RUL display."""
    global _active_model_key
    if model_key in _rul_models:
        _active_model_key = model_key
        return True
    return False


def get_active_model() -> str:
    return _active_model_key or "gradient_boosting"


def detect_anomaly(vibration: float, temperature: float, pressure: float):
    """
    Detects anomalies using a trained IsolationForest model.
    Returns: (status, score)
      status: "Normal" | "Warning" | "Critical"
      score:  anomaly score (higher = more anomalous)
    """
    update_sensor_buffer(temperature, vibration, pressure)

    if not _models_loaded:
        return _rule_based_anomaly(vibration, temperature, pressure)

    try:
        vec = _build_feature_vector(temperature, vibration, pressure)
        scaled = _minmax_scaler.transform(vec)
        prediction = _anomaly_model.predict(scaled)[0]
        raw_score  = _anomaly_model.score_samples(scaled)[0]

        normalized = float(np.clip((raw_score + 0.8) / 1.0, 0.0, 1.0))
        normalized = 1.0 - normalized

        if prediction == -1 and normalized > 0.6:
            return "Critical", round(normalized, 2)
        elif prediction == -1 and normalized > 0.35:
            return "Warning", round(normalized, 2)
        else:
            return "Normal", round(normalized, 2)
    except Exception as e:
        logger.error(f"Anomaly inference failed: {e}")
        return _rule_based_anomaly(vibration, temperature, pressure)


def predict_rul(vibration: float, temperature: float, current_rul: int) -> int:
    """Predicts RUL using the currently active model."""
    if not _models_loaded or _active_model_key not in _rul_models:
        return _rule_based_rul(vibration, temperature, current_rul)

    try:
        vec = _build_feature_vector(temperature, vibration, 115.0)
        scaled = _get_scaled_input(vec, _active_model_key)
        model = _rul_models[_active_model_key]
        predicted_cycles = float(model.predict(scaled)[0])

        rul_cap = _meta.get("rul_cap", 125)
        rul_hours = int((predicted_cycles / rul_cap) * 5000)
        return min(current_rul, rul_hours) if current_rul < 4999 else rul_hours
    except Exception as e:
        logger.error(f"RUL inference failed: {e}")
        return _rule_based_rul(vibration, temperature, current_rul)


def predict_rul_all_models(vibration: float, temperature: float) -> dict:
    """Predict RUL with ALL loaded models — for benchmark comparison."""
    results = {}
    if not _models_loaded:
        return results

    try:
        vec = _build_feature_vector(temperature, vibration, 115.0)
        rul_cap = _meta.get("rul_cap", 125)

        for key, model in _rul_models.items():
            try:
                scaled = _get_scaled_input(vec, key)
                predicted_cycles = float(model.predict(scaled)[0])
                rul_hours = int((predicted_cycles / rul_cap) * 5000)
                results[key] = max(0, rul_hours)
            except Exception as e:
                logger.error(f"Prediction failed for {key}: {e}")
                results[key] = None
    except Exception as e:
        logger.error(f"Feature vector build failed: {e}")

    return results


def get_model_info() -> dict:
    """Returns metadata about the currently active model."""
    if _meta:
        active_info = _meta.get("models", {}).get(_active_model_key, {})
        return {
            "status": "loaded",
            "active_model": _active_model_key,
            "rul_model": active_info.get("display_name", _active_model_key),
            "anomaly_model": _meta.get("anomaly_model"),
            "dataset": _meta.get("dataset"),
            "rul_rmse": active_info.get("rmse"),
            "rul_mae": active_info.get("mae"),
            "rul_r2": active_info.get("r2"),
            "trained_at": _meta.get("trained_at"),
            "n_train": _meta.get("n_train"),
            "n_test": _meta.get("n_test"),
        }
    return {
        "status": "fallback",
        "active_model": None,
        "rul_model": "Rule-based (model not trained yet)",
        "anomaly_model": "Rule-based (model not trained yet)",
        "dataset": "N/A — run `python -m app.ml.train` to train",
        "rul_rmse": None, "rul_mae": None, "rul_r2": None,
        "trained_at": None, "n_train": None, "n_test": None,
    }


def get_all_models_info() -> dict:
    """Returns metadata for ALL trained models."""
    if not _meta:
        return {"models": {}, "default_model": None}

    return {
        "default_model": _meta.get("default_model"),
        "active_model": _active_model_key,
        "dataset": _meta.get("dataset"),
        "trained_at": _meta.get("trained_at"),
        "n_train": _meta.get("n_train"),
        "n_test": _meta.get("n_test"),
        "rul_cap": _meta.get("rul_cap"),
        "models": _meta.get("models", {}),
    }


def compute_statistics() -> dict:
    """
    Compute statistical indicators from recent sensor buffers:
    - RMS (Root Mean Square)
    - Kurtosis
    - Peak-to-Peak
    - Crest Factor
    """
    result = {}
    for name, buf in [("vibration", _vibration_buffer), ("temperature", _temperature_buffer), ("pressure", _pressure_buffer)]:
        if len(buf) < 3:
            result[name] = {"rms": 0, "kurtosis": 0, "peak_to_peak": 0, "crest_factor": 0}
            continue

        arr = np.array(buf)
        rms = float(np.sqrt(np.mean(arr ** 2)))
        kurt = float(scipy_stats.kurtosis(arr, fisher=True))
        p2p = float(np.max(arr) - np.min(arr))
        peak = float(np.max(np.abs(arr)))
        crest = peak / rms if rms > 0 else 0

        result[name] = {
            "rms": round(rms, 4),
            "kurtosis": round(kurt, 4),
            "peak_to_peak": round(p2p, 4),
            "crest_factor": round(crest, 4),
        }

    return result


def compute_fft() -> dict:
    """
    Compute FFT spectrum of the vibration signal buffer.
    Returns frequency bins and magnitudes for the vibration channel.
    """
    if len(_vibration_buffer) < 8:
        return {"frequencies": [], "magnitudes": [], "n_samples": 0}

    arr = np.array(_vibration_buffer)
    n = len(arr)
    # Sampling rate: 2 Hz (one sample every 500ms)
    fs = 2.0

    # Remove DC component
    arr = arr - np.mean(arr)

    # Apply Hanning window
    window = np.hanning(n)
    arr_windowed = arr * window

    # FFT
    fft_vals = np.fft.rfft(arr_windowed)
    freqs = np.fft.rfftfreq(n, d=1.0/fs)
    magnitudes = 2.0 / n * np.abs(fft_vals)

    return {
        "frequencies": [round(f, 4) for f in freqs.tolist()],
        "magnitudes": [round(m, 6) for m in magnitudes.tolist()],
        "n_samples": n,
        "sampling_rate": fs,
    }


# --- Fallback rule-based logic ---

def _rule_based_anomaly(vibration: float, temperature: float, pressure: float):
    import random
    score = 0.0
    if temperature > 105: score += 0.8
    elif temperature > 95: score += 0.3
    if vibration > 0.30:   score += 0.7
    elif vibration > 0.15: score += 0.3
    if pressure < 100 or pressure > 130: score += 0.5
    score += random.uniform(-0.1, 0.1)
    if score > 0.8:   return "Critical", round(score, 2)
    elif score > 0.4: return "Warning",  round(score, 2)
    return "Normal", round(score, 2)


def _rule_based_rul(vibration: float, temperature: float, current_rul: int) -> int:
    rate = 1
    if temperature > 105: rate += 10
    if vibration > 0.30:  rate += 15
    return max(0, current_rul - rate)
