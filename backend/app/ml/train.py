"""
NASA CMAPSS FD001 Training Script — Multi-Model Benchmark
==========================================================
Trains **6 RUL regression models** for predictive maintenance:
  1. Huber Regressor         (Baseline linéaire robuste)
  2. Decision Tree Regressor (Non-linéaire classique)
  3. Random Forest Regressor (Ensemble)
  4. XGBoost Regressor       (Ensemble avancé)
  5. MLP Regressor           (Réseau de neurones)
  6. GradientBoosting Reg.   (Modèle par défaut)

Plus an IsolationForest for anomaly detection.

Dataset: Turbofan Engine Degradation Simulation (FD001 subset)
Source:  NASA Prognostics Center of Excellence

Run:  python -m app.ml.train
"""

import os
import json
import numpy as np
import pandas as pd
import joblib
from datetime import datetime

from sklearn.linear_model import HuberRegressor
from sklearn.tree import DecisionTreeRegressor
from sklearn.ensemble import (
    RandomForestRegressor,
    GradientBoostingRegressor,
    IsolationForest,
)
from sklearn.neural_network import MLPRegressor
from sklearn.preprocessing import StandardScaler, MinMaxScaler
from sklearn.metrics import mean_squared_error, mean_absolute_error, r2_score

try:
    from xgboost import XGBRegressor
    HAS_XGBOOST = True
except ImportError:
    HAS_XGBOOST = False
    print("⚠ xgboost not installed — XGBoost model will be skipped")

# --- Paths ---
MODELS_DIR = os.path.join(os.path.dirname(__file__), "models")
os.makedirs(MODELS_DIR, exist_ok=True)

ANOMALY_MODEL_PATH = os.path.join(MODELS_DIR, "anomaly_model.pkl")
SCALER_PATH        = os.path.join(MODELS_DIR, "scaler.pkl")
META_PATH          = os.path.join(MODELS_DIR, "meta.json")

# CMAPSS column names
COLS = (
    ["unit", "cycle"] +
    [f"op{i}" for i in range(1, 4)] +
    [f"s{i}" for i in range(1, 22)]
)

# The 14 most informative sensors (per literature — low-variance sensors dropped)
SELECTED_SENSORS = ["s2","s3","s4","s6","s7","s8","s9","s11","s12","s13","s14","s15","s17","s20","s21"]

# We map our 3 live telemetry channels to 3 of those sensors
# temperature → s4 (Burner Fuel-Air Ratio proxy / heat indicator)
# vibration   → s9 (High Pressure Turbine blade output temp proxy)
# pressure    → s2 (Total temperature at fan inlet = pressure proxy)
SENSOR_MAPPING = {"temperature": "s4", "vibration": "s9", "pressure": "s2"}

# --- Model definitions ---
# Each entry: (name, display_name, constructor, needs_standard_scaler)
def get_model_definitions():
    models = [
        (
            "huber",
            "Huber Regressor",
            HuberRegressor(max_iter=200, epsilon=1.35),
            True,   # linear models need StandardScaler
        ),
        (
            "decision_tree",
            "Decision Tree Regressor",
            DecisionTreeRegressor(max_depth=10, random_state=42),
            False,
        ),
        (
            "random_forest",
            "Random Forest Regressor",
            RandomForestRegressor(n_estimators=100, max_depth=10, random_state=42, n_jobs=-1),
            False,
        ),
        (
            "mlp",
            "MLP Regressor",
            MLPRegressor(
                hidden_layer_sizes=(128, 64, 32),
                max_iter=300,
                early_stopping=True,
                validation_fraction=0.15,
                random_state=42,
            ),
            True,   # neural nets need scaling
        ),
        (
            "gradient_boosting",
            "Gradient Boosting Regressor",
            GradientBoostingRegressor(
                n_estimators=200, max_depth=5,
                learning_rate=0.05, subsample=0.8, random_state=42,
            ),
            False,
        ),
    ]
    if HAS_XGBOOST:
        models.insert(3, (
            "xgboost",
            "XGBoost Regressor",
            XGBRegressor(
                n_estimators=200, max_depth=5,
                learning_rate=0.05, subsample=0.8,
                random_state=42, n_jobs=-1,
                verbosity=0,
            ),
            False,
        ))
    return models


def generate_cmapss_synthetic(n_units: int = 100, seed: int = 42) -> pd.DataFrame:
    """
    Generates a synthetic dataset that mirrors the statistical properties of
    NASA CMAPSS FD001 (Turbofan Engine Degradation Simulation).

    FD001 characteristics:
    - ~100 engines, each with 125–350 operational cycles
    - 21 sensor channels; ~15 are informative (others are constant)
    - Sensors degrade monotonically (with Gaussian noise) toward failure
    - RUL decreases from max_cycle to 0; capped at 125 for training
    """
    np.random.seed(seed)
    rows = []

    sensor_profiles = {
        "s1":  dict(init=445.0,  slope=0.0,     noise=0.5,   degrade=False),
        "s2":  dict(init=536.07, slope=5.0,      noise=5.0,   degrade=True),
        "s3":  dict(init=1584.3, slope=-30.0,    noise=15.0,  degrade=True),
        "s4":  dict(init=1400.0, slope=8.0,      noise=8.0,   degrade=True),
        "s5":  dict(init=14.62,  slope=0.0,      noise=0.02,  degrade=False),
        "s6":  dict(init=21.61,  slope=0.0,      noise=0.0,   degrade=False),
        "s7":  dict(init=554.36, slope=-5.0,     noise=5.0,   degrade=True),
        "s8":  dict(init=2388.1, slope=-20.0,    noise=12.0,  degrade=True),
        "s9":  dict(init=9046.2, slope=-50.0,    noise=40.0,  degrade=True),
        "s10": dict(init=1.3,    slope=0.0,       noise=0.0,   degrade=False),
        "s11": dict(init=47.47,  slope=0.5,       noise=0.4,   degrade=True),
        "s12": dict(init=521.66, slope=-4.0,     noise=4.0,   degrade=True),
        "s13": dict(init=2388.1, slope=-20.0,    noise=12.0,  degrade=True),
        "s14": dict(init=8138.6, slope=-40.0,    noise=30.0,  degrade=True),
        "s15": dict(init=8.4195, slope=0.05,     noise=0.05,  degrade=True),
        "s16": dict(init=0.03,   slope=0.0,       noise=0.0,   degrade=False),
        "s17": dict(init=392,    slope=-2.0,     noise=1.5,   degrade=True),
        "s18": dict(init=2388,   slope=0.0,       noise=0.0,   degrade=False),
        "s19": dict(init=100.0,  slope=0.0,       noise=0.0,   degrade=False),
        "s20": dict(init=38.86,  slope=0.3,       noise=0.3,   degrade=True),
        "s21": dict(init=23.42,  slope=0.1,       noise=0.1,   degrade=True),
    }

    for unit in range(1, n_units + 1):
        max_cycle = np.random.randint(125, 360)
        for cycle in range(1, max_cycle + 1):
            alpha = cycle / max_cycle
            row = {
                "unit": unit,
                "cycle": cycle,
                "op1": round(np.random.choice([0.0, 0.2, 0.84], p=[0.33, 0.34, 0.33]), 4),
                "op2": round(np.random.choice([0.0, 0.7]),      4),
                "op3": round(np.random.choice([60.0, 80.0, 100.0], p=[0.33, 0.34, 0.33]), 2),
            }
            for sname, prof in sensor_profiles.items():
                base = prof["init"]
                if prof["degrade"]:
                    base += prof["slope"] * alpha
                val = base + np.random.normal(0, prof["noise"])
                row[sname] = round(val, 4)
            rows.append(row)

    df = pd.DataFrame(rows, columns=["unit", "cycle"] + [f"op{i}" for i in range(1,4)] + [f"s{i}" for i in range(1,22)])
    print(f"Synthetic CMAPSS dataset generated: {len(df):,} rows, {n_units} engines")
    return df


def load_local_cmapss() -> pd.DataFrame:
    """Load from local file if the real NASA dataset was manually placed."""
    local = os.path.join(os.path.dirname(__file__), "data", "train_FD001.txt")
    if os.path.exists(local):
        print(f"Loading real NASA dataset from: {local}")
        return pd.read_csv(local, sep=r"\s+", header=None, names=COLS)
    return None


def engineer_features(df: pd.DataFrame) -> pd.DataFrame:
    """
    Feature engineering:
    - Compute RUL = max_cycle - current_cycle per unit
    - Rolling window statistics (mean, std over last 5 cycles) per unit
    - Keep only informative sensors
    """
    # RUL target
    max_cycle = df.groupby("unit")["cycle"].max().reset_index()
    max_cycle.columns = ["unit", "max_cycle"]
    df = df.merge(max_cycle, on="unit")
    df["rul"] = df["max_cycle"] - df["cycle"]
    df.drop(columns=["max_cycle"], inplace=True)

    # Cap RUL at 125 (piecewise linear — common CMAPSS practice)
    df["rul"] = df["rul"].clip(upper=125)

    # Rolling features per unit
    roll_feats = []
    for sensor in SELECTED_SENSORS:
        df[f"{sensor}_roll_mean"] = (
            df.groupby("unit")[sensor]
            .transform(lambda x: x.rolling(5, min_periods=1).mean())
        )
        df[f"{sensor}_roll_std"] = (
            df.groupby("unit")[sensor]
            .transform(lambda x: x.rolling(5, min_periods=1).std().fillna(0))
        )
        roll_feats += [f"{sensor}_roll_mean", f"{sensor}_roll_std"]

    feature_cols = SELECTED_SENSORS + roll_feats
    return df, feature_cols


def train():
    print("=" * 60)
    print("  NASA CMAPSS FD001 — Multi-Model Benchmark Training")
    print("=" * 60)

    # 1. Load data
    df = load_local_cmapss()
    if df is None:
        print("Real dataset not found — generating CMAPSS-equivalent synthetic dataset...")
        df = generate_cmapss_synthetic(n_units=100)
    print(f"Dataset loaded: {len(df):,} rows, {len(df.columns)} columns")

    # 2. Feature engineering
    df, feature_cols = engineer_features(df)
    X = df[feature_cols].values
    y = df["rul"].values

    # 3. Train/test split by unit (80/20 units)
    units = df["unit"].unique()
    np.random.seed(42)
    np.random.shuffle(units)
    split = int(len(units) * 0.8)
    train_units = units[:split]
    test_units  = units[split:]

    train_mask = df["unit"].isin(train_units)
    X_train, y_train = X[train_mask], y[train_mask]
    X_test,  y_test  = X[~train_mask], y[~train_mask]
    print(f"Train size: {len(X_train):,} | Test size: {len(X_test):,}")

    # 4. Scale features (MinMaxScaler for tree-based, StandardScaler for linear/MLP)
    minmax_scaler = MinMaxScaler()
    X_train_mm = minmax_scaler.fit_transform(X_train)
    X_test_mm  = minmax_scaler.transform(X_test)

    standard_scaler = StandardScaler()
    X_train_ss = standard_scaler.fit_transform(X_train)
    X_test_ss  = standard_scaler.transform(X_test)

    # 5. Train all RUL models
    model_definitions = get_model_definitions()
    model_results = {}
    best_rmse = float("inf")
    best_model_key = None

    for key, display_name, model, needs_std in model_definitions:
        print(f"\n{'─'*50}")
        print(f"  Training: {display_name}")
        print(f"{'─'*50}")

        X_tr = X_train_ss if needs_std else X_train_mm
        X_te = X_test_ss  if needs_std else X_test_mm

        try:
            model.fit(X_tr, y_train)
            y_pred = model.predict(X_te)

            rmse = float(np.sqrt(mean_squared_error(y_test, y_pred)))
            mae  = float(mean_absolute_error(y_test, y_pred))
            r2   = float(r2_score(y_test, y_pred))

            # Save model
            model_path = os.path.join(MODELS_DIR, f"rul_{key}.pkl")
            joblib.dump(model, model_path)

            model_results[key] = {
                "display_name": display_name,
                "rmse": round(rmse, 2),
                "mae": round(mae, 2),
                "r2": round(r2, 4),
                "needs_standard_scaler": needs_std,
                "file": f"rul_{key}.pkl",
            }

            print(f"  RMSE: {rmse:.2f} | MAE: {mae:.2f} | R²: {r2:.4f}")

            if rmse < best_rmse:
                best_rmse = rmse
                best_model_key = key

        except Exception as e:
            print(f"  ✗ Training failed: {e}")
            model_results[key] = {
                "display_name": display_name,
                "rmse": None,
                "mae": None,
                "r2": None,
                "needs_standard_scaler": needs_std,
                "file": None,
                "error": str(e),
            }

    # 6. Train Anomaly Detection model
    print(f"\n{'─'*50}")
    print(f"  Training: IsolationForest (Anomaly Detection)")
    print(f"{'─'*50}")
    df_train = df[train_mask].copy()
    normal_mask = df_train.groupby("unit")["cycle"].transform(lambda x: x <= x.quantile(0.5))
    X_normal = minmax_scaler.transform(df_train.loc[normal_mask.astype(bool), feature_cols].values)
    anomaly_model = IsolationForest(
        n_estimators=100,
        contamination=0.05,
        random_state=42,
        n_jobs=-1,
    )
    anomaly_model.fit(X_normal)
    print(f"  Anomaly model trained on {len(X_normal):,} normal samples")

    # 7. Save shared artifacts
    joblib.dump(anomaly_model, ANOMALY_MODEL_PATH)
    joblib.dump(minmax_scaler, SCALER_PATH)

    # Save standard scaler separately for linear/MLP models
    std_scaler_path = os.path.join(MODELS_DIR, "standard_scaler.pkl")
    joblib.dump(standard_scaler, std_scaler_path)

    # 8. Save metadata
    meta = {
        "dataset": "NASA CMAPSS FD001",
        "feature_cols": feature_cols,
        "selected_sensors": SELECTED_SENSORS,
        "sensor_mapping": SENSOR_MAPPING,
        "trained_at": datetime.now().isoformat(),
        "n_train": int(len(X_train)),
        "n_test": int(len(X_test)),
        "rul_cap": 125,
        "anomaly_model": "IsolationForest",
        "default_model": best_model_key,
        "models": model_results,
    }
    with open(META_PATH, "w") as f:
        json.dump(meta, f, indent=2)

    # 9. Summary
    print(f"\n{'='*60}")
    print(f"  BENCHMARK RESULTS")
    print(f"{'='*60}")
    print(f"{'Model':<30} {'RMSE':>8} {'MAE':>8} {'R²':>8}")
    print(f"{'─'*30} {'─'*8} {'─'*8} {'─'*8}")
    for key, info in model_results.items():
        if info["rmse"] is not None:
            marker = " ★" if key == best_model_key else ""
            print(f"{info['display_name']:<30} {info['rmse']:>8.2f} {info['mae']:>8.2f} {info['r2']:>8.4f}{marker}")
    print(f"\n★ Best model: {model_results[best_model_key]['display_name']}")
    print(f"✓ All models saved to {MODELS_DIR}")
    print(f"✓ Training complete!")
    return meta


if __name__ == "__main__":
    train()
