"""
Refel v2 SQLAlchemy ORM Models
Clean domain model for Coach Studio: Practitioners, Clients, Weekly Check-Ins,
Anti-Loom Review Cards, and optional Quarterly Biomarkers.
"""

from datetime import date, datetime
from uuid import uuid4

from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    SmallInteger,
    String,
    Text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from database import Base


class Practitioner(Base):
    """Coach / Nutritionist / Practice Owner account."""

    __tablename__ = "practitioners"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid4)
    email = Column(String(255), nullable=False, unique=True, index=True)
    password_hash = Column(String(255), nullable=False)
    full_name = Column(String(255), nullable=False)
    practice_name = Column(String(255), nullable=False, default="")
    role = Column(String(100), nullable=False, default="Performance Coach")
    brand_color = Column(String(20), nullable=False, default="#2D6A4F")
    zero_retention_default = Column(Boolean, nullable=False, default=True)
    default_unit = Column(String(8), nullable=False, default="kg")
    checkin_day = Column(String(16), nullable=False, default="Sunday")
    tagline = Column(String(255), nullable=False, default="")
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    clients = relationship("Client", back_populates="practitioner", cascade="all, delete-orphan")


class Client(Base):
    """A coach's active client folder with a unique magic check-in link token."""

    __tablename__ = "clients"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid4)
    practitioner_id = Column(
        UUID(as_uuid=True),
        ForeignKey("practitioners.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    name = Column(String(255), nullable=False)
    email = Column(String(255), nullable=True)
    goal = Column(String(40), nullable=False, default="performance")
    target_weight_kg = Column(Numeric(6, 2), nullable=True)
    checkin_token = Column(String(64), nullable=False, unique=True, index=True)
    checkin_frequency_days = Column(Integer, nullable=False, default=7)
    coach_notes = Column(Text, nullable=False, default="")
    is_archived = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    practitioner = relationship("Practitioner", back_populates="clients")
    checkins = relationship("CheckIn", back_populates="client", cascade="all, delete-orphan")
    reviews = relationship("Review", back_populates="client", cascade="all, delete-orphan")
    biomarkers = relationship("ClientBiomarker", back_populates="client", cascade="all, delete-orphan")


class CheckIn(Base):
    """Weekly check-in submitted by client via zero-login link."""

    __tablename__ = "checkins"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid4)
    client_id = Column(
        UUID(as_uuid=True),
        ForeignKey("clients.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    week_number = Column(Integer, nullable=False, default=1)
    submitted_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    weight_kg = Column(Numeric(6, 2), nullable=True)
    waist_cm = Column(Numeric(6, 2), nullable=True)
    sleep_hours = Column(Numeric(4, 2), nullable=True)
    energy_score = Column(SmallInteger, nullable=True)
    stress_score = Column(SmallInteger, nullable=True)
    digestion_score = Column(SmallInteger, nullable=True)
    training_adherence = Column(SmallInteger, nullable=True)
    nutrition_adherence = Column(SmallInteger, nullable=True)
    steps_avg = Column(Integer, nullable=True)
    wins_note = Column(Text, nullable=False, default="")
    struggles_note = Column(Text, nullable=False, default="")
    client_note = Column(Text, nullable=False, default="")
    photo_front_path = Column(String(512), nullable=True)
    photo_side_path = Column(String(512), nullable=True)
    photo_back_path = Column(String(512), nullable=True)
    nutrition_source = Column(String(40), nullable=True)
    nutrition_import_type = Column(String(20), nullable=True)
    nutrition_avg_calories = Column(Integer, nullable=True)
    nutrition_avg_protein_g = Column(Integer, nullable=True)
    nutrition_avg_carbs_g = Column(Integer, nullable=True)
    nutrition_avg_fat_g = Column(Integer, nullable=True)
    nutrition_avg_fiber_g = Column(Integer, nullable=True)
    nutrition_days_logged = Column(SmallInteger, nullable=True)
    nutrition_screenshot_path = Column(String(512), nullable=True)
    status = Column(String(20), nullable=False, default="pending")
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    client = relationship("Client", back_populates="checkins")
    review = relationship("Review", back_populates="checkin", uselist=False, cascade="all, delete-orphan")


class Review(Base):
    """Coach's published Anti-Loom Weekly Review Card."""

    __tablename__ = "reviews"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid4)
    checkin_id = Column(
        UUID(as_uuid=True),
        ForeignKey("checkins.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    client_id = Column(
        UUID(as_uuid=True),
        ForeignKey("clients.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    practitioner_id = Column(
        UUID(as_uuid=True),
        ForeignKey("practitioners.id", ondelete="CASCADE"),
        nullable=False,
    )
    review_token = Column(String(64), nullable=False, unique=True, index=True)
    headline = Column(String(255), nullable=False, default="")
    coach_note = Column(Text, nullable=False, default="")
    action_tags = Column(JSONB, nullable=False, default=list)
    next_week_focus = Column(Text, nullable=False, default="")
    calories_target = Column(Integer, nullable=True)
    protein_target_g = Column(Integer, nullable=True)
    voice_note_path = Column(String(512), nullable=True)
    voice_duration_sec = Column(Integer, nullable=True)
    published_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    client_viewed_at = Column(DateTime(timezone=True), nullable=True)

    checkin = relationship("CheckIn", back_populates="review")
    client = relationship("Client", back_populates="reviews")


class ClientBiomarker(Base):
    """Optional quiet Quarterly Labs biomarker record."""

    __tablename__ = "client_biomarkers"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid4)
    client_id = Column(
        UUID(as_uuid=True),
        ForeignKey("clients.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    marker_name = Column(String(150), nullable=False)
    category = Column(String(60), nullable=False, default="General")
    value = Column(Numeric(12, 4), nullable=False)
    unit = Column(String(40), nullable=False, default="")
    reference_range = Column(String(80), nullable=False, default="")
    optimal_range = Column(String(80), nullable=False, default="")
    status = Column(String(24), nullable=False, default="optimal")
    measured_date = Column(Date, nullable=False, default=date.today)
    source_filename = Column(String(255), nullable=False, default="manual")
    zero_retention = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    client = relationship("Client", back_populates="biomarkers")
