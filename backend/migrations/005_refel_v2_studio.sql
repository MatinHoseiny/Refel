-- Refel v2 Studio Schema Migration (Idempotent)
-- Clean Weekly Check-In Studio, Anti-Loom Review Cards, Churn Engine, & Optional Quarterly Labs

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Extend practitioners with studio branding & coaching defaults
ALTER TABLE practitioners
    ADD COLUMN IF NOT EXISTS default_unit VARCHAR(8) NOT NULL DEFAULT 'kg',
    ADD COLUMN IF NOT EXISTS checkin_day VARCHAR(16) NOT NULL DEFAULT 'Sunday',
    ADD COLUMN IF NOT EXISTS tagline VARCHAR(255) NOT NULL DEFAULT '';

-- 2. Purpose-built clients table (strict tenant ownership + magic check-in token)
CREATE TABLE IF NOT EXISTS clients (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    practitioner_id UUID NOT NULL REFERENCES practitioners(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255),
    goal VARCHAR(40) NOT NULL DEFAULT 'performance',
    target_weight_kg NUMERIC(6, 2),
    checkin_token VARCHAR(64) NOT NULL UNIQUE,
    checkin_frequency_days INTEGER NOT NULL DEFAULT 7,
    coach_notes TEXT NOT NULL DEFAULT '',
    is_archived BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_clients_practitioner ON clients(practitioner_id, is_archived);
CREATE INDEX IF NOT EXISTS idx_clients_checkin_token ON clients(checkin_token);

-- 3. Weekly check-ins submitted via magic zero-login link (or logged by coach)
CREATE TABLE IF NOT EXISTS checkins (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    week_number INTEGER NOT NULL DEFAULT 1,
    submitted_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    weight_kg NUMERIC(6, 2),
    waist_cm NUMERIC(6, 2),
    sleep_hours NUMERIC(4, 2),
    energy_score SMALLINT,
    stress_score SMALLINT,
    digestion_score SMALLINT,
    training_adherence SMALLINT,
    nutrition_adherence SMALLINT,
    steps_avg INTEGER,
    wins_note TEXT NOT NULL DEFAULT '',
    struggles_note TEXT NOT NULL DEFAULT '',
    client_note TEXT NOT NULL DEFAULT '',
    photo_front_path VARCHAR(512),
    photo_side_path VARCHAR(512),
    photo_back_path VARCHAR(512),
    status VARCHAR(20) NOT NULL DEFAULT 'pending',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_checkins_client_date ON checkins(client_id, submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_checkins_status ON checkins(status);

-- 4. Published Anti-Loom Weekly Review Cards (1-click branded link + optional voice note)
CREATE TABLE IF NOT EXISTS reviews (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    checkin_id UUID NOT NULL UNIQUE REFERENCES checkins(id) ON DELETE CASCADE,
    client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    practitioner_id UUID NOT NULL REFERENCES practitioners(id) ON DELETE CASCADE,
    review_token VARCHAR(64) NOT NULL UNIQUE,
    headline VARCHAR(255) NOT NULL DEFAULT '',
    coach_note TEXT NOT NULL DEFAULT '',
    action_tags JSONB NOT NULL DEFAULT '[]'::jsonb,
    next_week_focus TEXT NOT NULL DEFAULT '',
    calories_target INTEGER,
    protein_target_g INTEGER,
    voice_note_path VARCHAR(512),
    voice_duration_sec INTEGER,
    published_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    client_viewed_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX IF NOT EXISTS idx_reviews_token ON reviews(review_token);
CREATE INDEX IF NOT EXISTS idx_reviews_client_date ON reviews(client_id, published_at DESC);

-- 5. Optional quiet Quarterly Labs table (zero-retention PDF or manual markers)
CREATE TABLE IF NOT EXISTS client_biomarkers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    marker_name VARCHAR(150) NOT NULL,
    category VARCHAR(60) NOT NULL DEFAULT 'General',
    value NUMERIC(12, 4) NOT NULL,
    unit VARCHAR(40) NOT NULL DEFAULT '',
    reference_range VARCHAR(80) NOT NULL DEFAULT '',
    optimal_range VARCHAR(80) NOT NULL DEFAULT '',
    status VARCHAR(24) NOT NULL DEFAULT 'optimal',
    measured_date DATE NOT NULL DEFAULT CURRENT_DATE,
    source_filename VARCHAR(255) NOT NULL DEFAULT 'manual',
    zero_retention BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_client_biomarkers_client_date ON client_biomarkers(client_id, measured_date DESC);

-- Trigger for clients.updated_at
DROP TRIGGER IF EXISTS update_clients_updated_at ON clients;
CREATE TRIGGER update_clients_updated_at
    BEFORE UPDATE ON clients
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
