"""
Refel v2 Coach Studio API Routes
Fast, zero-N+1 endpoints for the Split-Screen Speed Inbox, Client Management,
Anti-Loom Review Publishing (with Voice Notes), Quiet Quarterly Labs, and Private Media.
"""

import json
import logging
import math
from collections import defaultdict
from datetime import date, datetime, timezone
from decimal import Decimal
from typing import Any, Dict, List, Optional
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from auth import (
    ensure_client_access,
    generate_magic_token,
    get_current_practitioner,
    get_media_practitioner,
)
from config import settings
from database import get_db
from models import CheckIn, Client, ClientBiomarker, Practitioner, Review
from services.churn_engine import compute_checkin_deltas, compute_client_analytics
from services.lab_extractor import extract_biomarkers_from_file
from services.media import (
    check_image_magic,
    check_pdf_magic,
    delete_media_file,
    guess_media_type,
    read_bounded,
    resolve_media_path,
    save_voice_note,
)

logger = logging.getLogger(__name__)
router = APIRouter()


class ClientCreateRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    email: Optional[str] = Field(default=None, max_length=255)
    goal: str = Field(default="performance", max_length=40)
    target_weight_kg: Optional[float] = Field(default=None, ge=25, le=320)
    checkin_frequency_days: int = Field(default=7, ge=3, le=30)
    coach_notes: str = Field(default="", max_length=3000)


class ClientUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=255)
    email: Optional[str] = Field(default=None, max_length=255)
    goal: Optional[str] = Field(default=None, max_length=40)
    target_weight_kg: Optional[float] = Field(default=None, ge=25, le=320)
    checkin_frequency_days: Optional[int] = Field(default=None, ge=3, le=30)
    coach_notes: Optional[str] = Field(default=None, max_length=3000)
    is_archived: Optional[bool] = None


class ManualBiomarkerRequest(BaseModel):
    marker_name: str = Field(..., min_length=1, max_length=140)
    category: str = Field(default="General", max_length=55)
    value: float
    unit: str = Field(default="", max_length=35)
    reference_range: str = Field(default="", max_length=75)
    optimal_range: str = Field(default="", max_length=75)
    status: str = Field(default="optimal", max_length=24)
    measured_date: Optional[str] = None


def _serialize_review(r: Optional[Review]) -> Optional[dict]:
    if not r:
        return None
    return {
        "id": str(r.id),
        "checkin_id": str(r.checkin_id),
        "review_token": r.review_token,
        "review_url": f"/r/{r.review_token}",
        "headline": r.headline,
        "coach_note": r.coach_note,
        "action_tags": r.action_tags or [],
        "next_week_focus": r.next_week_focus,
        "calories_target": r.calories_target,
        "protein_target_g": r.protein_target_g,
        "has_voice_note": bool(r.voice_note_path),
        "voice_duration_sec": r.voice_duration_sec,
        "published_at": r.published_at.isoformat() if r.published_at else None,
        "client_viewed_at": r.client_viewed_at.isoformat() if r.client_viewed_at else None,
    }


def _serialize_checkin(ci: CheckIn, prev_ci: Optional[CheckIn], review: Optional[Review]) -> dict:
    return {
        "id": str(ci.id),
        "client_id": str(ci.client_id),
        "week_number": ci.week_number,
        "submitted_at": ci.submitted_at.isoformat() if ci.submitted_at else None,
        "weight_kg": float(ci.weight_kg) if ci.weight_kg is not None else None,
        "waist_cm": float(ci.waist_cm) if ci.waist_cm is not None else None,
        "sleep_hours": float(ci.sleep_hours) if ci.sleep_hours is not None else None,
        "energy_score": ci.energy_score,
        "stress_score": ci.stress_score,
        "digestion_score": ci.digestion_score,
        "training_adherence": ci.training_adherence,
        "nutrition_adherence": ci.nutrition_adherence,
        "steps_avg": ci.steps_avg,
        "wins_note": ci.wins_note or "",
        "struggles_note": ci.struggles_note or "",
        "client_note": ci.client_note or "",
        "has_front_photo": bool(ci.photo_front_path),
        "has_side_photo": bool(ci.photo_side_path),
        "has_back_photo": bool(ci.photo_back_path),
        "nutrition": {
            "source": ci.nutrition_source,
            "import_type": ci.nutrition_import_type,
            "avg_calories": ci.nutrition_avg_calories,
            "avg_protein_g": ci.nutrition_avg_protein_g,
            "avg_carbs_g": ci.nutrition_avg_carbs_g,
            "avg_fat_g": ci.nutrition_avg_fat_g,
            "avg_fiber_g": ci.nutrition_avg_fiber_g,
            "days_logged": ci.nutrition_days_logged,
            "has_screenshot": bool(ci.nutrition_screenshot_path),
        }
        if (
            ci.nutrition_source
            or ci.nutrition_avg_calories is not None
            or ci.nutrition_avg_protein_g is not None
            or ci.nutrition_screenshot_path
        )
        else None,
        "status": ci.status,
        "wow": compute_checkin_deltas(ci, prev_ci),
        "review": _serialize_review(review),
    }


def _serialize_client_base(c: Client) -> dict:
    return {
        "id": str(c.id),
        "name": c.name,
        "email": c.email,
        "goal": c.goal,
        "target_weight_kg": float(c.target_weight_kg) if c.target_weight_kg is not None else None,
        "checkin_token": c.checkin_token,
        "checkin_url": f"/c/{c.checkin_token}",
        "checkin_frequency_days": c.checkin_frequency_days,
        "coach_notes": c.coach_notes or "",
        "is_archived": bool(c.is_archived),
        "created_at": c.created_at.isoformat() if c.created_at else None,
    }


# =====================================================================
# SPEED INBOX (Zero-N+1 Bulk Query)
# =====================================================================

@router.get("/inbox")
async def get_studio_inbox(
    include_archived: bool = Query(default=False),
    practitioner: Practitioner = Depends(get_current_practitioner),
    db: AsyncSession = Depends(get_db),
):
    """
    Return the entire sorted Speed Inbox in 4 batched SQL queries (zero N+1):
    Pending Reviews + High Churn Risk clients float to the top automatically.
    """
    q = select(Client).where(Client.practitioner_id == practitioner.id)
    if not include_archived:
        q = q.where(Client.is_archived.is_(False))
    clients_res = await db.execute(q.order_by(Client.created_at.desc()))
    clients = list(clients_res.scalars().all())

    if not clients:
        return {
            "counts": {"all": 0, "pending": 0, "at_risk": 0, "reviewed": 0},
            "clients": [],
        }

    client_ids = [c.id for c in clients]

    ci_res = await db.execute(
        select(CheckIn)
        .where(CheckIn.client_id.in_(client_ids))
        .order_by(CheckIn.submitted_at.desc())
    )
    checkins_by_client: Dict[UUID, List[CheckIn]] = defaultdict(list)
    for ci in ci_res.scalars().all():
        checkins_by_client[ci.client_id].append(ci)

    rev_res = await db.execute(
        select(Review)
        .where(Review.client_id.in_(client_ids))
        .order_by(Review.published_at.desc())
    )
    latest_review_by_client: Dict[UUID, Review] = {}
    for rev in rev_res.scalars().all():
        if rev.client_id not in latest_review_by_client:
            latest_review_by_client[rev.client_id] = rev

    lab_res = await db.execute(
        select(ClientBiomarker.client_id, func.count(ClientBiomarker.id))
        .where(ClientBiomarker.client_id.in_(client_ids))
        .group_by(ClientBiomarker.client_id)
    )
    labs_count_map = {row[0]: int(row[1]) for row in lab_res.all()}

    items = []
    pending_count = 0
    at_risk_count = 0
    reviewed_count = 0

    for c in clients:
        ci_list = checkins_by_client.get(c.id, [])
        latest_rev = latest_review_by_client.get(c.id)
        analytics = compute_client_analytics(c, ci_list, latest_rev)
        latest_ci = ci_list[0] if ci_list else None

        if analytics["has_pending_checkin"]:
            pending_count += 1
        elif latest_ci:
            reviewed_count += 1

        if analytics["churn_risk"] in ("watch", "high"):
            at_risk_count += 1

        items.append(
            {
                **_serialize_client_base(c),
                "analytics": analytics,
                "labs_count": labs_count_map.get(c.id, 0),
                "latest_checkin": {
                    "id": str(latest_ci.id),
                    "week_number": latest_ci.week_number,
                    "submitted_at": latest_ci.submitted_at.isoformat(),
                    "weight_kg": float(latest_ci.weight_kg) if latest_ci.weight_kg is not None else None,
                    "training_adherence": latest_ci.training_adherence,
                    "sleep_hours": float(latest_ci.sleep_hours) if latest_ci.sleep_hours is not None else None,
                    "status": latest_ci.status,
                }
                if latest_ci
                else None,
                "latest_review": _serialize_review(latest_rev),
            }
        )

    items.sort(key=lambda x: x["analytics"]["priority_score"], reverse=True)

    return {
        "counts": {
            "all": len(items),
            "pending": pending_count,
            "at_risk": at_risk_count,
            "reviewed": reviewed_count,
        },
        "clients": items,
    }


# =====================================================================
# CLIENT DOSSIER & CRUD
# =====================================================================

@router.get("/clients/{client_id}")
async def get_client_dossier(
    client_id: UUID,
    practitioner: Practitioner = Depends(get_current_practitioner),
    db: AsyncSession = Depends(get_db),
):
    """Fetch complete check-in history, WoW diffs, photo comparison pointers, and review status."""
    client = await ensure_client_access(db, client_id, practitioner)

    ci_res = await db.execute(
        select(CheckIn)
        .where(CheckIn.client_id == client.id)
        .order_by(CheckIn.submitted_at.desc())
    )
    checkins_desc = list(ci_res.scalars().all())

    rev_res = await db.execute(
        select(Review)
        .where(Review.client_id == client.id)
        .order_by(Review.published_at.desc())
    )
    reviews = list(rev_res.scalars().all())
    review_by_checkin = {r.checkin_id: r for r in reviews}
    latest_review = reviews[0] if reviews else None

    lab_count_res = await db.execute(
        select(func.count(ClientBiomarker.id)).where(ClientBiomarker.client_id == client.id)
    )
    labs_count = int(lab_count_res.scalar() or 0)

    analytics = compute_client_analytics(client, checkins_desc, latest_review)

    serialized_checkins = []
    for i, ci in enumerate(checkins_desc):
        prev_ci = checkins_desc[i + 1] if i + 1 < len(checkins_desc) else None
        serialized_checkins.append(_serialize_checkin(ci, prev_ci, review_by_checkin.get(ci.id)))

    # Earliest & latest front-photo check-ins for instant Week 1 vs Latest drag slider
    checkins_asc = list(reversed(checkins_desc))
    photo_checkins = [c for c in checkins_asc if c.photo_front_path]
    photo_compare = None
    if len(photo_checkins) >= 2:
        photo_compare = {
            "before_checkin_id": str(photo_checkins[0].id),
            "before_week": photo_checkins[0].week_number,
            "before_date": photo_checkins[0].submitted_at.strftime("%b %d"),
            "after_checkin_id": str(photo_checkins[-1].id),
            "after_week": photo_checkins[-1].week_number,
            "after_date": photo_checkins[-1].submitted_at.strftime("%b %d"),
        }
    elif len(photo_checkins) == 1:
        photo_compare = {
            "before_checkin_id": None,
            "after_checkin_id": str(photo_checkins[0].id),
            "after_week": photo_checkins[0].week_number,
            "after_date": photo_checkins[0].submitted_at.strftime("%b %d"),
        }

    trend = [
        {
            "checkin_id": str(c.id),
            "week": c.week_number,
            "date": c.submitted_at.strftime("%b %d"),
            "weight_kg": float(c.weight_kg) if c.weight_kg is not None else None,
            "waist_cm": float(c.waist_cm) if c.waist_cm is not None else None,
            "sleep_hours": float(c.sleep_hours) if c.sleep_hours is not None else None,
            "training_adherence": c.training_adherence,
            "nutrition_adherence": c.nutrition_adherence,
        }
        for c in checkins_asc[-10:]
    ]

    return {
        "client": _serialize_client_base(client),
        "analytics": analytics,
        "checkins": serialized_checkins,
        "photo_compare": photo_compare,
        "trend": trend,
        "labs_count": labs_count,
    }


@router.post("/clients", status_code=status.HTTP_201_CREATED)
async def create_client(
    payload: ClientCreateRequest,
    practitioner: Practitioner = Depends(get_current_practitioner),
    db: AsyncSession = Depends(get_db),
):
    allowed_goals = {"fat_loss", "muscle_gain", "recomp", "performance", "maintenance"}
    goal = payload.goal if payload.goal in allowed_goals else "performance"

    client = Client(
        practitioner_id=practitioner.id,
        name=payload.name.strip(),
        email=payload.email.strip().lower() if payload.email else None,
        goal=goal,
        target_weight_kg=Decimal(str(round(payload.target_weight_kg, 2))) if payload.target_weight_kg is not None else None,
        checkin_token=generate_magic_token(),
        checkin_frequency_days=payload.checkin_frequency_days,
        coach_notes=payload.coach_notes.strip(),
    )
    db.add(client)
    await db.commit()
    await db.refresh(client)
    return {"client": _serialize_client_base(client)}


@router.put("/clients/{client_id}")
async def update_client(
    client_id: UUID,
    payload: ClientUpdateRequest,
    practitioner: Practitioner = Depends(get_current_practitioner),
    db: AsyncSession = Depends(get_db),
):
    client = await ensure_client_access(db, client_id, practitioner)
    if payload.name is not None:
        client.name = payload.name.strip()
    if payload.email is not None:
        client.email = payload.email.strip().lower() or None
    if payload.goal is not None and payload.goal in {"fat_loss", "muscle_gain", "recomp", "performance", "maintenance"}:
        client.goal = payload.goal
    if payload.target_weight_kg is not None:
        client.target_weight_kg = Decimal(str(round(payload.target_weight_kg, 2)))
    if payload.checkin_frequency_days is not None:
        client.checkin_frequency_days = payload.checkin_frequency_days
    if payload.coach_notes is not None:
        client.coach_notes = payload.coach_notes.strip()
    if payload.is_archived is not None:
        client.is_archived = payload.is_archived

    await db.commit()
    await db.refresh(client)
    return {"client": _serialize_client_base(client)}


@router.post("/clients/{client_id}/rotate-token")
async def rotate_client_checkin_token(
    client_id: UUID,
    practitioner: Practitioner = Depends(get_current_practitioner),
    db: AsyncSession = Depends(get_db),
):
    """Regenerate a client's magic check-in URL token cleanly if leaked."""
    client = await ensure_client_access(db, client_id, practitioner)
    client.checkin_token = generate_magic_token()
    await db.commit()
    await db.refresh(client)
    return {"client": _serialize_client_base(client)}


@router.delete("/clients/{client_id}")
async def delete_client(
    client_id: UUID,
    practitioner: Practitioner = Depends(get_current_practitioner),
    db: AsyncSession = Depends(get_db),
):
    """Delete client and sweep all private progress photos & voice notes from disk."""
    client = await ensure_client_access(db, client_id, practitioner)

    ci_res = await db.execute(select(CheckIn).where(CheckIn.client_id == client.id))
    for ci in ci_res.scalars().all():
        delete_media_file(ci.photo_front_path)
        delete_media_file(ci.photo_side_path)
        delete_media_file(ci.photo_back_path)
        delete_media_file(ci.nutrition_screenshot_path)

    rev_res = await db.execute(select(Review).where(Review.client_id == client.id))
    for rev in rev_res.scalars().all():
        delete_media_file(rev.voice_note_path)

    await db.delete(client)
    await db.commit()
    return {"deleted": True, "client_id": str(client_id)}


# =====================================================================
# ANTI-LOOM REVIEW COMPOSER (PUBLISH + OPTIONAL VOICE NOTE)
# =====================================================================

@router.post("/checkins/{checkin_id}/review")
async def publish_checkin_review(
    checkin_id: UUID,
    headline: str = Form(default=""),
    coach_note: str = Form(default=""),
    action_tags: str = Form(default="[]"),
    next_week_focus: str = Form(default=""),
    calories_target: Optional[str] = Form(default=None),
    protein_target_g: Optional[str] = Form(default=None),
    voice_duration_sec: Optional[str] = Form(default=None),
    remove_voice_note: str = Form(default="false"),
    voice_note: Optional[UploadFile] = File(default=None),
    practitioner: Practitioner = Depends(get_current_practitioner),
    db: AsyncSession = Depends(get_db),
):
    """Publish or update a Weekly Review Card with optional recorded voice note."""
    ci_res = await db.execute(select(CheckIn).where(CheckIn.id == checkin_id))
    checkin = ci_res.scalar_one_or_none()
    if not checkin:
        raise HTTPException(status_code=404, detail="Check-in not found")

    client = await ensure_client_access(db, checkin.client_id, practitioner)

    try:
        parsed_tags = json.loads(action_tags) if action_tags else []
        if not isinstance(parsed_tags, list):
            parsed_tags = []
        clean_tags = [str(t).strip()[:40] for t in parsed_tags if str(t).strip()][:6]
    except json.JSONDecodeError:
        clean_tags = []

    cal_val = None
    if calories_target and calories_target.strip():
        try:
            c_num = int(calories_target.strip())
            if 500 <= c_num <= 10000:
                cal_val = c_num
            else:
                raise HTTPException(status_code=400, detail="Calories target must be between 500 and 10,000 kcal.")
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid calories target.")

    prot_val = None
    if protein_target_g and protein_target_g.strip():
        try:
            p_num = int(protein_target_g.strip())
            if 20 <= p_num <= 600:
                prot_val = p_num
            else:
                raise HTTPException(status_code=400, detail="Protein target must be between 20g and 600g.")
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid protein target.")

    dur_val = None
    if voice_duration_sec and voice_duration_sec.strip():
        try:
            d_num = int(voice_duration_sec.strip())
            dur_val = max(1, min(180, d_num))
        except ValueError:
            dur_val = None

    if not headline.strip() and not coach_note.strip() and not next_week_focus.strip() and not voice_note:
        raise HTTPException(
            status_code=400,
            detail="Add a short headline, coach note, next-week focus, or voice note before publishing.",
        )

    existing_res = await db.execute(select(Review).where(Review.checkin_id == checkin.id))
    review = existing_res.scalar_one_or_none()

    if review is None:
        review = Review(
            id=uuid4(),
            checkin_id=checkin.id,
            client_id=client.id,
            practitioner_id=practitioner.id,
            review_token=generate_magic_token(),
        )
        db.add(review)

    review.headline = (headline.strip() or f"Week {checkin.week_number} Review")[:250]
    review.coach_note = coach_note.strip()[:3000]
    review.action_tags = clean_tags
    review.next_week_focus = next_week_focus.strip()[:1200]
    review.calories_target = cal_val
    review.protein_target_g = prot_val
    review.published_at = datetime.now(timezone.utc)

    if remove_voice_note.lower() == "true" and review.voice_note_path:
        delete_media_file(review.voice_note_path)
        review.voice_note_path = None
        review.voice_duration_sec = None

    if voice_note and voice_note.filename:
        if review.voice_note_path:
            delete_media_file(review.voice_note_path)
        review.voice_note_path = await save_voice_note(voice_note, str(review.id))
        review.voice_duration_sec = dur_val

    checkin.status = "reviewed"
    await db.commit()
    await db.refresh(review)

    return {"review": _serialize_review(review)}


# =====================================================================
# QUIET OPTIONAL QUARTERLY LABS DRAWER
# =====================================================================

@router.get("/clients/{client_id}/labs")
async def list_client_labs(
    client_id: UUID,
    practitioner: Practitioner = Depends(get_current_practitioner),
    db: AsyncSession = Depends(get_db),
):
    client = await ensure_client_access(db, client_id, practitioner)
    res = await db.execute(
        select(ClientBiomarker)
        .where(ClientBiomarker.client_id == client.id)
        .order_by(ClientBiomarker.measured_date.desc(), ClientBiomarker.created_at.desc())
    )
    rows = list(res.scalars().all())
    return {
        "has_gemini_ocr": settings.has_real_gemini_key,
        "markers": [
            {
                "id": str(m.id),
                "marker_name": m.marker_name,
                "category": m.category,
                "value": float(m.value),
                "unit": m.unit,
                "reference_range": m.reference_range,
                "optimal_range": m.optimal_range,
                "status": m.status,
                "measured_date": m.measured_date.isoformat() if m.measured_date else None,
                "source_filename": m.source_filename,
                "zero_retention": bool(m.zero_retention),
            }
            for m in rows
        ],
    }


@router.post("/clients/{client_id}/labs", status_code=status.HTTP_201_CREATED)
async def add_manual_biomarker(
    client_id: UUID,
    payload: ManualBiomarkerRequest,
    practitioner: Practitioner = Depends(get_current_practitioner),
    db: AsyncSession = Depends(get_db),
):
    client = await ensure_client_access(db, client_id, practitioner)
    if not math.isfinite(payload.value):
        raise HTTPException(status_code=400, detail="Biomarker value must be a finite number.")
    mdate = date.today()
    if payload.measured_date:
        try:
            mdate = date.fromisoformat(payload.measured_date)
        except ValueError:
            pass
    st_val = payload.status.lower() if payload.status.lower() in ("optimal", "borderline", "flagged") else "optimal"

    marker = ClientBiomarker(
        client_id=client.id,
        marker_name=payload.marker_name.strip(),
        category=payload.category.strip() or "General",
        value=Decimal(str(payload.value)),
        unit=payload.unit.strip(),
        reference_range=payload.reference_range.strip(),
        optimal_range=payload.optimal_range.strip(),
        status=st_val,
        measured_date=mdate,
        source_filename="manual",
        zero_retention=True,
    )
    db.add(marker)
    await db.commit()
    await db.refresh(marker)
    return {
        "marker": {
            "id": str(marker.id),
            "marker_name": marker.marker_name,
            "category": marker.category,
            "value": float(marker.value),
            "unit": marker.unit,
            "reference_range": marker.reference_range,
            "optimal_range": marker.optimal_range,
            "status": marker.status,
            "measured_date": marker.measured_date.isoformat(),
            "zero_retention": True,
        }
    }


@router.post("/clients/{client_id}/labs/upload")
async def upload_quarterly_lab_pdf(
    client_id: UUID,
    file: UploadFile = File(...),
    practitioner: Practitioner = Depends(get_current_practitioner),
    db: AsyncSession = Depends(get_db),
):
    """Zero-Retention optional lab PDF/image extractor — unlinks raw file right after parsing."""
    client = await ensure_client_access(db, client_id, practitioner)
    content_type = (file.content_type or "").lower()
    if content_type not in ("application/pdf", "image/jpeg", "image/png", "image/webp"):
        raise HTTPException(status_code=400, detail="Upload a PDF, JPG, PNG, or WebP lab report.")

    raw_bytes = await read_bounded(file, settings.max_upload_size_bytes, "Lab report")
    if content_type == "application/pdf":
        if not check_pdf_magic(raw_bytes):
            raise HTTPException(status_code=400, detail="Invalid PDF file signature.")
    elif not check_image_magic(raw_bytes):
        raise HTTPException(status_code=400, detail="Invalid image file signature.")

    tmp_path = settings.labs_tmp_dir / f"tmp_{uuid4().hex}.bin"
    tmp_path.write_bytes(raw_bytes)
    try:
        extracted = await extract_biomarkers_from_file(tmp_path, content_type)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    finally:
        # Strict Zero-Retention: always purge raw medical PDF immediately
        try:
            tmp_path.unlink(missing_ok=True)
        except OSError:
            pass

    mdate = date.today()
    if extracted.get("measured_date"):
        try:
            mdate = date.fromisoformat(extracted["measured_date"])
        except ValueError:
            pass

    saved = []
    for item in extracted.get("markers", []):
        m = ClientBiomarker(
            client_id=client.id,
            marker_name=item["marker_name"],
            category=item["category"],
            value=Decimal(str(item["value"])),
            unit=item["unit"],
            reference_range=item["reference_range"],
            optimal_range=item["optimal_range"],
            status=item["status"],
            measured_date=mdate,
            source_filename=f"zero-retention://{file.filename or 'lab.pdf'}",
            zero_retention=True,
        )
        db.add(m)
        saved.append(m)

    await db.commit()
    return {"extracted_count": len(saved), "zero_retention_purged": True}


@router.delete("/labs/{marker_id}")
async def delete_client_biomarker(
    marker_id: UUID,
    practitioner: Practitioner = Depends(get_current_practitioner),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(ClientBiomarker).where(ClientBiomarker.id == marker_id))
    marker = res.scalar_one_or_none()
    if not marker:
        raise HTTPException(status_code=404, detail="Biomarker not found")
    await ensure_client_access(db, marker.client_id, practitioner)
    await db.delete(marker)
    await db.commit()
    return {"deleted": True}


# =====================================================================
# AUTHENTICATED PRIVATE MEDIA STREAMING (COACH ONLY)
# =====================================================================

@router.get("/media/photo/{checkin_id}/{slot}")
async def get_coach_checkin_photo(
    checkin_id: UUID,
    slot: str,
    practitioner: Practitioner = Depends(get_media_practitioner),
    db: AsyncSession = Depends(get_db),
):
    ci_res = await db.execute(select(CheckIn).where(CheckIn.id == checkin_id))
    ci = ci_res.scalar_one_or_none()
    if not ci:
        raise HTTPException(status_code=404, detail="Check-in not found")
    await ensure_client_access(db, ci.client_id, practitioner)

    slot_map = {
        "front": ci.photo_front_path,
        "side": ci.photo_side_path,
        "back": ci.photo_back_path,
        "nutrition": ci.nutrition_screenshot_path,
    }
    if slot not in slot_map:
        raise HTTPException(status_code=400, detail="Slot must be front, side, back, or nutrition")

    path = resolve_media_path(slot_map[slot])
    if not path:
        raise HTTPException(status_code=404, detail="Photo not found")

    return FileResponse(
        path=str(path),
        media_type=guess_media_type(path),
        headers={
            "Cache-Control": "private, max-age=1800",
            "X-Content-Type-Options": "nosniff",
            "Referrer-Policy": "no-referrer",
        },
    )


@router.get("/media/voice/{review_id}")
async def get_coach_review_voice(
    review_id: UUID,
    practitioner: Practitioner = Depends(get_media_practitioner),
    db: AsyncSession = Depends(get_db),
):
    rev_res = await db.execute(select(Review).where(Review.id == review_id))
    rev = rev_res.scalar_one_or_none()
    if not rev or rev.practitioner_id != practitioner.id:
        raise HTTPException(status_code=404, detail="Voice note not found")

    path = resolve_media_path(rev.voice_note_path)
    if not path:
        raise HTTPException(status_code=404, detail="Voice file not found")

    return FileResponse(
        path=str(path),
        media_type=guess_media_type(path),
        headers={
            "Cache-Control": "private, max-age=1800",
            "X-Content-Type-Options": "nosniff",
            "Referrer-Policy": "no-referrer",
        },
    )
