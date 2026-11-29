import hmac
from typing import List, Optional
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from sqlalchemy.orm import Session
from backend.app.core.config import settings
from backend.app.core.agronomic_rules import get_crop_profile
from backend.app.core.telemetry_integrity import canonical_frame_token, compute_frame_crc, crc_matches
from backend.app.db.session import get_db
from backend.app.models.farm import FarmPlot
from backend.app.models.telemetry import SensorDevice, SensorReading
from backend.app.models.audit import AuditLog, Notification
from backend.app.models.user import User, UserRole
from backend.app.schemas.telemetry import TelemetryFrame, ReadingResponse, DeviceCreate, DeviceResponse
from backend.app.api.deps import get_current_user

router = APIRouter(tags=["IoT Telemetry"])

LOW_BATTERY_MV = 3300.0
FULL_BATTERY_MV = 4200.0


def _battery_percent(millivolts: int) -> str:
    pct = (millivolts - LOW_BATTERY_MV) / (FULL_BATTERY_MV - LOW_BATTERY_MV) * 100.0
    return f"{int(max(0.0, min(100.0, round(pct))))}%"


def _verify_device_key(x_device_key: Optional[str]) -> None:
    expected = settings.IOT_INGEST_API_KEY
    if not expected:
        # Fail closed: an unconfigured ingestion key must never mean "open ingestion".
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Telemetry ingestion is disabled: IOT_INGEST_API_KEY is not configured.",
        )
    if not hmac.compare_digest(expected, x_device_key or ""):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing or invalid X-Device-Key header")


def _owned_plot_ids(db: Session, user: User) -> List[int]:
    return [pid for (pid,) in db.query(FarmPlot.id).filter(FarmPlot.farmer_id == user.id).all()]


@router.post("/telemetry/ingest", response_model=ReadingResponse, status_code=status.HTTP_201_CREATED)
def ingest_telemetry_frame(
    frame: TelemetryFrame,
    db: Session = Depends(get_db),
    x_device_key: Optional[str] = Header(default=None),
):
    """Device ingestion endpoint. Rejects frames with a bad CRC32, a replayed sequence number,
    an unknown plot, or a device that is bound to a different plot."""
    _verify_device_key(x_device_key)

    # 1. Frame integrity: recompute CRC32 over the canonical token
    token = canonical_frame_token(
        frame.device_identifier, frame.farm_plot_id, frame.temperature, frame.moisture,
        frame.humidity, frame.rainfall, frame.sequence_number,
    )
    if not crc_matches(compute_frame_crc(token), frame.crc_checksum):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="CRC32 checksum mismatch: frame corrupted in transit or tampered. Frame rejected.",
        )

    farm = db.query(FarmPlot).filter(FarmPlot.id == frame.farm_plot_id).first()
    if not farm:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Farm plot {frame.farm_plot_id} is not registered")

    # 2. Device identity and plot binding
    now_utc = datetime.now(timezone.utc)
    device = db.query(SensorDevice).filter(SensorDevice.device_identifier == frame.device_identifier).first()
    if not device:
        if not settings.IOT_AUTO_PROVISION_DEVICES:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Unregistered device identifier")
        device = SensorDevice(
            device_identifier=frame.device_identifier,
            farm_plot_id=frame.farm_plot_id,
            device_type="ESP32 In-Situ Probe",
            battery_level="96%",
            signal_strength="Strong",
            status="Online",
            last_seen=now_utc
        )
        db.add(device)
        db.flush()
    elif device.farm_plot_id != frame.farm_plot_id:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Device {frame.device_identifier} is bound to plot {device.farm_plot_id}, not plot {frame.farm_plot_id}",
        )

    # 3. Anti-replay: sequence numbers must strictly increase per device
    if device.last_sequence_number is not None and frame.sequence_number <= device.last_sequence_number:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"Replayed or out-of-order frame: sequence {frame.sequence_number} "
                f"<= last accepted {device.last_sequence_number}"
            ),
        )
    device.last_sequence_number = frame.sequence_number
    device.last_seen = now_utc
    device.status = "Online"
    if frame.battery_millivolts is not None:
        device.battery_level = _battery_percent(frame.battery_millivolts)

    reading = SensorReading(
        device_id=device.id,
        farm_plot_id=frame.farm_plot_id,
        temperature=frame.temperature,
        moisture=frame.moisture,
        humidity=frame.humidity,
        rainfall=frame.rainfall,
        crc_valid=True,
        recorded_at=now_utc
    )
    db.add(reading)

    # 4. Crop-specific drought alert (threshold from the agronomic rules engine)
    drought_limit = get_crop_profile(farm.active_crop_name or "Cotton")["parametric_triggers"]["drought_min_soil_moisture_pct"]
    if frame.moisture < drought_limit:
        db.add(Notification(
            recipient_role="FARMER",
            title="Drought Anomaly Alert",
            message=(
                f"Plot #{frame.farm_plot_id} probe {frame.device_identifier} recorded soil moisture "
                f"{frame.moisture}% (below the {drought_limit}% {farm.active_crop_name or 'crop'} trigger)."
            ),
            notification_type="warning"
        ))

    db.commit()
    db.refresh(reading)
    return reading


@router.get("/telemetry/readings", response_model=List[ReadingResponse])
def get_readings(
    farm_plot_id: Optional[int] = None,
    limit: int = Query(default=50, ge=1, le=500),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Retrieves time-series sensor readings. Farmers only see readings from their own plots."""
    query = db.query(SensorReading)
    if current_user.role == UserRole.FARMER:
        owned = _owned_plot_ids(db, current_user)
        if farm_plot_id is not None and farm_plot_id not in owned:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access to other farmer's telemetry forbidden")
        query = query.filter(SensorReading.farm_plot_id.in_(owned or [-1]))
    if farm_plot_id is not None:
        query = query.filter(SensorReading.farm_plot_id == farm_plot_id)
    return query.order_by(SensorReading.recorded_at.desc()).limit(limit).all()


@router.get("/devices", response_model=List[DeviceResponse])
def get_devices(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Retrieves registered hardware probes (farmers: devices on their own plots)."""
    query = db.query(SensorDevice)
    if current_user.role == UserRole.FARMER:
        query = query.filter(SensorDevice.farm_plot_id.in_(_owned_plot_ids(db, current_user) or [-1]))
    return query.order_by(SensorDevice.id.desc()).all()


@router.post("/devices", response_model=DeviceResponse, status_code=status.HTTP_201_CREATED)
def create_device(
    dev_in: DeviceCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Provisions a new hardware node for a farm plot (admin, or the farmer who owns the plot)."""
    farm = db.query(FarmPlot).filter(FarmPlot.id == dev_in.farm_plot_id).first()
    if not farm:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Farm plot not found")
    is_owner = current_user.role == UserRole.FARMER and farm.farmer_id == current_user.id
    if not (current_user.role == UserRole.ADMIN or is_owner):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only an administrator or the plot owner may register devices")

    existing = db.query(SensorDevice).filter(SensorDevice.device_identifier == dev_in.device_identifier).first()
    if existing:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Device identifier already registered")

    dev = SensorDevice(
        device_identifier=dev_in.device_identifier,
        farm_plot_id=dev_in.farm_plot_id,
        device_type=dev_in.device_type,
        status="Provisioned"
    )
    db.add(dev)
    db.add(AuditLog(
        actor_email=current_user.email,
        actor_role=current_user.role.value,
        action=f"Registered IoT device {dev_in.device_identifier}",
        target_entity=f"PLOT-{farm.id}",
    ))
    db.commit()
    db.refresh(dev)
    return dev
