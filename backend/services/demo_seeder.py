"""
Refel v2 Demo Workspace Seeder
Creates Dr. Elena Vance (Vance Performance Studio) with 4 realistic clients covering
every coach workflow state: Pending Review, Silent-Drift Churn Watch, Reviewed Card,
and Overdue Client — plus clean generated comparison frames & optional quarterly labs.
"""

from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path
from typing import Tuple

from PIL import Image, ImageDraw
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from auth import generate_magic_token, hash_password
from config import settings
from models import CheckIn, Client, ClientBiomarker, Practitioner, Review


def _generate_demo_progress_photo(filename: str, label: str, metric_text: str, accent: Tuple[int, int, int], progress_ratio: float) -> str:
    """
    Generate a tasteful, editorial studio silhouette/calibration comparison image (PNG)
    so the interactive Before/After Progress Photo Slider works immediately in Live Demo.
    """
    dest = settings.photos_dir / filename
    if dest.exists():
        return f"photos/{filename}"

    w, h = 720, 900
    bg_top = (18, 21, 25)
    bg_bot = (28, 33, 39)
    img = Image.new("RGB", (w, h), bg_top)
    draw = ImageDraw.Draw(img)

    # Subtle vertical editorial backdrop gradient
    for y in range(h):
        t = y / h
        r = int(bg_top[0] + (bg_bot[0] - bg_top[0]) * t)
        g = int(bg_top[1] + (bg_bot[1] - bg_top[1]) * t)
        b = int(bg_top[2] + (bg_bot[2] - bg_top[2]) * t)
        draw.line([(0, y), (w, y)], fill=(r, g, b))

    # Precision subtle architectural alignment grid
    grid_color = (42, 48, 56)
    for gx in range(90, w, 90):
        draw.line([(gx, 80), (gx, h - 120)], fill=grid_color, width=1)
    for gy in range(120, h - 120, 90):
        draw.line([(60, gy), (w - 60, gy)], fill=grid_color, width=1)

    # Center reference plumb line
    draw.line([(w // 2, 110), (w // 2, h - 140)], fill=(accent[0] // 2, accent[1] // 2, accent[2] // 2), width=2)

    # Clean geometric athletic posture silhouette (subtly leaner/taller at higher progress_ratio)
    cx = w // 2
    sil_color = (232, 227, 219) if progress_ratio > 0.5 else (188, 184, 177)
    outline_color = accent

    # Head
    draw.ellipse([cx - 44, 150, cx + 44, 240], fill=sil_color, outline=outline_color, width=2)

    # Shoulders & Torso taper (refines slightly from Week 1 -> Week 6)
    shoulder_w = int(112 + 8 * progress_ratio)
    waist_w = int(84 - 16 * progress_ratio)
    hip_w = int(96 - 10 * progress_ratio)
    torso = [
        (cx - shoulder_w, 275),
        (cx + shoulder_w, 275),
        (cx + waist_w, 455),
        (cx + hip_w, 535),
        (cx - hip_w, 535),
        (cx - waist_w, 455),
    ]
    draw.polygon(torso, fill=sil_color, outline=outline_color)

    # Arms
    draw.rounded_rectangle([cx - shoulder_w - 34, 282, cx - shoulder_w - 4, 515], radius=14, fill=sil_color)
    draw.rounded_rectangle([cx + shoulder_w + 4, 282, cx + shoulder_w + 34, 515], radius=14, fill=sil_color)

    # Legs
    draw.rounded_rectangle([cx - hip_w + 10, 545, cx - 14, 760], radius=18, fill=sil_color)
    draw.rounded_rectangle([cx + 14, 545, cx + hip_w - 10, 760], radius=18, fill=sil_color)

    # Waist calibration callout line
    draw.line([(cx - 180, 455), (cx + 180, 455)], fill=accent, width=2)
    draw.ellipse([cx - waist_w - 5, 450, cx - waist_w + 5, 460], fill=accent)
    draw.ellipse([cx + waist_w - 5, 450, cx + waist_w + 5, 460], fill=accent)

    # Minimal editorial frame header & footer bar
    draw.rectangle([36, 36, w - 36, 92], fill=(14, 16, 19), outline=(52, 58, 66), width=1)
    draw.text((58, 56), f"REFEL CALIBRATION FRAME  |  {label}", fill=(244, 242, 237))

    draw.rectangle([36, h - 106, w - 36, h - 36], fill=(14, 16, 19), outline=accent, width=1)
    draw.text((58, h - 80), metric_text, fill=(143, 192, 169))

    img.save(str(dest), format="PNG")
    return f"photos/{filename}"


async def seed_demo_studio(db: AsyncSession) -> Practitioner:
    """Ensure the demo coach & 4 rich Refel v2 clients exist idempotently."""
    demo_email = "coach@refel.io"
    result = await db.execute(select(Practitioner).where(Practitioner.email == demo_email))
    practitioner = result.scalar_one_or_none()

    if not practitioner:
        practitioner = Practitioner(
            email=demo_email,
            password_hash=hash_password("RefelDemo2026!"),
            full_name="Dr. Elena Vance",
            practice_name="Vance Performance Studio",
            role="Performance & Nutrition Coach",
            brand_color="#2D6A4F",
            zero_retention_default=True,
            default_unit="kg",
            checkin_day="Sunday",
            tagline="Evidence-led weekly calibration for athletes & executives.",
        )
        db.add(practitioner)
        await db.flush()
    else:
        if not practitioner.tagline:
            practitioner.tagline = "Evidence-led weekly calibration for athletes & executives."
            practitioner.practice_name = practitioner.practice_name or "Vance Performance Studio"
            practitioner.default_unit = practitioner.default_unit or "kg"
            practitioner.checkin_day = practitioner.checkin_day or "Sunday"

    existing_clients = await db.execute(
        select(Client).where(Client.practitioner_id == practitioner.id)
    )
    if existing_clients.scalars().first() is not None:
        return practitioner

    now = datetime.now(timezone.utc)

    # Generate comparison frames for Maya Lin (Week 1 vs Week 6)
    maya_w1_photo = _generate_demo_progress_photo(
        "demo_maya_wk1_front.png",
        "WEEK 01  ·  BASELINE",
        "65.4 KG   |   WAIST 74.5 CM   |   FRONT ALIGNED",
        (160, 166, 174),
        0.1,
    )
    maya_w6_photo = _generate_demo_progress_photo(
        "demo_maya_wk6_front.png",
        "WEEK 06  ·  LATEST",
        "62.1 KG (-3.3 KG)   |   WAIST 70.2 CM   |   FRONT ALIGNED",
        (143, 192, 169),
        0.95,
    )

    # -----------------------------------------------------------------
    # 1. MAYA LIN — Pending Review (Strong Progress + Optional Labs)
    # -----------------------------------------------------------------
    maya = Client(
        practitioner_id=practitioner.id,
        name="Maya Lin",
        email="maya.lin@example.com",
        goal="fat_loss",
        target_weight_kg=Decimal("60.5"),
        checkin_token=generate_magic_token(),
        checkin_frequency_days=7,
        coach_notes="Half-marathon prep block. Keeping protein >= 135g while trimming 0.5 kg/wk.",
    )
    db.add(maya)
    await db.flush()

    maya_weeks = [
        (1, 35, 65.4, 74.5, 7.1, 4, 2, 4, 88, 84, 9800, "Hit every tempo run and prepped lunches Sunday.", "Late-night snacking after Tuesday intervals.", "Excited to get started on the 12-week block.", maya_w1_photo, "reviewed"),
        (2, 28, 64.8, 73.8, 7.3, 4, 2, 4, 90, 86, 10200, "Morning runs felt much lighter.", "Slight soreness in calves.", "Feeling dialed in on breakfast protein.", None, "reviewed"),
        (3, 21, 64.1, 72.9, 7.0, 4, 3, 4, 85, 85, 9600, "PR'd 10k pacing drill.", "Work deadline cut Wednesday sleep to 6h.", "Kept calories right on target despite work crunch.", None, "reviewed"),
        (4, 14, 63.4, 71.8, 7.5, 5, 2, 5, 95, 90, 11100, "Best energy all month, zero afternoon crash.", "None really — recovery felt awesome.", "Loved the extra 25g carbs before Saturday long run.", None, "reviewed"),
        (5, 7, 62.7, 71.0, 7.2, 4, 2, 4, 90, 88, 10400, "Waist down another 0.8 cm.", "Busy weekend social dinner.", "Logged everything honestly and stayed within weekly avg.", None, "reviewed"),
        (6, 0, 62.1, 70.2, 6.8, 4, 3, 5, 92, 90, 10950, "Down 0.6 kg again and hit 16km run effortlessly at Zone 2!", "Sleep dipped slightly to 6.8h from late emails.", "Should we bump pre-long-run carbs slightly next week?", maya_w6_photo, "pending"),
    ]
    maya_checkins = []
    for wk, days_ago, wt, waist, slp, en, st, dig, tr, nu, steps, wins, strug, note, photo, st_flag in maya_weeks:
        ci = CheckIn(
            client_id=maya.id,
            week_number=wk,
            submitted_at=now - timedelta(days=days_ago, hours=2 if days_ago == 0 else 0),
            weight_kg=Decimal(str(wt)),
            waist_cm=Decimal(str(waist)),
            sleep_hours=Decimal(str(slp)),
            energy_score=en,
            stress_score=st,
            digestion_score=dig,
            training_adherence=tr,
            nutrition_adherence=nu,
            steps_avg=steps,
            wins_note=wins,
            struggles_note=strug,
            client_note=note,
            photo_front_path=photo,
            status=st_flag,
        )
        db.add(ci)
        maya_checkins.append(ci)
    await db.flush()

    # Populate realistic MyFitnessPal 7-day nutrition summary on Maya Week 6
    maya_checkins[-1].nutrition_source = "myfitnesspal"
    maya_checkins[-1].nutrition_import_type = "csv"
    maya_checkins[-1].nutrition_avg_calories = 1940
    maya_checkins[-1].nutrition_avg_protein_g = 142
    maya_checkins[-1].nutrition_avg_carbs_g = 204
    maya_checkins[-1].nutrition_avg_fat_g = 58
    maya_checkins[-1].nutrition_avg_fiber_g = 31
    maya_checkins[-1].nutrition_days_logged = 7

    # Publish Week 5 review for Maya so history shows a completed prior review
    db.add(
        Review(
            checkin_id=maya_checkins[4].id,
            client_id=maya.id,
            practitioner_id=practitioner.id,
            review_token=generate_magic_token(),
            headline="Textbook momentum — down 2.7 kg in 5 weeks",
            coach_note="Your consistency through the social dinner is exactly why the scale is moving without crashing your run pace. Hold steady on macros this week.",
            action_tags=["Keep Plan", "Carb Timing"],
            next_week_focus="Add +30g carbs Friday evening before Saturday's 16km run.",
            calories_target=1950,
            protein_target_g=140,
            published_at=now - timedelta(days=6, hours=18),
            client_viewed_at=now - timedelta(days=6, hours=15),
        )
    )

    # Optional Quiet Quarterly Labs for Maya
    maya_labs = [
        ("Vitamin D (25-OH)", "Vitamins", 54, "ng/mL", "30 - 100", "45 - 70", "optimal", date.today() - timedelta(days=10)),
        ("Ferritin", "Iron Panel", 24, "ng/mL", "15 - 150", "45 - 100", "borderline", date.today() - timedelta(days=10)),
        ("HbA1c", "Metabolic", 5.1, "%", "4.0 - 5.6", "4.8 - 5.2", "optimal", date.today() - timedelta(days=10)),
        ("hs-CRP", "Inflammation", 0.6, "mg/L", "0.0 - 3.0", "0.0 - 1.0", "optimal", date.today() - timedelta(days=10)),
    ]
    for name, cat, val, unit, ref, opt, st_lab, mdate in maya_labs:
        db.add(
            ClientBiomarker(
                client_id=maya.id,
                marker_name=name,
                category=cat,
                value=Decimal(str(val)),
                unit=unit,
                reference_range=ref,
                optimal_range=opt,
                status=st_lab,
                measured_date=mdate,
                source_filename="zero-retention://quarterly-panel.pdf",
                zero_retention=True,
            )
        )

    # -----------------------------------------------------------------
    # 2. MARCUS CHEN — Pending Review + SILENT-DRIFT CHURN WATCH
    # -----------------------------------------------------------------
    marcus = Client(
        practitioner_id=practitioner.id,
        name="Marcus Chen",
        email="marcus.chen@example.com",
        goal="recomp",
        target_weight_kg=Decimal("82.0"),
        checkin_token=generate_magic_token(),
        checkin_frequency_days=7,
        coach_notes="Tech founder, frequent flights. High-risk churn pattern when travel hits — proactively simplify training to 2x/wk during travel.",
    )
    db.add(marcus)
    await db.flush()

    marcus_weeks = [
        (1, 28, 86.2, 91.0, 7.2, 4, 3, 4, 90, 85, 8900, "Solid start, hit all 4 lifts.", "Restaurant lunches hard to track.", "Ready to drop waist under 88 cm.", "reviewed"),
        (2, 21, 85.7, 90.3, 7.4, 4, 2, 4, 92, 88, 9400, "Bench and RDL both went up.", "None.", "Feeling strong.", "reviewed"),
        (3, 14, 85.4, 89.8, 7.1, 4, 3, 4, 88, 82, 8500, "Kept steps high.", "Late board prep Thursday.", "Energy slightly lower Friday.", "reviewed"),
        (4, 7, 85.5, 90.0, 6.3, 3, 4, 3, 76, 70, 6900, "Managed 3 sessions.", "Flight delays wrecked sleep and hotel meals.", "Starting to feel stretched thin.", "reviewed"),
        (5, 0, 86.1, 90.6, 5.4, 2, 5, 3, 55, 58, 5200, "Honestly barely held on — did 2 short hotel workouts.", "5.4h sleep all week, crazy product launch stress, missed 2 lifts and ordered takeout 4 nights.", "Not sure I can keep up with 4 days/wk right now, feeling frustrated.", "pending"),
    ]
    marcus_checkins = []
    for wk, days_ago, wt, waist, slp, en, st, dig, tr, nu, steps, wins, strug, note, st_flag in marcus_weeks:
        ci = CheckIn(
            client_id=marcus.id,
            week_number=wk,
            submitted_at=now - timedelta(days=days_ago, hours=4 if days_ago == 0 else 0),
            weight_kg=Decimal(str(wt)),
            waist_cm=Decimal(str(waist)),
            sleep_hours=Decimal(str(slp)),
            energy_score=en,
            stress_score=st,
            digestion_score=dig,
            training_adherence=tr,
            nutrition_adherence=nu,
            steps_avg=steps,
            wins_note=wins,
            struggles_note=strug,
            client_note=note,
            status=st_flag,
        )
        db.add(ci)
        marcus_checkins.append(ci)
    await db.flush()

    # -----------------------------------------------------------------
    # 3. DANIEL BROOKS — Reviewed (Live Published Weekly Review Card!)
    # -----------------------------------------------------------------
    daniel = Client(
        practitioner_id=practitioner.id,
        name="Daniel Brooks",
        email="daniel.brooks@example.com",
        goal="performance",
        target_weight_kg=Decimal("84.0"),
        checkin_token=generate_magic_token(),
        checkin_frequency_days=7,
        coach_notes="Strength + longevity client. Lowering ApoB via Zone 2 + 40g daily fiber while pushing squat.",
    )
    db.add(daniel)
    await db.flush()

    daniel_weeks = [
        (6, 15, 84.8, 86.2, 7.6, 4, 2, 5, 92, 90, 10200, "Hit 140kg back squat for 5.", "None.", "Digestion great with higher fiber.", "reviewed"),
        (7, 8, 84.5, 85.9, 7.8, 5, 2, 5, 95, 92, 10600, "Zone 2 heart rate dropped 4 bpm at same pace.", "Slight hip tightness.", "Ready to push top set next week.", "reviewed"),
        (8, 1, 84.3, 85.6, 7.9, 5, 1, 5, 96, 94, 11200, "Best training week of the year — zero joint ache, great sleep.", "Nothing negative to report.", "Ready for week 9 progression.", "reviewed"),
    ]
    daniel_checkins = []
    for wk, days_ago, wt, waist, slp, en, st, dig, tr, nu, steps, wins, strug, note, st_flag in daniel_weeks:
        ci = CheckIn(
            client_id=daniel.id,
            week_number=wk,
            submitted_at=now - timedelta(days=days_ago),
            weight_kg=Decimal(str(wt)),
            waist_cm=Decimal(str(waist)),
            sleep_hours=Decimal(str(slp)),
            energy_score=en,
            stress_score=st,
            digestion_score=dig,
            training_adherence=tr,
            nutrition_adherence=nu,
            steps_avg=steps,
            wins_note=wins,
            struggles_note=strug,
            client_note=note,
            status=st_flag,
        )
        db.add(ci)
        daniel_checkins.append(ci)
    await db.flush()

    # Populate realistic MacroFactor 7-day nutrition summary on Daniel Week 8
    daniel_checkins[-1].nutrition_source = "macrofactor"
    daniel_checkins[-1].nutrition_import_type = "csv"
    daniel_checkins[-1].nutrition_avg_calories = 2540
    daniel_checkins[-1].nutrition_avg_protein_g = 188
    daniel_checkins[-1].nutrition_avg_carbs_g = 265
    daniel_checkins[-1].nutrition_avg_fat_g = 78
    daniel_checkins[-1].nutrition_avg_fiber_g = 42
    daniel_checkins[-1].nutrition_days_logged = 7

    db.add(
        Review(
            checkin_id=daniel_checkins[-1].id,
            client_id=daniel.id,
            practitioner_id=practitioner.id,
            review_token=generate_magic_token(),
            headline="Elite recovery — clear to push loading in Week 9",
            coach_note="7.9 hours of sleep paired with 96% training adherence is rare. Your waist is trending down while squat numbers climb, which confirms recomp is working.",
            action_tags=["Push Load", "Keep Macros"],
            next_week_focus="Add +2.5 kg to top squat set and keep psyllium husk + 40g fiber locked in before our next lipid retest.",
            calories_target=2550,
            protein_target_g=190,
            published_at=now - timedelta(hours=18),
            client_viewed_at=now - timedelta(hours=3),
        )
    )

    daniel_labs = [
        ("ApoB", "Lipids", 108, "mg/dL", "50 - 90", "55 - 80", "flagged", date.today() - timedelta(days=14)),
        ("Fasting Insulin", "Metabolic", 6.2, "uIU/mL", "2.6 - 24.9", "2.0 - 6.0", "optimal", date.today() - timedelta(days=14)),
        ("HDL Cholesterol", "Lipids", 62, "mg/dL", "40 - 90", "55 - 85", "optimal", date.today() - timedelta(days=14)),
    ]
    for name, cat, val, unit, ref, opt, st_lab, mdate in daniel_labs:
        db.add(
            ClientBiomarker(
                client_id=daniel.id,
                marker_name=name,
                category=cat,
                value=Decimal(str(val)),
                unit=unit,
                reference_range=ref,
                optimal_range=opt,
                status=st_lab,
                measured_date=mdate,
                source_filename="zero-retention://lipids-q4.pdf",
                zero_retention=True,
            )
        )

    # -----------------------------------------------------------------
    # 4. SOFIA ALVAREZ — HIGH CHURN RISK (Overdue 12 days + Unopened Review)
    # -----------------------------------------------------------------
    sofia = Client(
        practitioner_id=practitioner.id,
        name="Sofia Alvarez",
        email="sofia.alvarez@example.com",
        goal="maintenance",
        target_weight_kg=Decimal("59.0"),
        checkin_token=generate_magic_token(),
        checkin_frequency_days=7,
        coach_notes="Post-partum strength rebuild. Watch for missed check-ins — reach out with a quick low-pressure voice note.",
    )
    db.add(sofia)
    await db.flush()

    sofia_ci = CheckIn(
        client_id=sofia.id,
        week_number=4,
        submitted_at=now - timedelta(days=12),
        weight_kg=Decimal("60.4"),
        waist_cm=Decimal("71.5"),
        sleep_hours=Decimal("5.8"),
        energy_score=2,
        stress_score=4,
        digestion_score=4,
        training_adherence=62,
        nutrition_adherence=70,
        steps_avg=6400,
        wins_note="Got two 30-min strength sessions done at home.",
        struggles_note="Baby teething — broken sleep all week.",
        client_note="Feeling guilty I missed the third workout.",
        status="reviewed",
    )
    db.add(sofia_ci)
    await db.flush()

    db.add(
        Review(
            checkin_id=sofia_ci.id,
            client_id=sofia.id,
            practitioner_id=practitioner.id,
            review_token=generate_magic_token(),
            headline="Zero guilt — 2 sessions on 5.8h sleep is a huge win",
            coach_note="We are scaling next week to two crisp 25-minute mobility + strength anchors until sleep normalizes.",
            action_tags=["Deload Week", "Sleep Priority"],
            next_week_focus="Just two 25-min home sessions + 20-min stroller walk.",
            published_at=now - timedelta(days=11),
            client_viewed_at=None,  # Unopened -> feeds churn watch!
        )
    )

    await db.commit()
    return practitioner
