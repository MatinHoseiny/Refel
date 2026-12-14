"""
Refel v2 Public Zero-Login Magic Link Routes
1. /api/public/checkin/{checkin_token} — 90-second mobile client check-in submission
2. /api/public/review/{review_token}   — Apple-Health-grade Branded Weekly Review Card
3. /api/public/review/{review_token}/media/{kind} — Scoped private media streaming
"""

from datetime import datetime, timezone
from decimal import Decimal
from typing import Optional
from uuid import uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from config import settings
from database import get_db
from models import CheckIn, Client, Practitioner, Review
from services.churn_engine import compute_checkin_deltas
from services.media import (
    check_image_magic,
    guess_media_type,
    read_bounded,
    resolve_media_path,
    save_progress_photo,
)
from services.nutrition_parser import (
    ALLOWED_NUTRITION_SOURCES,
    extract_nutrition_from_screenshot,
    parse_nutrition_csv,
)
from services.rate_limit import enforce_key_rate_limit, enforce_rate_limit

router = APIRouter()


def _opt_decimal(val: Optional[str], low: float, high: float, label: str) -> Optional[Decimal]:
    if val is None or str(val).strip() == "":
        return None
    try:
        num = float(val)
    except ValueError:
        raise HTTPException(status_code=400, detail=f"Invalid number for {label}")
    if num < low or num > high:
        raise HTTPException(status_code=400, detail=f"{label} must be between {low} and {high}")
    return Decimal(str(round(num, 2)))


def _opt_int(val: Optional[str], low: int, high: int, label: str) -> Optional[int]:
    if val is None or str(val).strip() == "":
        return None
    try:
        num = int(round(float(val)))
    except ValueError:
        raise HTTPException(status_code=400, detail=f"Invalid integer for {label}")
    if num < low or num > high:
        raise HTTPException(status_code=400, detail=f"{label} must be between {low} and {high}")
    return num


def _studio_brand(practitioner: Practitioner) -> dict:
    return {
        "coach_name": practitioner.full_name,
        "practice_name": practitioner.practice_name or f"{practitioner.full_name} Coaching",
        "role": practitioner.role,
        "brand_color": practitioner.brand_color or "#2D6A4F",
        "default_unit": practitioner.default_unit if practitioner.default_unit in ("kg", "lb") else "kg",
        "tagline": practitioner.tagline or "",
    }


@router.get("/checkin/{checkin_token}")
async def get_public_checkin_form(
    request: Request,
    checkin_token: str,
    db: AsyncSession = Depends(get_db),
):
    """Fetch client context & coach branding for the zero-login weekly check-in page."""
    enforce_rate_limit(request, "pub_checkin_get", limit=60, window_seconds=60)
    res = await db.execute(select(Client).where(Client.checkin_token == checkin_token))
    client = res.scalar_one_or_none()
    if not client or client.is_archived:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="This check-in link is invalid or expired.")

    prac_res = await db.execute(select(Practitioner).where(Practitioner.id == client.practitioner_id))
    practitioner = prac_res.scalar_one()

    ci_res = await db.execute(
        select(CheckIn)
        .where(CheckIn.client_id == client.id)
        .order_by(CheckIn.submitted_at.desc())
        .limit(1)
    )
    last_ci = ci_res.scalar_one_or_none()

    rev_res = await db.execute(
        select(Review)
        .where(Review.client_id == client.id)
        .order_by(Review.published_at.desc())
        .limit(1)
    )
    last_review = rev_res.scalar_one_or_none()

    next_week = (last_ci.week_number + 1) if last_ci else 1

    return {
        "brand": _studio_brand(practitioner),
        "client": {
            "first_name": client.name.split()[0],
            "full_name": client.name,
            "goal": client.goal,
            "next_week_number": next_week,
        },
        "last_checkin": {
            "week_number": last_ci.week_number,
            "submitted_at": last_ci.submitted_at.isoformat(),
            "weight_kg": float(last_ci.weight_kg) if last_ci.weight_kg is not None else None,
            "waist_cm": float(last_ci.waist_cm) if last_ci.waist_cm is not None else None,
            "sleep_hours": float(last_ci.sleep_hours) if last_ci.sleep_hours is not None else None,
        }
        if last_ci
        else None,
        "latest_review_token": last_review.review_token if last_review else None,
    }


@router.post("/checkin/{checkin_token}/parse-nutrition")
async def preview_parse_nutrition(
    request: Request,
    checkin_token: str,
    source: str = Form(default="other"),
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
):
    """
    Instant pre-submit parser for MyFitnessPal / MacroFactor / Cronometer / Lose It! / Yazio
    CSV exports (deterministic, zero API key) or screenshots (optional Gemini Vision).
    """
    enforce_rate_limit(request, "pub_nutr_parse", limit=15, window_seconds=600)
    res = await db.execute(select(Client).where(Client.checkin_token == checkin_token))
    client = res.scalar_one_or_none()
    if not client or client.is_archived:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invalid check-in link.")

    clean_source = source.strip().lower()
    if clean_source not in ALLOWED_NUTRITION_SOURCES:
        clean_source = "other"

    fname = (file.filename or "").lower()
    ctype = (file.content_type or "").split(";")[0].strip().lower()

    if fname.endswith(".csv") or ctype in ("text/csv", "application/vnd.ms-excel", "text/plain"):
        raw = await read_bounded(file, 5 * 1024 * 1024, "Nutrition CSV")
        try:
            parsed = parse_nutrition_csv(raw, clean_source)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))
        return {"parsed": parsed}

    if ctype in ("image/jpeg", "image/jpg", "image/png", "image/webp"):
        raw = await read_bounded(file, 10 * 1024 * 1024, "Nutrition screenshot")
        if not check_image_magic(raw):
            raise HTTPException(status_code=400, detail="Invalid screenshot image signature.")
        tmp = settings.labs_tmp_dir / f"nutr_{uuid4().hex}.img"
        tmp.write_bytes(raw)
        try:
            parsed = await extract_nutrition_from_screenshot(tmp, clean_source)
        finally:
            try:
                tmp.unlink(missing_ok=True)
            except OSError:
                pass
        return {"parsed": parsed}

    raise HTTPException(
        status_code=400,
        detail="Upload a .csv export or a JPG/PNG/WebP weekly summary screenshot.",
    )


@router.post("/checkin/{checkin_token}", status_code=status.HTTP_201_CREATED)
async def submit_public_checkin(
    request: Request,
    checkin_token: str,
    weight_kg: Optional[str] = Form(default=None),
    waist_cm: Optional[str] = Form(default=None),
    sleep_hours: Optional[str] = Form(default=None),
    energy_score: Optional[str] = Form(default=None),
    stress_score: Optional[str] = Form(default=None),
    digestion_score: Optional[str] = Form(default=None),
    training_adherence: Optional[str] = Form(default=None),
    nutrition_adherence: Optional[str] = Form(default=None),
    steps_avg: Optional[str] = Form(default=None),
    wins_note: str = Form(default=""),
    struggles_note: str = Form(default=""),
    client_note: str = Form(default=""),
    nutrition_source: Optional[str] = Form(default=None),
    nutrition_import_type: Optional[str] = Form(default=None),
    nutrition_avg_calories: Optional[str] = Form(default=None),
    nutrition_avg_protein_g: Optional[str] = Form(default=None),
    nutrition_avg_carbs_g: Optional[str] = Form(default=None),
    nutrition_avg_fat_g: Optional[str] = Form(default=None),
    nutrition_avg_fiber_g: Optional[str] = Form(default=None),
    nutrition_days_logged: Optional[str] = Form(default=None),
    nutrition_csv: Optional[UploadFile] = File(default=None),
    nutrition_screenshot: Optional[UploadFile] = File(default=None),
    photo_front: Optional[UploadFile] = File(default=None),
    photo_side: Optional[UploadFile] = File(default=None),
    photo_back: Optional[UploadFile] = File(default=None),
    db: AsyncSession = Depends(get_db),
):
    """Submit a weekly check-in via magic link (no login required)."""
    enforce_rate_limit(request, "pub_checkin_post", limit=10, window_seconds=600)
    enforce_key_rate_limit("pub_checkin_token", checkin_token[:64], limit=10, window_seconds=3600)
    res = await db.execute(select(Client).where(Client.checkin_token == checkin_token))
    client = res.scalar_one_or_none()
    if not client or client.is_archived:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="This check-in link is invalid or expired.")

    max_wk_res = await db.execute(
        select(func.coalesce(func.max(CheckIn.week_number), 0)).where(CheckIn.client_id == client.id)
    )
    next_week = int(max_wk_res.scalar() or 0) + 1

    wt = _opt_decimal(weight_kg, 25.0, 320.0, "Weight")
    waist = _opt_decimal(waist_cm, 40.0, 220.0, "Waist")
    slp = _opt_decimal(sleep_hours, 1.0, 18.0, "Sleep hours")
    en = _opt_int(energy_score, 1, 5, "Energy")
    st = _opt_int(stress_score, 1, 5, "Stress")
    dig = _opt_int(digestion_score, 1, 5, "Digestion")
    tr = _opt_int(training_adherence, 0, 100, "Training adherence")
    nu = _opt_int(nutrition_adherence, 0, 100, "Nutrition adherence")
    steps = _opt_int(steps_avg, 0, 80000, "Daily steps")

    front_path = await save_progress_photo(photo_front, str(client.id), "front") if photo_front and photo_front.filename else None
    side_path = await save_progress_photo(photo_side, str(client.id), "side") if photo_side and photo_side.filename else None
    back_path = await save_progress_photo(photo_back, str(client.id), "back") if photo_back and photo_back.filename else None

    # Nutrition tracker import (CSV deterministic parse, private screenshot, or verified summary)
    nutr_src = nutrition_source.strip().lower() if nutrition_source else None
    if nutr_src not in ALLOWED_NUTRITION_SOURCES:
        nutr_src = None
    nutr_type = nutrition_import_type.strip().lower() if nutrition_import_type else None
    if nutr_type not in ("csv", "screenshot", "manual"):
        nutr_type = None

    n_cal = _opt_int(nutrition_avg_calories, 300, 10000, "Avg calories")
    n_prot = _opt_int(nutrition_avg_protein_g, 5, 600, "Avg protein")
    n_carb = _opt_int(nutrition_avg_carbs_g, 0, 1500, "Avg carbs")
    n_fat = _opt_int(nutrition_avg_fat_g, 0, 400, "Avg fat")
    n_fib = _opt_int(nutrition_avg_fiber_g, 0, 200, "Avg fiber")
    n_days = _opt_int(nutrition_days_logged, 1, 31, "Days logged")
    nutr_shot_path = None

    if nutrition_csv and nutrition_csv.filename and n_cal is None and n_prot is None:
        raw_csv = await read_bounded(nutrition_csv, 5 * 1024 * 1024, "Nutrition CSV")
        try:
            parsed = parse_nutrition_csv(raw_csv, nutr_src)
            nutr_src = parsed["source"]
            nutr_type = "csv"
            n_cal = parsed["avg_calories"]
            n_prot = parsed["avg_protein_g"]
            n_carb = parsed["avg_carbs_g"]
            n_fat = parsed["avg_fat_g"]
            n_fib = parsed["avg_fiber_g"]
            n_days = parsed["days_logged"]
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))

    if nutrition_screenshot and nutrition_screenshot.filename:
        nutr_shot_path = await save_progress_photo(nutrition_screenshot, str(client.id), "nutrition")
        if not nutr_type:
            nutr_type = "screenshot"
        if not nutr_src:
            nutr_src = "other"

    if (n_cal is not None or n_prot is not None) and not nutr_type:
        nutr_type = "manual"
    if nutr_type and not nutr_src:
        nutr_src = "other"

    checkin = CheckIn(
        client_id=client.id,
        week_number=next_week,
        submitted_at=datetime.now(timezone.utc),
        weight_kg=wt,
        waist_cm=waist,
        sleep_hours=slp,
        energy_score=en,
        stress_score=st,
        digestion_score=dig,
        training_adherence=tr,
        nutrition_adherence=nu,
        steps_avg=steps,
        wins_note=(wins_note or "").strip()[:1500],
        struggles_note=(struggles_note or "").strip()[:1500],
        client_note=(client_note or "").strip()[:2000],
        photo_front_path=front_path,
        photo_side_path=side_path,
        photo_back_path=back_path,
        nutrition_source=nutr_src,
        nutrition_import_type=nutr_type,
        nutrition_avg_calories=n_cal,
        nutrition_avg_protein_g=n_prot,
        nutrition_avg_carbs_g=n_carb,
        nutrition_avg_fat_g=n_fat,
        nutrition_avg_fiber_g=n_fib,
        nutrition_days_logged=n_days,
        nutrition_screenshot_path=nutr_shot_path,
        status="pending",
    )
    db.add(checkin)
    await db.commit()
    await db.refresh(checkin)

    return {
        "submitted": True,
        "checkin_id": str(checkin.id),
        "week_number": checkin.week_number,
        "submitted_at": checkin.submitted_at.isoformat(),
    }


@router.get("/review/{review_token}")
async def get_public_review_card(
    request: Request,
    review_token: str,
    db: AsyncSession = Depends(get_db),
):
    """
    Serve the client-facing Apple-Health-grade Branded Weekly Review Card.
    Records client_viewed_at on first open so the coach sees live engagement.
    """
    enforce_rate_limit(request, "pub_review_get", limit=60, window_seconds=60)
    rev_res = await db.execute(select(Review).where(Review.review_token == review_token))
    review = rev_res.scalar_one_or_none()
    if not review:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Weekly Review Card not found.")

    if review.client_viewed_at is None:
        review.client_viewed_at = datetime.now(timezone.utc)
        await db.commit()

    client_res = await db.execute(select(Client).where(Client.id == review.client_id))
    client = client_res.scalar_one()

    prac_res = await db.execute(select(Practitioner).where(Practitioner.id == review.practitioner_id))
    practitioner = prac_res.scalar_one()

    all_ci_res = await db.execute(
        select(CheckIn)
        .where(CheckIn.client_id == client.id)
        .order_by(CheckIn.submitted_at.asc())
    )
    all_checkins = list(all_ci_res.scalars().all())
    idx = next((i for i, c in enumerate(all_checkins) if c.id == review.checkin_id), -1)
    if idx == -1:
        raise HTTPException(status_code=404, detail="Check-in linked to review not found.")

    current_ci = all_checkins[idx]
    prev_ci = all_checkins[idx - 1] if idx > 0 else None
    baseline_ci = all_checkins[0] if idx > 0 else None

    wow = compute_checkin_deltas(current_ci, prev_ci)
    since_start = compute_checkin_deltas(current_ci, baseline_ci) if baseline_ci else None

    # Find earliest baseline photo for the side-by-side comparison slider
    baseline_front_ci = next((c for c in all_checkins[:idx] if c.photo_front_path), None)
    has_photo_compare = bool(current_ci.photo_front_path and baseline_front_ci)

    trend_points = [
        {
            "week": c.week_number,
            "date": c.submitted_at.strftime("%b %d"),
            "weight_kg": float(c.weight_kg) if c.weight_kg is not None else None,
            "training_adherence": c.training_adherence,
            "sleep_hours": float(c.sleep_hours) if c.sleep_hours is not None else None,
        }
        for c in all_checkins[: idx + 1][-8:]
    ]

    return {
        "brand": _studio_brand(practitioner),
        "client": {
            "first_name": client.name.split()[0],
            "full_name": client.name,
            "goal": client.goal,
        },
        "review": {
            "id": str(review.id),
            "review_token": review.review_token,
            "week_number": current_ci.week_number,
            "headline": review.headline,
            "coach_note": review.coach_note,
            "action_tags": review.action_tags or [],
            "next_week_focus": review.next_week_focus,
            "calories_target": review.calories_target,
            "protein_target_g": review.protein_target_g,
            "has_voice_note": bool(review.voice_note_path),
            "voice_duration_sec": review.voice_duration_sec,
            "voice_url": f"/api/public/review/{review.review_token}/media/voice" if review.voice_note_path else None,
            "published_at": review.published_at.isoformat() if review.published_at else None,
        },
        "metrics": {
            "weight_kg": float(current_ci.weight_kg) if current_ci.weight_kg is not None else None,
            "waist_cm": float(current_ci.waist_cm) if current_ci.waist_cm is not None else None,
            "sleep_hours": float(current_ci.sleep_hours) if current_ci.sleep_hours is not None else None,
            "energy_score": current_ci.energy_score,
            "stress_score": current_ci.stress_score,
            "training_adherence": current_ci.training_adherence,
            "nutrition_adherence": current_ci.nutrition_adherence,
            "steps_avg": current_ci.steps_avg,
            "wow": wow,
            "since_start": since_start,
        },
        "nutrition": {
            "source": current_ci.nutrition_source,
            "import_type": current_ci.nutrition_import_type,
            "avg_calories": current_ci.nutrition_avg_calories,
            "avg_protein_g": current_ci.nutrition_avg_protein_g,
            "avg_carbs_g": current_ci.nutrition_avg_carbs_g,
            "avg_fat_g": current_ci.nutrition_avg_fat_g,
            "avg_fiber_g": current_ci.nutrition_avg_fiber_g,
            "days_logged": current_ci.nutrition_days_logged,
        }
        if (current_ci.nutrition_avg_calories or current_ci.nutrition_avg_protein_g)
        else None,
        "photos": {
            "has_compare": has_photo_compare,
            "before_week": baseline_front_ci.week_number if baseline_front_ci else None,
            "after_week": current_ci.week_number,
            "before_url": f"/api/public/review/{review.review_token}/media/front_start" if has_photo_compare else None,
            "after_url": f"/api/public/review/{review.review_token}/media/front_now" if current_ci.photo_front_path else None,
        },
        "trend": trend_points,
        "checkin_url": f"/c/{client.checkin_token}",
    }


@router.get("/review/{review_token}/media/{kind}")
async def stream_public_review_media(
    review_token: str,
    kind: str,
    db: AsyncSession = Depends(get_db),
):
    """Stream strictly scoped voice note or progress photo belonging to a published Review Card."""
    rev_res = await db.execute(select(Review).where(Review.review_token == review_token))
    review = rev_res.scalar_one_or_none()
    if not review:
        raise HTTPException(status_code=404, detail="Not found")

    rel_path: Optional[str] = None
    if kind == "voice":
        rel_path = review.voice_note_path
    else:
        all_ci_res = await db.execute(
            select(CheckIn)
            .where(CheckIn.client_id == review.client_id)
            .order_by(CheckIn.submitted_at.asc())
        )
        all_checkins = list(all_ci_res.scalars().all())
        idx = next((i for i, c in enumerate(all_checkins) if c.id == review.checkin_id), -1)
        if idx == -1:
            raise HTTPException(status_code=404, detail="Not found")
        curr = all_checkins[idx]
        if kind == "front_now":
            rel_path = curr.photo_front_path
        elif kind == "side_now":
            rel_path = curr.photo_side_path
        elif kind == "back_now":
            rel_path = curr.photo_back_path
        elif kind == "front_start":
            base = next((c for c in all_checkins[:idx] if c.photo_front_path), None)
            rel_path = base.photo_front_path if base else None
        elif kind == "side_start":
            base = next((c for c in all_checkins[:idx] if c.photo_side_path), None)
            rel_path = base.photo_side_path if base else None
        elif kind == "back_start":
            base = next((c for c in all_checkins[:idx] if c.photo_back_path), None)
            rel_path = base.photo_back_path if base else None
        else:
            raise HTTPException(status_code=400, detail="Invalid media kind")

    file_path = resolve_media_path(rel_path)
    if not file_path:
        raise HTTPException(status_code=404, detail="Media file not found")

    return FileResponse(
        path=str(file_path),
        media_type=guess_media_type(file_path),
        headers={
            "Cache-Control": "private, max-age=1800",
            "X-Content-Type-Options": "nosniff",
            "Referrer-Policy": "no-referrer",
        },
    )
