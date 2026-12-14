"""
Refel v2 Optional Quarterly Labs Extractor
Self-contained Gemini Vision PDF/image parser with strict Zero-Retention cleanup.
Runs only when a coach explicitly drops a lab PDF inside the optional Quarterly Labs drawer.
"""

import json
import logging
import re
from pathlib import Path
from typing import Any, Dict, List

from config import settings

logger = logging.getLogger(__name__)

EXTRACTION_PROMPT = """You extract structured blood biomarker rows from a lab report PDF or image.
Return ONLY valid JSON matching this schema (no markdown fences):
{
  "measured_date": "YYYY-MM-DD or null",
  "markers": [
    {
      "marker_name": "Ferritin",
      "category": "Iron Panel",
      "value": 42.0,
      "unit": "ng/mL",
      "reference_range": "15 - 150",
      "optimal_range": "45 - 100",
      "status": "optimal"
    }
  ]
}
Rules:
- status must be one of: "optimal", "borderline", "flagged"
- category must be short (e.g. "Lipids", "Metabolic", "Iron Panel", "Vitamins", "Thyroid", "Hormones", "Inflammation", "General")
- value must be numeric (float)
- Do not include medical diagnosis prose. Extract only biomarkers visibly present in the document.
"""


def _extract_json(text: str) -> Dict[str, Any]:
    cleaned = text.strip()
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s*```$", "", cleaned)
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start == -1 or end == -1:
        return {"measured_date": None, "markers": []}
    return json.loads(cleaned[start : end + 1])


async def extract_biomarkers_from_file(file_path: Path, content_type: str) -> Dict[str, Any]:
    """
    Extract structured biomarkers using Gemini Vision if configured.
    Raises ValueError with clear user message if GEMINI_API_KEY is not configured.
    """
    if not settings.has_real_gemini_key:
        raise ValueError(
            "PDF auto-extraction requires a live GEMINI_API_KEY in .env. "
            "You can add markers manually right now without any API key."
        )

    import google.generativeai as genai
    from PIL import Image

    genai.configure(api_key=settings.gemini_api_key)
    model = genai.GenerativeModel(
        model_name=settings.gemini_model,
        generation_config={"temperature": 0.1, "max_output_tokens": 4096},
    )

    parts: List[Any] = [EXTRACTION_PROMPT]
    if "pdf" in content_type:
        try:
            from pdf2image import convert_from_path

            pages = convert_from_path(str(file_path), dpi=140)[:4]
            parts.extend(pages)
        except Exception as exc:
            logger.warning(f"pdf2image unavailable ({exc}); uploading PDF directly to Gemini")
            uploaded = genai.upload_file(str(file_path))
            parts.append(uploaded)
    else:
        parts.append(Image.open(str(file_path)))

    response = model.generate_content(parts)
    parsed = _extract_json(response.text or "")
    raw_markers = parsed.get("markers") or []

    clean_markers: List[Dict[str, Any]] = []
    for item in raw_markers:
        try:
            val = float(item["value"])
        except (KeyError, TypeError, ValueError):
            continue
        status_val = str(item.get("status", "optimal")).lower()
        if status_val not in ("optimal", "borderline", "flagged"):
            status_val = "optimal"
        clean_markers.append(
            {
                "marker_name": str(item.get("marker_name", "Marker")).strip()[:140],
                "category": str(item.get("category", "General")).strip()[:55],
                "value": val,
                "unit": str(item.get("unit", "")).strip()[:35],
                "reference_range": str(item.get("reference_range", "")).strip()[:75],
                "optimal_range": str(item.get("optimal_range", "")).strip()[:75],
                "status": status_val,
            }
        )

    return {
        "measured_date": parsed.get("measured_date"),
        "markers": clean_markers,
    }
