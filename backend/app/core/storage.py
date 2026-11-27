import hashlib
import os
import re
from pathlib import Path
from typing import Tuple
from fastapi import HTTPException, UploadFile, status
from backend.app.core.config import settings


def sanitize_filename(filename: str) -> str:
    """Strips path components and unsafe characters from an uploaded filename."""
    base = os.path.basename(filename or "document.bin")
    cleaned = re.sub(r"[^A-Za-z0-9._-]", "_", base)
    return cleaned or "document.bin"


def save_uploaded_document(upload_file: UploadFile, subdir: str) -> Tuple[str, str, str, int]:
    """Saves an uploaded file under UPLOAD_DIR and returns (safe_name, relative_path, sha256_hex, size_bytes)."""
    safe_name = sanitize_filename(upload_file.filename)
    content = upload_file.file.read()
    size_bytes = len(content)
    if size_bytes == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Uploaded file '{safe_name}' is empty.",
        )
    if size_bytes > settings.MAX_UPLOAD_SIZE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Uploaded file '{safe_name}' exceeds maximum size of {settings.MAX_UPLOAD_SIZE_BYTES} bytes.",
        )

    sha256_hex = hashlib.sha256(content).hexdigest()
    target_dir = Path(settings.UPLOAD_DIR) / subdir
    target_dir.mkdir(parents=True, exist_ok=True)
    unique_name = f"{sha256_hex[:12]}_{safe_name}"
    target_path = target_dir / unique_name
    target_path.write_bytes(content)

    rel_path = f"/uploads/{subdir}/{unique_name}"
    return safe_name, rel_path, sha256_hex, size_bytes

