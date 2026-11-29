"""Shared telemetry frame integrity rules (must match iot/firmware and iot/simulator)."""
import hmac
import zlib


def canonical_frame_token(
    device_identifier: str,
    farm_plot_id: int,
    temperature: float,
    moisture: float,
    humidity: float,
    rainfall: float,
    sequence_number: int,
) -> str:
    """Canonical string covered by the frame CRC: values rendered as 2-decimal fixed point."""
    return (
        f"{device_identifier}:{int(farm_plot_id)}:{temperature:.2f}:{moisture:.2f}:"
        f"{humidity:.2f}:{rainfall:.2f}:{int(sequence_number)}"
    )


def compute_frame_crc(token: str) -> str:
    """IEEE 802.3 CRC32 (same polynomial as zlib and the ESP32 firmware), formatted CRC32-XXXXXXXX."""
    return f"CRC32-{zlib.crc32(token.encode('utf-8')) & 0xFFFFFFFF:08X}"


def crc_matches(expected: str, received: str) -> bool:
    return hmac.compare_digest(expected.upper(), (received or "").strip().upper())
