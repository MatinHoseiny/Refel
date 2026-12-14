"""
Refel v2 Coach Authentication & Practice Brand Settings Routes
Hardened with rate limiting, 72-byte bcrypt validation, strict hex color validation,
and scoped short-lived media_token issuance.
"""

import re
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from auth import (
    create_access_token,
    create_media_token,
    get_current_practitioner,
    hash_password,
    verify_password,
)
from database import get_db
from models import Practitioner
from services.demo_seeder import seed_demo_studio
from services.rate_limit import enforce_rate_limit

router = APIRouter()

HEX_COLOR_RE = re.compile(r"^#[0-9A-Fa-f]{6}$")


class RegisterRequest(BaseModel):
    email: str = Field(..., min_length=4, max_length=255)
    password: str = Field(..., min_length=8, max_length=72)
    full_name: str = Field(..., min_length=2, max_length=255)
    practice_name: str = Field(default="", max_length=255)
    role: str = Field(default="Performance Coach", max_length=100)
    default_unit: str = Field(default="kg", max_length=8)


class LoginRequest(BaseModel):
    email: str = Field(..., max_length=255)
    password: str = Field(..., max_length=128)


class PractitionerUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=255)
    practice_name: Optional[str] = Field(default=None, max_length=255)
    role: Optional[str] = Field(default=None, max_length=100)
    brand_color: Optional[str] = Field(default=None, max_length=20)
    default_unit: Optional[str] = Field(default=None, max_length=8)
    checkin_day: Optional[str] = Field(default=None, max_length=16)
    tagline: Optional[str] = Field(default=None, max_length=255)
    zero_retention_default: Optional[bool] = None


def serialize_practitioner(p: Practitioner) -> dict:
    safe_color = p.brand_color if (p.brand_color and HEX_COLOR_RE.match(p.brand_color)) else "#2D6A4F"
    return {
        "id": str(p.id),
        "email": p.email,
        "full_name": p.full_name,
        "practice_name": p.practice_name or f"{p.full_name} Coaching",
        "role": p.role,
        "brand_color": safe_color,
        "default_unit": p.default_unit if p.default_unit in ("kg", "lb") else "kg",
        "checkin_day": p.checkin_day or "Sunday",
        "tagline": p.tagline or "",
        "zero_retention_default": bool(p.zero_retention_default),
        "created_at": p.created_at.isoformat() if p.created_at else None,
    }


@router.post("/register", status_code=status.HTTP_201_CREATED)
async def register_practitioner(
    request: Request,
    payload: RegisterRequest,
    db: AsyncSession = Depends(get_db),
):
    enforce_rate_limit(request, "auth_register", limit=10, window_seconds=300)

    normalized_email = payload.email.strip().lower()
    if "@" not in normalized_email or "." not in normalized_email.split("@")[-1]:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Enter a valid email address")

    existing = await db.execute(select(Practitioner).where(Practitioner.email == normalized_email))
    if existing.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists. Please sign in.",
        )

    unit = payload.default_unit if payload.default_unit in ("kg", "lb") else "kg"
    practitioner = Practitioner(
        email=normalized_email,
        password_hash=hash_password(payload.password),
        full_name=payload.full_name.strip(),
        practice_name=(payload.practice_name or f"{payload.full_name.strip()} Studio").strip(),
        role=payload.role.strip() or "Performance Coach",
        default_unit=unit,
        checkin_day="Sunday",
        zero_retention_default=True,
    )
    db.add(practitioner)
    await db.commit()
    await db.refresh(practitioner)

    token = create_access_token(str(practitioner.id), practitioner.email)
    media_token = create_media_token(str(practitioner.id))
    return {
        "token": token,
        "media_token": media_token,
        "practitioner": serialize_practitioner(practitioner),
    }


@router.post("/login")
async def login_practitioner(
    request: Request,
    payload: LoginRequest,
    db: AsyncSession = Depends(get_db),
):
    enforce_rate_limit(request, "auth_login", limit=15, window_seconds=60)

    normalized_email = payload.email.strip().lower()
    result = await db.execute(select(Practitioner).where(Practitioner.email == normalized_email))
    practitioner = result.scalar_one_or_none()
    if not practitioner or not verify_password(payload.password, practitioner.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    token = create_access_token(str(practitioner.id), practitioner.email)
    media_token = create_media_token(str(practitioner.id))
    return {
        "token": token,
        "media_token": media_token,
        "practitioner": serialize_practitioner(practitioner),
    }


@router.post("/demo")
async def launch_demo_studio(
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    """1-click Live Demo authenticating into Dr. Elena Vance's seeded Refel Studio."""
    enforce_rate_limit(request, "auth_demo", limit=30, window_seconds=60)
    practitioner = await seed_demo_studio(db)
    token = create_access_token(str(practitioner.id), practitioner.email)
    media_token = create_media_token(str(practitioner.id))
    return {
        "token": token,
        "media_token": media_token,
        "practitioner": serialize_practitioner(practitioner),
    }


@router.get("/me")
async def get_me(practitioner: Practitioner = Depends(get_current_practitioner)):
    return {
        "practitioner": serialize_practitioner(practitioner),
        "media_token": create_media_token(str(practitioner.id)),
    }


@router.put("/me")
async def update_me(
    payload: PractitionerUpdateRequest,
    practitioner: Practitioner = Depends(get_current_practitioner),
    db: AsyncSession = Depends(get_db),
):
    if payload.full_name is not None:
        practitioner.full_name = payload.full_name.strip()
    if payload.practice_name is not None:
        practitioner.practice_name = payload.practice_name.strip()
    if payload.role is not None:
        practitioner.role = payload.role.strip()
    if payload.brand_color is not None:
        color = payload.brand_color.strip()
        if not HEX_COLOR_RE.match(color):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Brand color must be a valid 6-digit hex code (e.g. #2D6A4F).",
            )
        practitioner.brand_color = color
    if payload.default_unit is not None and payload.default_unit in ("kg", "lb"):
        practitioner.default_unit = payload.default_unit
    if payload.checkin_day is not None and payload.checkin_day.strip() in (
        "Sunday",
        "Monday",
        "Tuesday",
        "Wednesday",
        "Thursday",
        "Friday",
        "Saturday",
    ):
        practitioner.checkin_day = payload.checkin_day.strip()
    if payload.tagline is not None:
        practitioner.tagline = payload.tagline.strip()
    if payload.zero_retention_default is not None:
        practitioner.zero_retention_default = payload.zero_retention_default

    await db.commit()
    await db.refresh(practitioner)
    return {"practitioner": serialize_practitioner(practitioner)}
