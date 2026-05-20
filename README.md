# Plateforme Intégrée de Maintenance Prédictive par l'IA

Full-stack predictive maintenance platform for industrial rotating machines — real-time telemetry, vibration analysis, anomaly detection, fault classification, RUL prognosis, and an embedded LLM assistant.

Built around the SCADA-style separation **Configuration → Supervision**: declare your machines, sensors, and thresholds first, then watch them live.

---

## Highlights

- **Real-time pipeline** — WebSocket telemetry stream at 500 ms, FFT spectrum, statistical indicators (RMS, Kurtosis, Peak-to-Peak, Crest Factor).
- **Six trained RUL regressors** — Huber, Decision Tree, Random Forest, MLP, Gradient Boosting, XGBoost. Trained on **NASA CMAPSS FD001** (19 500 train / 5 204 test). XGBoost active by default (RMSE 18.75, R² 0.782).
- **Anomaly detection** — IsolationForest, three severity levels (Normal / Warning / Critical), trained on the healthy phase of CMAPSS units.
- **Fault classification** — rule-based FFT-signature classifier identifying the four classical rotating-machine faults: **déséquilibre** (1×f₀), **désalignement** (2×f₀), **défaut de roulement** (HF ≥ 5×f₀), **desserrage** (0.5×f₀).
- **Embedded AI assistant** — DeepSeek-powered chat widget that streams answers in French and receives the live platform state as context, so it can explain the actual telemetry/RUL/fault the user is looking at.
- **Mobile-responsive UI** — slide-out drawer navigation, touch-friendly controls, full-screen chat on phones.

---

## Screenshots

### Analyse Vibratoire — FFT spectrum & sensor thresholds
![Monitoring](screenshots/monitoring.png)

### Benchmark des modèles RUL
![Benchmark](screenshots/benchmark.png)

### Pronostic & RUL — health index, active model
![Pronostic](screenshots/pronostic.png)

### Journal des événements
![Logs](screenshots/logs.png)

---

## Architecture

```
┌──────────────────────────┐         WebSocket (500 ms)        ┌───────────────────────┐
│  Frontend  (Next.js 16)  │ ◀───────────────────────────────▶ │  Backend  (FastAPI)   │
│  React 19 · Zustand      │             REST                  │  ML inference loop    │
│  Tailwind · Recharts     │ ◀───────────────────────────────▶ │  IsolationForest      │
│                          │     SSE  (/api/v1/chat)           │  6× RUL regressors    │
│  ChatWidget ─────────────┼─────────────────────────────────▶ │  Fault classifier     │
└──────────────────────────┘                                   │  SQLAlchemy ORM       │
                                                               └──────────┬────────────┘
                                                                          │
                                                          ┌───────────────┴────────────┐
                                                          │ SQLite (or TimescaleDB)    │
                                                          │ Machines · Sensors · Alerts│
                                                          │ FaultEvents · Logs         │
                                                          └────────────────────────────┘
```

The dashboard is split in two functional blocks:

| Block | Pages | Purpose |
|---|---|---|
| **Configuration** | Capteurs · Défauts & Seuils · Modèles IA | Declare machines (with RPM), sensors, sampling rates, alarm thresholds; pick the active RUL model. |
| **Supervision** | Vue Globale · Analyse Vibratoire · Diagnostic · Pronostic & RUL · Journal | Live telemetry, FFT, statistical indicators, fault type, RUL countdown, event journal. |

---

## Tech stack

**Backend** — Python 3.11+ · FastAPI · SQLAlchemy · scikit-learn · XGBoost · scipy · websockets · httpx
**Frontend** — Next.js 16 (App Router) · React 19 · TypeScript · Tailwind v4 · Recharts · Zustand · Base UI
**Storage** — SQLite by default, TimescaleDB / PostgreSQL supported via `DATABASE_URL`
**Deployment** — Docker Compose

---

## Quick start

### Prerequisites
- Python 3.11+
- Node.js 20+
- (optional) Docker for the TimescaleDB profile

### 1. Backend

```bash
cd backend
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt

# Optional — enable the AI assistant
cp .env.example .env
# then edit .env and set DEEPSEEK_API_KEY=sk-...

uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

The API will be available at `http://localhost:8000` and the WebSocket at `ws://localhost:8000/ws/telemetry`. Interactive docs at `/docs`.

The pre-trained models in `backend/app/ml/models/` load automatically on startup. To retrain from scratch (requires the CMAPSS FD001 CSVs in `backend/app/ml/data/`):

```bash
python -m app.ml.train
```

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000`.

For LAN access from a phone, find your machine's IP (`ifconfig | grep inet`) and use `http://<lan-ip>:3000` — the chat widget and dashboard work the same.

### 3. Docker Compose (full stack)

```bash
docker-compose up --build
```

---

## API surface (selected)

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/v1/compressor/status` | Live health score, status, telemetry, fault |
| `GET` | `/api/v1/sensor/statistics` | RMS, Kurtosis, Peak-to-Peak, Crest |
| `GET` | `/api/v1/sensor/fft` | Frequency spectrum |
| `GET` | `/api/v1/models/list` | All trained models + metrics |
| `POST` | `/api/v1/models/select` | Set the active RUL model |
| `GET/POST/PATCH/DELETE` | `/api/v1/config/machines` | Machine CRUD |
| `GET/POST/PATCH/DELETE` | `/api/v1/config/sensors` | Sensor CRUD |
| `GET` | `/api/v1/diagnosis/current` | Current fault classification + FFT |
| `GET` | `/api/v1/diagnosis/history` | Past fault events |
| `GET` | `/api/v1/maintenance/logs` | Unified alert + operator-feedback journal |
| `POST` | `/api/v1/demo/inject-fault` | Trigger demo fault scenario |
| `POST` | `/api/v1/chat` | DeepSeek-backed SSE chat (live context) |
| `WS` | `/ws/telemetry` | Live telemetry broadcast |

---

## Model performance

Trained on NASA CMAPSS FD001 — 100 turbofan engines, 15 sensors retained (variance non nulle), 5-cycle rolling mean + std → 45 features, RUL capped at 125 cycles.

| Model | RMSE ↓ | MAE ↓ | R² ↑ |
|---|---:|---:|---:|
| Huber Regressor | 23.61 | 19.41 | 0.655 |
| Decision Tree | 26.28 | 16.59 | 0.573 |
| Random Forest | 19.64 | 13.57 | 0.762 |
| MLP | 19.45 | 13.41 | 0.766 |
| Gradient Boosting | 18.80 | 12.66 | 0.781 |
| **XGBoost ★** | **18.75** | **12.66** | **0.782** |

★ default active model.

---

## Fault classification

When the IsolationForest flags an anomaly, a rule-based classifier runs on the FFT spectrum and matches it against four signatures relative to the machine's fundamental rotation frequency `f₀ = RPM/60`:

| Fault | Signature | Typical cause |
|---|---|---|
| Déséquilibre | dominant peak at 1×f₀ | mass distribution imbalance on the rotor |
| Désalignement | dominant peak at 2×f₀ | shaft misalignment, coupling defect |
| Défaut de roulement | broadband HF energy ≥ 5×f₀ | bearing wear (proxy for BPFO/BPFI) |
| Desserrage | sub-harmonic 0.5×f₀ + elevated noise floor | loose mount, missing fasteners |

> **Note.** The simulated acquisition rate is 2 Hz (one sample / 500 ms). For the demo, the FFT buffer is interpreted cycle-indexed so all four signatures remain identifiable. A real industrial deployment for bearing diagnosis requires ≥ 2 kHz sampling.

---

## AI Assistant

The chat widget (bottom-right bubble) calls a server-side FastAPI route that proxies DeepSeek with streaming SSE. The DeepSeek API key never leaves the backend.

Each request injects the **current live state** — telemetry, RUL, detected fault, active model, page — into the system prompt, so the assistant can explain the values the user is currently looking at, not just generic documentation.

To enable it, set `DEEPSEEK_API_KEY` in `backend/.env`.

---

## Project layout

```
.
├── backend/
│   ├── app/
│   │   ├── main.py             # FastAPI app, WS, REST, background worker
│   │   ├── chat.py             # DeepSeek SSE chat endpoint
│   │   ├── models.py           # SQLAlchemy ORM
│   │   ├── schemas.py          # Pydantic schemas
│   │   ├── database.py
│   │   └── ml/
│   │       ├── inference.py    # Runtime inference + FFT + statistics
│   │       ├── train.py        # CMAPSS training pipeline
│   │       ├── fault_classifier.py
│   │       └── models/         # Pre-trained .pkl + meta.json
│   ├── requirements.txt
│   ├── Dockerfile
│   └── .env.example
├── frontend/
│   └── src/
│       ├── app/                # Next.js App Router pages
│       │   ├── page.tsx                # Vue Globale
│       │   ├── monitoring/             # Analyse Vibratoire
│       │   ├── diagnosis/              # Diagnostic
│       │   ├── pronostic/              # Pronostic & RUL
│       │   ├── logs/                   # Journal
│       │   └── config/{sensors,faults,models}/
│       ├── components/         # AppShell, Sidebar, Header, ChatWidget, ui/
│       ├── hooks/useWebSocket.ts
│       └── store/useStore.ts   # Zustand
├── screenshots/
├── docker-compose.yml
└── README.md
```

---

## License

Educational / academic project — Industrie 4.0 · 2026.
