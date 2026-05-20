from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from app.database import engine, Base, get_db
from app import models, schemas
from app.ml.inference import (
    detect_anomaly, predict_rul, predict_rul_all_models,
    get_model_info, get_all_models_info, set_active_model,
    get_active_model, compute_statistics, compute_fft,
)
from app.ml.fault_classifier import classify_fault, FAULT_LABELS_FR
from app.chat import router as chat_router
import asyncio
import json
import random
from datetime import datetime

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

# Initialize DB tables
Base.metadata.create_all(bind=engine)

app = FastAPI(title="Plateforme Intégrée de Maintenance Prédictive par l'IA")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(chat_router)

# --- WebSocket Connection Manager ---
class ConnectionManager:
    def __init__(self):
        self.active_connections: list[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)

    def disconnect(self, websocket: WebSocket):
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)

    async def broadcast(self, message: str):
        dead = []
        for connection in self.active_connections:
            try:
                await connection.send_text(message)
            except Exception:
                dead.append(connection)
        for d in dead:
            self.disconnect(d)

manager = ConnectionManager()

# --- Global State ---
current_telemetry = {"temperature": 85.0, "vibration": 0.10, "pressure": 115.0}
current_rul = 4800
rul_history: list[dict] = []   # [{timestamp, rul}, ...] for trend chart
fault_mode = False              # toggled by demo endpoints
fault_intensity = 0.0           # 0.0 = normal, 1.0 = full fault
current_fault: dict | None = None  # {fault_type, confidence, dominant_freq_hz, label_fr}


def _load_thresholds(db: Session) -> dict:
    """Load per-sensor-type thresholds from DB; fall back to defaults."""
    defaults = {
        "temperature": {"warning": 95.0, "critical": 105.0},
        "pressure":    {"warning": 100.0, "critical": 130.0},
        "vibration":   {"warning": 0.15, "critical": 0.30},
    }
    sensors = db.query(models.Sensor).filter(models.Sensor.enabled == True).all()
    for s in sensors:
        if s.sensor_type in defaults:
            defaults[s.sensor_type] = {
                "warning": s.warning_threshold,
                "critical": s.critical_threshold,
            }
    return defaults


def _machine_rpm(db: Session) -> float:
    m = db.query(models.Machine).filter(models.Machine.enabled == True).first()
    return m.rpm if m else 1500.0


# --- Telemetry Generator (500ms) ---
async def telemetry_generator():
    global current_telemetry, fault_intensity

    while True:
        if fault_mode:
            # Ramp up fault intensity so the operator can see it creeping in
            fault_intensity = min(1.0, fault_intensity + 0.05)
            t_val = 85.0 + fault_intensity * 30 + random.uniform(-1, 1)
            v_val = 0.10 + fault_intensity * 0.45 + random.uniform(-0.01, 0.01)
            p_val = 115.0 - fault_intensity * 35 + random.uniform(-2, 2)
        else:
            fault_intensity = max(0.0, fault_intensity - 0.1)  # gradual return to normal
            spike = random.random() < 0.03
            if spike:
                t_val = random.uniform(97, 106)
                v_val = random.uniform(0.20, 0.35)
                p_val = random.uniform(88, 132)
            else:
                t_val = current_telemetry["temperature"] + random.uniform(-0.8, 0.8)
                v_val = max(0, current_telemetry["vibration"] + random.uniform(-0.01, 0.01))
                p_val = current_telemetry["pressure"] + random.uniform(-1.5, 1.5)
            if not spike:
                t_val = max(72, min(98, t_val))
                v_val = max(0.05, min(0.18, v_val))
                p_val = max(102, min(124, p_val))

        current_telemetry = {
            "timestamp": datetime.now().isoformat(),
            "temperature": round(t_val, 2),
            "vibration": round(v_val, 3),
            "pressure": round(p_val, 2),
        }

        # Compute real-time statistics
        stats = compute_statistics()

        await manager.broadcast(json.dumps({
            "telemetry": current_telemetry,
            "rul": current_rul,
            "rul_history": rul_history[-60:],
            "fault_mode": fault_mode,
            "statistics": stats,
            "active_model": get_active_model(),
            "fault": current_fault,
        }))
        await asyncio.sleep(0.5)


# --- ML Background Worker (every 5s) ---
async def ml_background_worker():
    global current_rul, rul_history, current_fault

    db = next(get_db())
    while True:
        await asyncio.sleep(5)

        # Store reading
        reading = models.SensorReading(
            temperature=current_telemetry["temperature"],
            pressure=current_telemetry["pressure"],
            vibration=current_telemetry["vibration"],
        )
        db.add(reading)

        # Run ML inference
        anomaly_status, score = detect_anomaly(
            vibration=current_telemetry["vibration"],
            temperature=current_telemetry["temperature"],
            pressure=current_telemetry["pressure"]
        )
        current_rul = predict_rul(
            vibration=current_telemetry["vibration"],
            temperature=current_telemetry["temperature"],
            current_rul=current_rul
        )

        # Record RUL history for the trend chart
        rul_history.append({
            "timestamp": datetime.now().isoformat(),
            "rul": current_rul,
            "anomaly": anomaly_status,
        })
        if len(rul_history) > 200:
            rul_history.pop(0)

        # Fault classification — only meaningful when an anomaly is firing
        if anomaly_status in ["Warning", "Critical"]:
            fft_result = compute_fft()
            rpm = _machine_rpm(db)
            diagnosis = classify_fault(fft_result, rpm)
            current_fault = diagnosis
        else:
            current_fault = None

        # Create alert — but cap at 1 alert per 60 seconds to avoid spam
        if anomaly_status in ["Warning", "Critical"]:
            from datetime import timezone, timedelta
            cutoff = datetime.now(timezone.utc) - timedelta(seconds=60)
            recent = db.query(models.MaintenanceAlert).filter(
                models.MaintenanceAlert.timestamp >= cutoff
            ).count()
            if recent == 0:   # only create if no alert in last 60s
                fault_type = current_fault["fault_type"] if current_fault else "unknown"
                fault_label = FAULT_LABELS_FR.get(fault_type, fault_type)
                action_map = {
                    "Warning":  f"Inspection préventive sous 48h — {fault_label}",
                    "Critical": f"Arrêt immédiat requis — {fault_label}",
                }
                alert = models.MaintenanceAlert(
                    alert_type=anomaly_status,
                    fault_type=fault_type,
                    rul_predicted=current_rul,
                    recommended_action=action_map[anomaly_status],
                    status="Pending"
                )
                db.add(alert)
                db.flush()  # get alert.id

                if current_fault:
                    db.add(models.FaultEvent(
                        alert_id=alert.id,
                        fault_type=current_fault["fault_type"],
                        confidence=current_fault["confidence"],
                        dominant_freq_hz=current_fault["dominant_freq_hz"],
                    ))

        db.commit()


def seed_demo_data(db: Session):
    """Seed default machine, sensors, and demo alerts on first run."""
    if db.query(models.Machine).count() == 0:
        machine = models.Machine(
            name="Compresseur principal",
            location="Atelier A",
            rpm=1500.0,
            enabled=True,
        )
        db.add(machine)
        db.flush()

        defaults = [
            ("Capteur température T1", "temperature", 0.5, 95.0, 105.0),
            ("Capteur pression P1",     "pressure",    1.0, 100.0, 130.0),
            ("Capteur vibration V1",    "vibration",   2.0, 0.15, 0.30),
        ]
        for name, stype, rate, w, c in defaults:
            db.add(models.Sensor(
                name=name,
                sensor_type=stype,
                machine_id=machine.id,
                enabled=True,
                sampling_rate_hz=rate,
                warning_threshold=w,
                critical_threshold=c,
            ))

    if db.query(models.MaintenanceAlert).count() == 0:
        seeds = [
            models.MaintenanceAlert(
                alert_type="Warning",
                fault_type="bearing",
                rul_predicted=4320,
                recommended_action="Vibrations anormales détectées — inspection du roulement recommandée",
                status="Pending"
            ),
            models.MaintenanceAlert(
                alert_type="Warning",
                fault_type="imbalance",
                rul_predicted=3980,
                recommended_action="Hausse de température progressive — vérifier le système de refroidissement",
                status="Pending"
            ),
        ]
        for s in seeds:
            db.add(s)

    db.commit()


@app.on_event("startup")
async def startup_event():
    db = next(get_db())
    seed_demo_data(db)
    asyncio.create_task(telemetry_generator())
    asyncio.create_task(ml_background_worker())


# --- WebSocket ---
@app.websocket("/ws/telemetry")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        while True:
            await asyncio.sleep(30)  # keep alive ping
    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception:
        manager.disconnect(websocket)


# =============================================================
# REST Endpoints
# =============================================================

@app.get("/api/v1/kpis", response_model=schemas.KPIResponse)
def get_kpis():
    return schemas.KPIResponse(
        asset_availability=98.5,
        risk_reduction=45.2,
        service_loss_reduction=120.5,
        planned_maintenance_reduction=22.4,
        revenue_recovery=45000.0,
        workforce_efficiency=88.0
    )


@app.get("/api/v1/compressor/status")
def get_compressor_status(db: Session = Depends(get_db)):
    """Returns real-time compressor health computed from current telemetry, RUL, and configured thresholds."""
    t = current_telemetry.get("temperature", 85)
    v = current_telemetry.get("vibration", 0.10)
    p = current_telemetry.get("pressure", 115)

    th = _load_thresholds(db)

    health = 100.0
    if t > th["temperature"]["critical"]: health -= 30
    elif t > th["temperature"]["warning"]: health -= 10
    if v > th["vibration"]["critical"]: health -= 35
    elif v > th["vibration"]["warning"]: health -= 10
    if p < th["pressure"]["warning"] or p > th["pressure"]["critical"]: health -= 20
    if current_rul < 1000: health -= 15
    elif current_rul < 2500: health -= 5
    health = max(0, round(health, 1))

    if health >= 80:   status = "Optimal"
    elif health >= 60: status = "Dégradé"
    elif health >= 40: status = "Critique"
    else:              status = "Défaillance"

    return {
        "health_score": health,
        "status": status,
        "rul": current_rul,
        "fault_mode": fault_mode,
        "telemetry": current_telemetry,
        "fault": current_fault,
    }


# --- Model endpoints ---

@app.get("/api/v1/model/info")
def model_info():
    return get_model_info()


@app.get("/api/v1/models/list")
def list_models():
    """Returns all trained models with their performance metrics."""
    return get_all_models_info()


@app.get("/api/v1/models/benchmark")
def benchmark_models():
    """Get RUL predictions from ALL models for current telemetry state."""
    predictions = predict_rul_all_models(
        vibration=current_telemetry["vibration"],
        temperature=current_telemetry["temperature"],
    )
    all_info = get_all_models_info()
    return {
        "predictions": predictions,
        "models": all_info.get("models", {}),
        "active_model": get_active_model(),
        "telemetry": current_telemetry,
    }


@app.post("/api/v1/models/select")
def select_model(payload: schemas.ModelSelectInput):
    """Select which model drives the main RUL display."""
    success = set_active_model(payload.model_key)
    if not success:
        raise HTTPException(status_code=400, detail=f"Model '{payload.model_key}' not found")
    return {"message": f"Modèle actif changé: {payload.model_key}", "active_model": payload.model_key}


# --- Sensor data endpoints ---

@app.get("/api/v1/sensor/statistics")
def get_sensor_statistics():
    """Returns RMS, Kurtosis, Peak-to-Peak, Crest Factor for recent telemetry."""
    return compute_statistics()


@app.get("/api/v1/sensor/fft")
def get_sensor_fft():
    """Returns FFT spectrum computed from vibration buffer."""
    return compute_fft()


# --- Configuration: Machines ---

@app.get("/api/v1/config/machines", response_model=list[schemas.MachineOut])
def list_machines(db: Session = Depends(get_db)):
    return db.query(models.Machine).order_by(models.Machine.id).all()


@app.post("/api/v1/config/machines", response_model=schemas.MachineOut)
def create_machine(payload: schemas.MachineIn, db: Session = Depends(get_db)):
    m = models.Machine(**payload.model_dump())
    db.add(m)
    db.commit()
    db.refresh(m)
    return m


@app.patch("/api/v1/config/machines/{machine_id}", response_model=schemas.MachineOut)
def update_machine(machine_id: int, payload: schemas.MachineUpdate, db: Session = Depends(get_db)):
    m = db.query(models.Machine).filter(models.Machine.id == machine_id).first()
    if not m:
        raise HTTPException(404, "Machine not found")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(m, k, v)
    db.commit()
    db.refresh(m)
    return m


@app.delete("/api/v1/config/machines/{machine_id}")
def delete_machine(machine_id: int, db: Session = Depends(get_db)):
    m = db.query(models.Machine).filter(models.Machine.id == machine_id).first()
    if not m:
        raise HTTPException(404, "Machine not found")
    db.delete(m)
    db.commit()
    return {"message": "Machine supprimée"}


# --- Configuration: Sensors ---

@app.get("/api/v1/config/sensors", response_model=list[schemas.SensorOut])
def list_sensors(machine_id: int | None = None, db: Session = Depends(get_db)):
    q = db.query(models.Sensor)
    if machine_id is not None:
        q = q.filter(models.Sensor.machine_id == machine_id)
    return q.order_by(models.Sensor.id).all()


@app.post("/api/v1/config/sensors", response_model=schemas.SensorOut)
def create_sensor(payload: schemas.SensorIn, db: Session = Depends(get_db)):
    s = models.Sensor(**payload.model_dump())
    db.add(s)
    db.commit()
    db.refresh(s)
    return s


@app.patch("/api/v1/config/sensors/{sensor_id}", response_model=schemas.SensorOut)
def update_sensor(sensor_id: int, payload: schemas.SensorUpdate, db: Session = Depends(get_db)):
    s = db.query(models.Sensor).filter(models.Sensor.id == sensor_id).first()
    if not s:
        raise HTTPException(404, "Sensor not found")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(s, k, v)
    db.commit()
    db.refresh(s)
    return s


@app.delete("/api/v1/config/sensors/{sensor_id}")
def delete_sensor(sensor_id: int, db: Session = Depends(get_db)):
    s = db.query(models.Sensor).filter(models.Sensor.id == sensor_id).first()
    if not s:
        raise HTTPException(404, "Sensor not found")
    db.delete(s)
    db.commit()
    return {"message": "Capteur supprimé"}


# --- Diagnosis ---

@app.get("/api/v1/diagnosis/current")
def diagnosis_current(db: Session = Depends(get_db)):
    """Latest fault classification + FFT + dominant frequency."""
    fft_result = compute_fft()
    rpm = _machine_rpm(db)
    if current_fault:
        diagnosis = current_fault
    else:
        diagnosis = classify_fault(fft_result, rpm)
    return {
        "diagnosis": diagnosis,
        "fft": fft_result,
        "rpm": rpm,
        "anomaly_active": current_fault is not None,
    }


@app.get("/api/v1/diagnosis/history", response_model=list[schemas.FaultEventOut])
def diagnosis_history(limit: int = 50, db: Session = Depends(get_db)):
    return db.query(models.FaultEvent)\
        .order_by(models.FaultEvent.timestamp.desc())\
        .limit(limit).all()


# --- Maintenance endpoints ---

@app.get("/api/v1/maintenance/actions")
def get_maintenance_actions(db: Session = Depends(get_db)):
    actions = db.query(models.MaintenanceAlert)\
        .order_by(models.MaintenanceAlert.timestamp.desc())\
        .limit(10).all()
    return actions


@app.get("/api/v1/maintenance/logs")
def get_maintenance_logs(db: Session = Depends(get_db)):
    """Returns full event journal: alerts + maintenance logs combined."""
    alerts = db.query(models.MaintenanceAlert)\
        .order_by(models.MaintenanceAlert.timestamp.desc())\
        .limit(50).all()

    logs = db.query(models.MaintenanceLog)\
        .order_by(models.MaintenanceLog.timestamp.desc())\
        .limit(50).all()

    journal = []
    for a in alerts:
        journal.append({
            "id": a.id,
            "timestamp": a.timestamp.isoformat() if a.timestamp else None,
            "type": "alert",
            "alert_type": a.alert_type,
            "fault_type": a.fault_type,
            "rul_predicted": a.rul_predicted,
            "recommended_action": a.recommended_action,
            "status": a.status,
        })
    for l in logs:
        journal.append({
            "id": l.id,
            "timestamp": l.timestamp.isoformat() if l.timestamp else None,
            "type": "feedback",
            "alert_id": l.alert_id,
            "model_feedback": l.model_feedback,
            "action_taken": l.action_taken,
        })

    journal.sort(key=lambda x: x.get("timestamp") or "", reverse=True)
    return journal


@app.post("/api/v1/maintenance/action/{id}")
def update_action(id: int, payload: schemas.MaintenaceActionUpdate, db: Session = Depends(get_db)):
    alert = db.query(models.MaintenanceAlert).filter(models.MaintenanceAlert.id == id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    alert.status = payload.status
    db.commit()
    return {"message": f"Action marked as {payload.status}"}


@app.post("/api/v1/model/feedback")
def submit_model_feedback(payload: schemas.ModelFeedbackInput, db: Session = Depends(get_db)):
    log = models.MaintenanceLog(
        alert_id=payload.alert_id,
        model_feedback=payload.model_feedback,
        action_taken=payload.action_taken
    )
    db.add(log)
    db.commit()
    return {"message": "Feedback enregistré. Le modèle sera réentraîné au prochain cycle."}


# --- Demo Control Endpoints ---

@app.post("/api/v1/demo/inject-fault")
def inject_fault():
    """Instantly switches telemetry into fault mode for live demo."""
    global fault_mode, fault_intensity
    fault_mode = True
    fault_intensity = 0.4
    return {"message": "Mode panne activé", "fault_mode": True}


@app.post("/api/v1/demo/reset")
def reset_demo():
    """Resets telemetry back to normal operating conditions."""
    global fault_mode, fault_intensity, current_rul, current_fault
    fault_mode = False
    fault_intensity = 0.0
    current_rul = 4800
    current_fault = None
    return {"message": "Système réinitialisé", "fault_mode": False}
