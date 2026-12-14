"""
Refel v2.1 Multi-App Nutrition Parser (CSV + Optional Vision Screenshot OCR)
Supports real CSV exports from:
  - MyFitnessPal (multi-row meal diary grouped & summed per Date!)
  - MacroFactor (daily summary rows)
  - Cronometer (daily servings or summary rows, supports kcal & kJ)
  - Lose It! / Yazio / generic nutrition CSVs
Zero external paid APIs required for CSV; optional Gemini Vision OCR for screenshots.
"""

from collections import defaultdict
import csv
import io
import json
import math
from pathlib import Path
import re
from typing import Any, Dict, List, Optional, Tuple

from config import settings

ALLOWED_NUTRITION_SOURCES = {
    "myfitnesspal",
    "macrofactor",
    "cronometer",
    "loseit",
    "yazio",
    "other",
}


def _clean_header(h: str) -> str:
    return re.sub(r"\s+", " ", (h or "").strip().lower())


def _parse_float(raw: Any) -> Optional[float]:
    if raw is None:
        return None
    s = str(raw).strip()
    if not s or s in ("-", "--", "N/A", "n/a", "null", "None"):
        return None
    # Strip trailing units (e.g. "142 g", "1,950 kcal")
    s = re.sub(r"(kcal|kj|cal|g|grams|mg)\b", "", s, flags=re.IGNORECASE).strip()
    # Handle "1,950.5" vs European "1950,5"
    if "," in s and "." in s:
        s = s.replace(",", "")
    elif "," in s:
        parts = s.split(",")
        if len(parts) == 2 and len(parts[1]) == 3 and parts[1].isdigit():
            s = "".join(parts)  # thousands separator
        else:
            s = s.replace(",", ".")
    s = re.sub(r"[^0-9.\-]", "", s)
    if not s:
        return None
    try:
        val = float(s)
        return val if math.isfinite(val) and val >= 0 else None
    except ValueError:
        return None


def _match_column(headers: List[str], patterns: List[str]) -> Optional[int]:
    for pat in patterns:
        regex = re.compile(pat, re.IGNORECASE)
        for idx, h in enumerate(headers):
            if regex.search(h):
                return idx
    return None


def detect_tracker_from_headers(headers: List[str]) -> Optional[str]:
    joined = " | ".join(headers)
    if (
        "energy (kcal)" in joined
        or "energy (kj)" in joined
        or ("completed" in joined and "protein (g)" in joined)
    ):
        return "cronometer"
    if "carbohydrates (g)" in joined and (
        "meal" in joined or "saturated fat" in joined or "sodium (mg)" in joined
    ):
        return "myfitnesspal"
    if "trend weight" in joined or "expenditure" in joined or "calories (kcal)" in joined:
        return "macrofactor"
    if "food" in joined and "type" in joined and "calories" in joined:
        return "loseit"
    if "yazio" in joined or ("kohlenhydrate" in joined and "eiwei" in joined):
        return "yazio"
    return None


def parse_nutrition_csv(raw_bytes: bytes, declared_source: Optional[str] = None) -> Dict[str, Any]:
    """
    Deterministically parse a nutrition tracker CSV export (up to 5 MB).
    Groups meal rows by Date, sums daily totals, and averages the most recent 7 logged days.
    """
    if not raw_bytes:
        raise ValueError("CSV file is empty.")
    if b"\x00" in raw_bytes[:2048]:
        raise ValueError("This file appears to be binary rather than a plain-text CSV export.")

    text = None
    for enc in ("utf-8-sig", "utf-8", "latin-1"):
        try:
            text = raw_bytes.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    if text is None:
        raise ValueError("Could not decode CSV text encoding.")

    # Auto-detect delimiter (comma, semicolon, or tab)
    sample = "\n".join(text.splitlines()[:8])
    delimiter = ","
    if sample.count(";") > sample.count(","):
        delimiter = ";"
    elif sample.count("\t") > sample.count(","):
        delimiter = "\t"

    reader = csv.reader(io.StringIO(text), delimiter=delimiter)
    rows = [r for r in reader if any(cell.strip() for cell in r)]
    if len(rows) < 2:
        raise ValueError("CSV must contain a header row and at least one logged day.")

    # Locate the actual header row (some trackers prepend 1-2 metadata lines)
    header_idx = 0
    for i, row in enumerate(rows[:6]):
        cleaned = [_clean_header(c) for c in row]
        if any(k in " ".join(cleaned) for k in ("calorie", "energy", "kcal", "protein")):
            header_idx = i
            break

    headers = [_clean_header(c) for c in rows[header_idx]]
    data_rows = rows[header_idx + 1 :]

    col_date = _match_column(headers, [r"^date$", r"\bdate\b", r"^day$", r"timestamp"])
    col_cal = _match_column(headers, [r"^calories", r"energy\s*\(kcal\)", r"energy\s*\(kj\)", r"\bkcal\b", r"\bcalories\b", r"^energy$"])
    col_prot = _match_column(headers, [r"^protein", r"\bprotein\b"])
    col_carb = _match_column(headers, [r"^carbohydrat", r"^net\s*carbs", r"^carbs?", r"\bcarbs?\b", r"\bcarbohydrat"])
    col_fat = _match_column(headers, [r"^fat\s*\(g\)", r"^total\s*fat", r"^fat$", r"\bfat\b(?!.*(sat|trans|mono|poly))"])
    col_fiber = _match_column(headers, [r"^fiber", r"^fibre", r"\bfib(er|re)\b"])

    if col_cal is None and col_prot is None:
        raise ValueError(
            "Could not find Calories or Protein columns in this CSV. "
            "Export your diary summary CSV from MyFitnessPal, MacroFactor, Cronometer, or Lose It!."
        )

    is_kj = col_cal is not None and "(kj)" in headers[col_cal]

    # Sum per day (critical for MyFitnessPal / Lose It! which export 1 row per meal/food item!)
    day_totals: Dict[str, Dict[str, float]] = defaultdict(
        lambda: {"cal": 0.0, "prot": 0.0, "carb": 0.0, "fat": 0.0, "fiber": 0.0, "has_cal": 0.0, "has_prot": 0.0, "has_carb": 0.0, "has_fat": 0.0, "has_fiber": 0.0}
    )
    day_order: List[str] = []

    for r_idx, row in enumerate(data_rows[:4000]):
        if len(row) < 2:
            continue
        day_key = row[col_date].strip()[:16] if (col_date is not None and col_date < len(row) and row[col_date].strip()) else f"row-{r_idx + 1}"
        # Skip summary "Total" / "Average" footer rows
        if day_key.lower() in ("total", "totals", "average", "averages", "summary"):
            continue

        cal_v = _parse_float(row[col_cal]) if (col_cal is not None and col_cal < len(row)) else None
        if cal_v is not None and is_kj:
            cal_v = cal_v / 4.184
        prot_v = _parse_float(row[col_prot]) if (col_prot is not None and col_prot < len(row)) else None
        carb_v = _parse_float(row[col_carb]) if (col_carb is not None and col_carb < len(row)) else None
        fat_v = _parse_float(row[col_fat]) if (col_fat is not None and col_fat < len(row)) else None
        fib_v = _parse_float(row[col_fiber]) if (col_fiber is not None and col_fiber < len(row)) else None

        if cal_v is None and prot_v is None and carb_v is None and fat_v is None:
            continue

        if day_key not in day_totals:
            day_order.append(day_key)

        bucket = day_totals[day_key]
        if cal_v is not None:
            bucket["cal"] += cal_v
            bucket["has_cal"] = 1.0
        if prot_v is not None:
            bucket["prot"] += prot_v
            bucket["has_prot"] = 1.0
        if carb_v is not None:
            bucket["carb"] += carb_v
            bucket["has_carb"] = 1.0
        if fat_v is not None:
            bucket["fat"] += fat_v
            bucket["has_fat"] = 1.0
        if fib_v is not None:
            bucket["fiber"] += fib_v
            bucket["has_fiber"] = 1.0

    # Keep only valid days (filter out empty 0-kcal placeholder days)
    valid_days = [
        (d, day_totals[d])
        for d in day_order
        if day_totals[d]["cal"] >= 200 or day_totals[d]["prot"] >= 10
    ]
    if not valid_days:
        raise ValueError("No valid logged nutrition days found in this CSV.")

    # Sort chronologically if ISO dates, then take the latest 7 logged days
    iso_re = re.compile(r"^\d{4}-\d{2}-\d{2}")
    if all(iso_re.match(d) for d, _ in valid_days):
        valid_days.sort(key=lambda pair: pair[0])
    recent_days = valid_days[-7:]

    def avg_field(key: str, flag: str, low: int, high: int) -> Optional[int]:
        vals = [b[key] for _, b in recent_days if b[flag] > 0]
        if not vals:
            return None
        mean_val = int(round(sum(vals) / len(vals)))
        return max(low, min(high, mean_val))

    detected = detect_tracker_from_headers(headers)
    explicit = (
        declared_source
        if (declared_source in ALLOWED_NUTRITION_SOURCES and declared_source != "other")
        else None
    )
    source = detected or explicit or "other"

    return {
        "source": source,
        "import_type": "csv",
        "days_logged": len(recent_days),
        "avg_calories": avg_field("cal", "has_cal", 300, 10000),
        "avg_protein_g": avg_field("prot", "has_prot", 5, 600),
        "avg_carbs_g": avg_field("carb", "has_carb", 0, 1500),
        "avg_fat_g": avg_field("fat", "has_fat", 0, 400),
        "avg_fiber_g": avg_field("fiber", "has_fiber", 0, 200),
        "ocr_used": False,
    }


SCREENSHOT_PROMPT = """You read a weekly nutrition summary screenshot from a food tracking app (MyFitnessPal, MacroFactor, Cronometer, Lose It!, Yazio, or Apple Health).
Return ONLY valid JSON with daily averages (no markdown fences):
{
  "detected_source": "myfitnesspal",
  "avg_calories": 1950,
  "avg_protein_g": 145,
  "avg_carbs_g": 200,
  "avg_fat_g": 60,
  "avg_fiber_g": 30,
  "days_logged": 7
}
Rules:
- detected_source must be one of: myfitnesspal, macrofactor, cronometer, loseit, yazio, other.
- Use null for any numeric value not clearly visible in the screenshot.
- Return integers only for numbers. Never invent numbers.
"""


async def extract_nutrition_from_screenshot(
    file_path: Path,
    declared_source: str = "other",
) -> Dict[str, Any]:
    """Optional Gemini Vision extraction for nutrition app screenshots."""
    if not settings.has_real_gemini_key:
        return {
            "source": declared_source if declared_source in ALLOWED_NUTRITION_SOURCES else "other",
            "import_type": "screenshot",
            "days_logged": None,
            "avg_calories": None,
            "avg_protein_g": None,
            "avg_carbs_g": None,
            "avg_fat_g": None,
            "avg_fiber_g": None,
            "ocr_used": False,
            "ocr_available": False,
        }

    import google.generativeai as genai
    from PIL import Image

    genai.configure(api_key=settings.gemini_api_key)
    model = genai.GenerativeModel(
        model_name=settings.gemini_model,
        generation_config={"temperature": 0.1, "max_output_tokens": 512},
    )
    response = model.generate_content([SCREENSHOT_PROMPT, Image.open(str(file_path))])
    raw = (response.text or "").strip()
    raw = re.sub(r"^```(?:json)?\s*", "", raw, flags=re.IGNORECASE)
    raw = re.sub(r"\s*```$", "", raw)
    start, end = raw.find("{"), raw.rfind("}")
    parsed = json.loads(raw[start : end + 1]) if (start != -1 and end != -1) else {}

    def clamp_int(v: Any, lo: int, hi: int) -> Optional[int]:
        if v is None:
            return None
        try:
            n = int(round(float(v)))
            return n if lo <= n <= hi else None
        except (TypeError, ValueError):
            return None

    ai_source = str(parsed.get("detected_source") or "").strip().lower()
    explicit = (
        declared_source
        if (declared_source in ALLOWED_NUTRITION_SOURCES and declared_source != "other")
        else None
    )
    resolved_source = (
        ai_source
        if (ai_source in ALLOWED_NUTRITION_SOURCES and ai_source != "other")
        else (explicit or "other")
    )

    return {
        "source": resolved_source,
        "import_type": "screenshot",
        "days_logged": clamp_int(parsed.get("days_logged"), 1, 31),
        "avg_calories": clamp_int(parsed.get("avg_calories"), 300, 10000),
        "avg_protein_g": clamp_int(parsed.get("avg_protein_g"), 5, 600),
        "avg_carbs_g": clamp_int(parsed.get("avg_carbs_g"), 0, 1500),
        "avg_fat_g": clamp_int(parsed.get("avg_fat_g"), 0, 400),
        "avg_fiber_g": clamp_int(parsed.get("avg_fiber_g"), 0, 200),
        "ocr_used": True,
        "ocr_available": True,
    }
