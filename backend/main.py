"""
Refel v2 FastAPI Application
Hardened with security headers, rate limiting, strict production secret validation,
and safe structured error handling.
"""

from contextlib import asynccontextmanager
import logging
import time

from fastapi import FastAPI, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from api.routes import auth, public, studio
from auth import DEFAULT_WEAK_SECRET
from config import settings
from database import check_db_health, close_db
from services.rate_limit import enforce_rate_limit

logging.basicConfig(
    level=getattr(logging, settings.log_level),
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Hard production safeguard: refuse to boot with default weak JWT secret
    if settings.is_production and settings.secret_key.lower() == DEFAULT_WEAK_SECRET:
        raise RuntimeError(
            "FATAL: SECRET_KEY must be set to a cryptographically strong value in production."
        )
    if settings.secret_key.lower() == DEFAULT_WEAK_SECRET:
        logger.warning("Running with default development SECRET_KEY — set SECRET_KEY in .env before sharing publicly.")

    logger.info(f"Refel Studio API v2 starting ({settings.environment})")
    db_ok = await check_db_health()
    if db_ok:
        logger.info("PostgreSQL connected")
    else:
        logger.error("PostgreSQL connection failed on startup")
    yield
    logger.info("Refel Studio API shutting down...")
    await close_db()


app = FastAPI(
    title="Refel Studio API",
    description="Anti-Loom Weekly Check-In & Client Review Studio for Performance & Nutrition Coaches",
    version="2.0.0",
    docs_url="/docs" if not settings.is_production else None,
    redoc_url="/redoc" if not settings.is_production else None,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.middleware("http")
async def security_and_logging_middleware(request: Request, call_next):
    start = time.time()

    # Global per-IP abuse protection (skips health probe)
    if request.url.path != "/health":
        try:
            enforce_rate_limit(request, "global", limit=240, window_seconds=60)
        except HTTPException as exc:
            return JSONResponse(
                status_code=exc.status_code,
                content={"detail": exc.detail},
                headers=exc.headers or {},
            )

    response = await call_next(request)
    elapsed = time.time() - start

    # Never log query parameters (prevents leaking ?mt= media tokens into logs)
    logger.info(f"{request.method} {request.url.path} -> {response.status_code} ({elapsed:.3f}s)")

    # Hardened security response headers
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Permissions-Policy"] = "camera=(self), microphone=(self), geolocation=()"
    response.headers["X-Process-Time"] = f"{elapsed:.3f}"

    if request.url.path.startswith("/api/auth") or (
        request.url.path.startswith("/api/studio") and "/media/" not in request.url.path
    ):
        response.headers.setdefault("Cache-Control", "no-store")

    return response


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.error(f"Unhandled error on {request.url.path}: {exc}", exc_info=True)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "detail": "Something went wrong on the server. Please try again.",
        },
    )


@app.get("/", tags=["System"])
async def root():
    return {
        "name": "Refel Studio API",
        "version": "2.0.0",
        "status": "operational",
    }


@app.get("/health", tags=["System"])
async def health_check():
    db_ok = await check_db_health()
    return {
        "status": "healthy" if db_ok else "degraded",
        "api_version": "2.0.0",
        "database": "healthy" if db_ok else "unhealthy",
        "optional_lab_ocr_configured": settings.has_real_gemini_key,
    }


# Clean Refel v2 Routers (NOTE: raw /uploads is NEVER publicly mounted)
app.include_router(auth.router, prefix="/api/auth", tags=["Auth"])
app.include_router(studio.router, prefix="/api/studio", tags=["Coach Studio"])
app.include_router(public.router, prefix="/api/public", tags=["Client Magic Links"])
