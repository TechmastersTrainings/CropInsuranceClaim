from typing import Optional
from datetime import datetime
from pydantic import BaseModel, Field


class TelemetryFrame(BaseModel):
    device_identifier: str = Field(min_length=1, max_length=100)
    farm_plot_id: int
    temperature: float = Field(ge=-40, le=85)        # DHT22 operating range
    moisture: float = Field(ge=0, le=100)
    humidity: float = Field(ge=0, le=100)
    rainfall: float = Field(default=0.0, ge=0, le=1000)
    # CRC32 over "device:plot:temp:moist:hum:rain:seq" (2-decimal fixed point), e.g. "CRC32-1A2B3C4D"
    crc_checksum: str
    sequence_number: int = Field(ge=0)
    battery_millivolts: Optional[int] = Field(default=None, ge=0, le=5000)


class ReadingResponse(BaseModel):
    id: int
    device_id: int
    farm_plot_id: int
    temperature: float
    moisture: float
    humidity: float
    rainfall: float
    crc_valid: bool
    recorded_at: datetime

    class Config:
        from_attributes = True


class DeviceCreate(BaseModel):
    device_identifier: str
    farm_plot_id: int
    device_type: str = "ESP32 Multi-Probe"


class DeviceResponse(BaseModel):
    id: int
    device_identifier: str
    farm_plot_id: int
    device_type: str
    battery_level: str
    signal_strength: str
    status: str
    last_seen: datetime

    class Config:
        from_attributes = True
