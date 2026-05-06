from pydantic import BaseModel
from typing import Optional, Dict, List
from datetime import datetime

class MaintenaceActionUpdate(BaseModel):
    status: str

class ModelFeedbackInput(BaseModel):
    alert_id: int
    model_feedback: bool
    action_taken: str

class KPIResponse(BaseModel):
    asset_availability: float
    risk_reduction: float
    service_loss_reduction: float
    planned_maintenance_reduction: float
    revenue_recovery: float
    workforce_efficiency: float

class ModelSelectInput(BaseModel):
    model_key: str

class StatisticsResponse(BaseModel):
    vibration: Dict[str, float]
    temperature: Dict[str, float]
    pressure: Dict[str, float]

class FFTResponse(BaseModel):
    frequencies: List[float]
    magnitudes: List[float]
    n_samples: int
    sampling_rate: float

class MaintenanceLogEntry(BaseModel):
    id: int
    timestamp: datetime
    alert_type: Optional[str] = None
    rul_predicted: Optional[int] = None
    recommended_action: Optional[str] = None
    alert_status: Optional[str] = None
    model_feedback: Optional[bool] = None
    action_taken: Optional[str] = None
    source: str  # "alert" or "log"


# --- Configuration schemas ---

class MachineIn(BaseModel):
    name: str
    location: Optional[str] = ""
    rpm: float = 1500.0
    enabled: bool = True


class MachineUpdate(BaseModel):
    name: Optional[str] = None
    location: Optional[str] = None
    rpm: Optional[float] = None
    enabled: Optional[bool] = None


class MachineOut(BaseModel):
    id: int
    name: str
    location: str
    rpm: float
    enabled: bool
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class SensorIn(BaseModel):
    name: str
    sensor_type: str  # "temperature" | "pressure" | "vibration"
    machine_id: Optional[int] = None
    enabled: bool = True
    sampling_rate_hz: float = 2.0
    warning_threshold: float = 0.0
    critical_threshold: float = 0.0


class SensorUpdate(BaseModel):
    name: Optional[str] = None
    sensor_type: Optional[str] = None
    machine_id: Optional[int] = None
    enabled: Optional[bool] = None
    sampling_rate_hz: Optional[float] = None
    warning_threshold: Optional[float] = None
    critical_threshold: Optional[float] = None


class SensorOut(BaseModel):
    id: int
    name: str
    sensor_type: str
    machine_id: Optional[int] = None
    enabled: bool
    sampling_rate_hz: float
    warning_threshold: float
    critical_threshold: float
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class FaultEventOut(BaseModel):
    id: int
    timestamp: datetime
    alert_id: Optional[int] = None
    fault_type: str
    confidence: float
    dominant_freq_hz: float

    class Config:
        from_attributes = True


class FaultDiagnosis(BaseModel):
    fault_type: str
    confidence: float
    dominant_freq_hz: float
    label_fr: str
    description: str
