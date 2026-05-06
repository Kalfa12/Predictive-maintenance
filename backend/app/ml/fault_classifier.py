"""
Rule-based fault classifier — classical vibration analysis signatures.

Identifies one of four standard rotating-machine faults from the FFT spectrum
produced by `inference.compute_fft()`:

  - imbalance     (déséquilibre)    : dominant peak at 1×f0
  - misalignment  (désalignement)   : dominant peak at 2×f0
  - bearing       (défaut roulement) : broadband HF energy above 5×f0
  - looseness     (desserrage)      : subharmonic 0.5×f0 + broadband floor

f0 is the rotational frequency = rpm / 60.

Note on sampling: with 500 ms telemetry the Nyquist frequency is 1 Hz, which is
below typical rotational fundamentals. For didactic purposes the buffer is
treated as cycle-indexed (one tick = one rotation cycle), so the FFT bins are
interpreted as harmonics of the rotational period rather than absolute Hz.
This is documented in the project report.
"""

from typing import Dict
import numpy as np

FAULT_LABELS_FR = {
    "imbalance": "Déséquilibre",
    "misalignment": "Désalignement",
    "bearing": "Défaut de roulement",
    "looseness": "Desserrage",
    "unknown": "Indéterminé",
}

FAULT_DESCRIPTIONS_FR = {
    "imbalance": "Pic dominant à 1× la fréquence de rotation. Cause typique : balourd, masse mal répartie sur le rotor.",
    "misalignment": "Pic dominant à 2× la fréquence de rotation. Cause typique : mauvais alignement des arbres.",
    "bearing": "Énergie large bande haute fréquence (≥5×f0). Cause typique : usure ou écaillage des roulements.",
    "looseness": "Sous-harmonique à 0.5×f0 avec bruit de fond élevé. Cause typique : fixation desserrée, jeu mécanique.",
    "unknown": "Anomalie détectée sans signature spectrale claire.",
}

CONFIDENCE_THRESHOLD = 0.15


def _band_energy(freqs: np.ndarray, mags: np.ndarray, f_low: float, f_high: float) -> float:
    mask = (freqs >= f_low) & (freqs <= f_high)
    if not np.any(mask):
        return 0.0
    return float(np.sum(mags[mask] ** 2))


def classify_fault(fft_result: Dict, rpm: float) -> Dict:
    """
    Classify the fault type from FFT result + machine RPM.

    Args:
        fft_result: dict with keys "frequencies", "magnitudes" (output of compute_fft).
        rpm: machine rotational speed in revolutions/minute.

    Returns:
        dict with: fault_type, confidence, dominant_freq_hz, label_fr, description.
    """
    freqs = np.array(fft_result.get("frequencies", []), dtype=float)
    mags = np.array(fft_result.get("magnitudes", []), dtype=float)

    if len(freqs) < 4 or len(mags) < 4 or rpm <= 0:
        return _build_response("unknown", 0.0, 0.0)

    f0 = rpm / 60.0
    f_max = float(freqs[-1]) if len(freqs) else 0.0
    if f_max <= 0:
        return _build_response("unknown", 0.0, 0.0)

    # Cycle-indexed reinterpretation: scale f0 into the available band so the
    # classifier still produces meaningful labels even when absolute Hz of f0
    # exceed Nyquist. We anchor f0 to 1/8 of f_max so harmonics 1×, 2×, 5×
    # all land inside the spectrum.
    if f0 > f_max / 2.0:
        f0_eff = f_max / 8.0
    else:
        f0_eff = f0

    total_energy = float(np.sum(mags ** 2)) or 1e-9

    band_width = max(f0_eff * 0.20, freqs[1] - freqs[0])

    e_1x = _band_energy(freqs, mags, f0_eff - band_width, f0_eff + band_width)
    e_2x = _band_energy(freqs, mags, 2 * f0_eff - band_width, 2 * f0_eff + band_width)
    e_05x = _band_energy(freqs, mags, max(0.0, 0.5 * f0_eff - band_width), 0.5 * f0_eff + band_width)
    e_hf = _band_energy(freqs, mags, 5 * f0_eff, f_max)

    scores = {
        "imbalance": e_1x / total_energy,
        "misalignment": e_2x / total_energy,
        "looseness": e_05x / total_energy,
        "bearing": e_hf / total_energy,
    }

    fault_type = max(scores, key=scores.get)
    confidence = scores[fault_type]

    # Dominant frequency = bin with max magnitude
    dominant_idx = int(np.argmax(mags))
    dominant_freq = float(freqs[dominant_idx])

    if confidence < CONFIDENCE_THRESHOLD:
        return _build_response("unknown", confidence, dominant_freq)

    return _build_response(fault_type, confidence, dominant_freq)


def _build_response(fault_type: str, confidence: float, dominant_freq_hz: float) -> Dict:
    return {
        "fault_type": fault_type,
        "confidence": round(float(confidence), 3),
        "dominant_freq_hz": round(float(dominant_freq_hz), 3),
        "label_fr": FAULT_LABELS_FR.get(fault_type, fault_type),
        "description": FAULT_DESCRIPTIONS_FR.get(fault_type, ""),
    }
