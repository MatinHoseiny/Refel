"""
Refel v2 Deterministic Analytics & Silent-Drift Churn Engine
Computes Week-over-Week deltas, baseline comparisons, streaks, and transparent
churn-risk signals with zero LLM hallucinations.
"""

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional


def _to_float(val: Any) -> Optional[float]:
    if val is None:
        return None
    try:
        return float(val)
    except (TypeError, ValueError):
        return None


def _round_delta(curr: Optional[float], prev: Optional[float], digits: int = 1) -> Optional[float]:
    if curr is None or prev is None:
        return None
    return round(curr - prev, digits)


def compute_streak(checkins_desc: List[Any]) -> int:
    """Count consecutive weekly check-ins spaced <= 10 days apart from latest."""
    if not checkins_desc:
        return 0
    now = datetime.now(timezone.utc)
    latest_dt = checkins_desc[0].submitted_at
    if latest_dt.tzinfo is None:
        latest_dt = latest_dt.replace(tzinfo=timezone.utc)
    if (now - latest_dt).days > 11:
        return 0

    streak = 1
    prev_dt = latest_dt
    for ci in checkins_desc[1:]:
        dt = ci.submitted_at
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        gap = (prev_dt - dt).days
        if gap <= 11:
            streak += 1
            prev_dt = dt
        else:
            break
    return streak


def compute_checkin_deltas(current: Any, previous: Optional[Any]) -> Dict[str, Optional[float]]:
    """Compute exact numeric diffs between two check-ins."""
    if not current or not previous:
        return {
            "weight_kg": None,
            "waist_cm": None,
            "sleep_hours": None,
            "energy_score": None,
            "stress_score": None,
            "training_adherence": None,
            "nutrition_adherence": None,
            "steps_avg": None,
        }
    return {
        "weight_kg": _round_delta(_to_float(current.weight_kg), _to_float(previous.weight_kg), 2),
        "waist_cm": _round_delta(_to_float(current.waist_cm), _to_float(previous.waist_cm), 1),
        "sleep_hours": _round_delta(_to_float(current.sleep_hours), _to_float(previous.sleep_hours), 1),
        "energy_score": _round_delta(_to_float(current.energy_score), _to_float(previous.energy_score), 0),
        "stress_score": _round_delta(_to_float(current.stress_score), _to_float(previous.stress_score), 0),
        "training_adherence": _round_delta(
            _to_float(current.training_adherence), _to_float(previous.training_adherence), 0
        ),
        "nutrition_adherence": _round_delta(
            _to_float(current.nutrition_adherence), _to_float(previous.nutrition_adherence), 0
        ),
        "steps_avg": _round_delta(_to_float(current.steps_avg), _to_float(previous.steps_avg), 0),
    }


def compute_client_analytics(
    client: Any,
    checkins_desc: List[Any],
    latest_review: Optional[Any] = None,
) -> Dict[str, Any]:
    """
    Deterministic client intelligence:
    - Week-over-Week deltas + baseline Week 1 comparison
    - Silent-drift churn score & human-readable reasons
    - Action priority score for Speed Inbox sorting
    """
    now = datetime.now(timezone.utc)
    latest = checkins_desc[0] if checkins_desc else None
    previous = checkins_desc[1] if len(checkins_desc) > 1 else None
    baseline = checkins_desc[-1] if len(checkins_desc) > 1 else None

    wow = compute_checkin_deltas(latest, previous)
    since_start = compute_checkin_deltas(latest, baseline) if baseline and baseline.id != latest.id else None

    days_since_checkin: Optional[int] = None
    if latest and latest.submitted_at:
        dt = latest.submitted_at
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        days_since_checkin = max(0, (now - dt).days)

    freq = client.checkin_frequency_days or 7
    is_overdue = days_since_checkin is not None and days_since_checkin > (freq + 2)

    # Silent-drift churn scoring (0 - 100)
    score = 0
    reasons: List[str] = []

    if days_since_checkin is not None:
        if days_since_checkin >= freq + 7:
            score += 55
            reasons.append(f"Overdue {days_since_checkin}d since last check-in")
        elif days_since_checkin >= freq + 3:
            score += 35
            reasons.append(f"Late check-in ({days_since_checkin}d ago)")

    if latest:
        tr = _to_float(latest.training_adherence)
        nu = _to_float(latest.nutrition_adherence)
        sl = _to_float(latest.sleep_hours)
        st = _to_float(latest.stress_score)
        en = _to_float(latest.energy_score)

        if tr is not None and tr < 65:
            score += 25
            reasons.append(f"Training adherence dipped to {int(tr)}%")
        elif wow["training_adherence"] is not None and wow["training_adherence"] <= -15:
            score += 20
            reasons.append(f"Training dropped {int(abs(wow['training_adherence']))}% WoW")

        if nu is not None and nu < 65:
            score += 20
            reasons.append(f"Nutrition adherence at {int(nu)}%")
        elif wow["nutrition_adherence"] is not None and wow["nutrition_adherence"] <= -15:
            score += 15
            reasons.append(f"Nutrition dropped {int(abs(wow['nutrition_adherence']))}% WoW")

        if sl is not None and sl < 6.0:
            score += 18
            reasons.append(f"Sleep averaging {sl:.1f}h")

        if st is not None and st >= 4:
            score += 15
            reasons.append(f"High stress ({int(st)}/5)")

        if en is not None and en <= 2:
            score += 15
            reasons.append(f"Low energy ({int(en)}/5)")

    if latest_review and latest_review.client_viewed_at is None and latest_review.published_at:
        pub = latest_review.published_at
        if pub.tzinfo is None:
            pub = pub.replace(tzinfo=timezone.utc)
        unopened_days = (now - pub).days
        if unopened_days >= 3:
            score += 15
            reasons.append(f"Last review unopened ({unopened_days}d)")

    score = min(100, score)
    if score >= 50:
        churn_risk = "high"
    elif score >= 25:
        churn_risk = "watch"
    else:
        churn_risk = "low"

    # Build a crisp, factual 1-line brief for the coach
    brief_parts: List[str] = []
    if latest:
        if wow["weight_kg"] is not None:
            sign = "+" if wow["weight_kg"] > 0 else ""
            brief_parts.append(f"{sign}{wow['weight_kg']:.1f} kg WoW")
        elif latest.weight_kg is not None:
            brief_parts.append(f"{float(latest.weight_kg):.1f} kg baseline")
        if latest.training_adherence is not None:
            brief_parts.append(f"{int(latest.training_adherence)}% training")
        if latest.sleep_hours is not None:
            brief_parts.append(f"{float(latest.sleep_hours):.1f}h sleep")
    else:
        brief_parts.append("Awaiting first check-in")

    has_pending = bool(latest and latest.status == "pending")

    # Priority ordering for Speed Inbox:
    # Pending + High Risk > Pending > High Risk Overdue > Watch > Reviewed
    priority_score = 0
    if has_pending:
        priority_score += 200
    if churn_risk == "high":
        priority_score += 120
    elif churn_risk == "watch":
        priority_score += 60
    if is_overdue:
        priority_score += 40
    priority_score += score // 2

    return {
        "has_pending_checkin": has_pending,
        "days_since_checkin": days_since_checkin,
        "is_overdue": is_overdue,
        "streak_weeks": compute_streak(checkins_desc),
        "total_checkins": len(checkins_desc),
        "churn_risk": churn_risk,
        "churn_score": score,
        "churn_reasons": reasons[:4],
        "wow": wow,
        "since_start": since_start,
        "auto_brief": " · ".join(brief_parts),
        "priority_score": priority_score,
    }
