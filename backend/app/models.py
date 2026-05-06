from sqlalchemy import Column, Integer, Float, String, DateTime, ForeignKey, Boolean
from sqlalchemy.sql import func
from app.database import Base

class Machine(Base):
    __tablename__ = "machines"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    location = Column(String, default="")
    rpm = Column(Float, default=1500.0)
    enabled = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class Sensor(Base):
    __tablename__ = "sensors"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    sensor_type = Column(String, nullable=False)  # "temperature" | "pressure" | "vibration"
    machine_id = Column(Integer, ForeignKey("machines.id"), nullable=True)
    enabled = Column(Boolean, default=True)
    sampling_rate_hz = Column(Float, default=2.0)
    warning_threshold = Column(Float, default=0.0)
    critical_threshold = Column(Float, default=0.0)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class SensorReading(Base):
    __tablename__ = "sensor_readings"

    id = Column(Integer, primary_key=True, index=True)
    timestamp = Column(DateTime(timezone=True), server_default=func.now(), index=True)
    temperature = Column(Float)
    pressure = Column(Float)
    vibration = Column(Float)


class MaintenanceAlert(Base):
    __tablename__ = "maintenance_alerts"

    id = Column(Integer, primary_key=True, index=True)
    timestamp = Column(DateTime(timezone=True), server_default=func.now())
    alert_type = Column(String) # "Warning", "Critical"
    fault_type = Column(String, nullable=True)  # imbalance | misalignment | bearing | looseness | unknown
    rul_predicted = Column(Integer) # Remaining Useful Life in Hours
    recommended_action = Column(String)
    status = Column(String, default="Pending") # "Pending", "Approved", "Ignored"


class MaintenanceLog(Base):
    __tablename__ = "maintenance_logs"

    id = Column(Integer, primary_key=True, index=True)
    timestamp = Column(DateTime(timezone=True), server_default=func.now())
    alert_id = Column(Integer, ForeignKey("maintenance_alerts.id"), nullable=True)
    model_feedback = Column(Boolean) # True if model was accurate, False if not
    action_taken = Column(String)


class FaultEvent(Base):
    __tablename__ = "fault_events"

    id = Column(Integer, primary_key=True, index=True)
    timestamp = Column(DateTime(timezone=True), server_default=func.now(), index=True)
    alert_id = Column(Integer, ForeignKey("maintenance_alerts.id"), nullable=True)
    fault_type = Column(String, nullable=False)
    confidence = Column(Float, default=0.0)
    dominant_freq_hz = Column(Float, default=0.0)
