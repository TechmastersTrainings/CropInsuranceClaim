import os
import time
import zlib
import json
import urllib.request
import urllib.error
from typing import Dict, Any


class TelemetryAnomalyInjector:
    """Injects synthetic micro-climate anomalies and malformed frames to validate ingest defenses."""

    def __init__(self, server_url: str = None):
        self.server_url = server_url or os.environ.get(
            "AGRISHIELD_INGEST_URL", "http://127.0.0.1:8000/api/v1/telemetry/ingest"
        )

    @staticmethod
    def build_frame(device_id: str, farm_plot_id: int, temperature: float, moisture: float,
                    humidity: float, rainfall: float, sequence_number: int = None) -> Dict[str, Any]:
        """Builds a correctly checksummed frame (CRC32 over the canonical token incl. sequence)."""
        seq = int(time.time() * 1000) if sequence_number is None else sequence_number
        token = f"{device_id}:{farm_plot_id}:{temperature:.2f}:{moisture:.2f}:{humidity:.2f}:{rainfall:.2f}:{seq}"
        return {
            "device_identifier": device_id,
            "farm_plot_id": farm_plot_id,
            "temperature": temperature,
            "moisture": moisture,
            "humidity": humidity,
            "rainfall": rainfall,
            "crc_checksum": f"CRC32-{zlib.crc32(token.encode('utf-8')) & 0xFFFFFFFF:08X}",
            "sequence_number": seq,
        }

    def _post(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        req_data = json.dumps(payload).encode("utf-8")
        key = os.environ.get("IOT_INGEST_API_KEY", "")
        if not key:
            raise RuntimeError(
                "IOT_INGEST_API_KEY is not set. Export the key configured on the backend "
                "before injecting frames."
            )
        headers = {"Content-Type": "application/json", "X-Device-Key": key}
        req = urllib.request.Request(self.server_url, data=req_data, headers=headers, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=3.0) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                return {"status_code": resp.status, "response": data}
        except urllib.error.HTTPError as e:
            try:
                err_data = json.loads(e.read().decode("utf-8"))
            except Exception:
                err_data = {"error": str(e)}
            return {"status_code": e.code, "response": err_data}
        except Exception as e:
            return {"status_code": 500, "response": {"error": str(e)}}

    def inject_flash_flood(self, device_id: str = "ESP-DEV-001", farm_plot_id: int = 1) -> Dict[str, Any]:
        """Injects extreme precipitation spike and waterlogging saturation."""
        payload = self.build_frame(device_id, farm_plot_id, 22.5, 56.8, 96.0, 185.0)
        res = self._post(payload)
        return {"scenario": "FLASH_FLOOD", "payload": payload, "status_code": res["status_code"], "response": res["response"]}

    def inject_severe_drought(self, device_id: str = "ESP-DEV-001", farm_plot_id: int = 1) -> Dict[str, Any]:
        """Injects extreme soil moisture desiccation and heatwave."""
        payload = self.build_frame(device_id, farm_plot_id, 42.2, 8.4, 24.0, 0.0)
        res = self._post(payload)
        return {"scenario": "SEVERE_DROUGHT", "payload": payload, "status_code": res["status_code"], "response": res["response"]}

    def inject_corrupted_crc(self, device_id: str = "ESP-DEV-001", farm_plot_id: int = 1) -> Dict[str, Any]:
        """Injects frame with invalid CRC to verify telemetry integrity rejection."""
        payload = self.build_frame(device_id, farm_plot_id, 27.0, 25.0, 60.0, 0.0)
        payload["crc_checksum"] = "CRC32-DEADBEEF"  # deliberately wrong checksum
        res = self._post(payload)
        return {"scenario": "CORRUPTED_CRC", "payload": payload, "status_code": res["status_code"], "response": res["response"]}


if __name__ == "__main__":
    injector = TelemetryAnomalyInjector()
    print("Testing local anomaly injector payload methods...")
    print("Drought payload:", injector.inject_severe_drought()["payload"])
