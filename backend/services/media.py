"""
Refel v2 Secure Media Storage Helper
- Enforces strict bounded reads (prevents OOM from oversized uploads)
- Validates binary magic-byte signatures for BOTH images and audio
- Prevents path traversal and never exposes raw files publicly
"""

from pathlib import Path
from typing import Optional
from uuid import uuid4

from fastapi import HTTPException, UploadFile, status

from config import settings

ALLOWED_IMAGE_TYPES = {
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}

ALLOWED_AUDIO_TYPES = {
    "audio/webm": ".webm",
    "audio/ogg": ".ogg",
    "audio/mp4": ".m4a",
    "audio/x-m4a": ".m4a",
    "audio/mpeg": ".mp3",
    "audio/wav": ".wav",
    "video/webm": ".webm",
}


async def read_bounded(upload: UploadFile, max_bytes: int, label: str) -> bytes:
    """Read at most max_bytes + 1 bytes so oversized requests can never exhaust server RAM."""
    data = await upload.read(max_bytes + 1)
    if not data:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"{label} file is empty.",
        )
    if len(data) > max_bytes:
        mb = round(max_bytes / (1024 * 1024), 1)
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"{label} exceeds the {mb} MB maximum size.",
        )
    return data


def check_image_magic(data: bytes) -> bool:
    if len(data) < 12:
        return False
    if data[:3] == b"\xff\xd8\xff":  # JPEG
        return True
    if data[:8] == b"\x89PNG\r\n\x1a\n":  # PNG
        return True
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":  # WebP
        return True
    return False


def check_pdf_magic(data: bytes) -> bool:
    return len(data) >= 5 and data[:5] == b"%PDF-"


def check_audio_magic(data: bytes) -> bool:
    if len(data) < 12:
        return False
    if data[:4] == b"\x1a\x45\xdf\xa3":  # WebM / Matroska EBML
        return True
    if data[:4] == b"OggS":  # Ogg Opus / Vorbis
        return True
    if data[4:8] == b"ftyp":  # MP4 / M4A container
        return True
    if data[:3] == b"ID3" or (data[0] == 0xFF and (data[1] & 0xE0) == 0xE0):  # MP3
        return True
    if data[:4] == b"RIFF" and data[8:12] == b"WAVE":  # WAV
        return True
    return False


async def save_progress_photo(upload: UploadFile, client_id: str, slot: str) -> str:
    content_type = (upload.content_type or "").split(";")[0].strip().lower()
    if content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported photo type '{content_type}'. Use JPG, PNG, or WebP.",
        )

    data = await read_bounded(upload, 10 * 1024 * 1024, "Progress photo")
    if not check_image_magic(data):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid image file signature. Please upload a real JPG, PNG, or WebP image.",
        )

    ext = ALLOWED_IMAGE_TYPES[content_type]
    filename = f"{client_id}_{slot}_{uuid4().hex[:12]}{ext}"
    dest = settings.photos_dir / filename
    dest.write_bytes(data)
    return f"photos/{filename}"


async def save_voice_note(upload: UploadFile, review_id: str) -> str:
    content_type = (upload.content_type or "audio/webm").split(";")[0].strip().lower()
    if content_type not in ALLOWED_AUDIO_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported audio format '{content_type}'.",
        )

    data = await read_bounded(upload, settings.max_upload_size_bytes, "Voice note")
    if not check_audio_magic(data):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid audio file signature. Please record or upload valid audio.",
        )

    ext = ALLOWED_AUDIO_TYPES[content_type]
    filename = f"voice_{review_id}_{uuid4().hex[:10]}{ext}"
    dest = settings.audio_dir / filename
    dest.write_bytes(data)
    return f"audio/{filename}"


def resolve_media_path(relative_path: Optional[str]) -> Optional[Path]:
    """Safely resolve a stored relative path inside upload_dir, blocking path traversal."""
    if not relative_path:
        return None
    root = settings.upload_dir.resolve()
    candidate = (root / relative_path).resolve()
    try:
        candidate.relative_to(root)
    except ValueError:
        return None
    if not candidate.exists() or not candidate.is_file():
        return None
    return candidate


def delete_media_file(relative_path: Optional[str]) -> None:
    path = resolve_media_path(relative_path)
    if path:
        try:
            path.unlink()
        except OSError:
            pass


def guess_media_type(path: Path) -> str:
    ext = path.suffix.lower()
    mapping = {
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".webp": "image/webp",
        ".webm": "audio/webm",
        ".ogg": "audio/ogg",
        ".m4a": "audio/mp4",
        ".mp3": "audio/mpeg",
        ".wav": "audio/wav",
    }
    return mapping.get(ext, "application/octet-stream")
