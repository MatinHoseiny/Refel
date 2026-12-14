-- Migration 004: Refel Practitioners (Coaches), Multi-Client Folders, and Zero-Retention Privacy Mode
-- Idempotent and backwards-compatible with existing HealthLoom/Refel tables

CREATE TABLE IF NOT EXISTS practitioners (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(120) NOT NULL,
    practice_name VARCHAR(150),
    role VARCHAR(60) DEFAULT 'nutritionist',
    brand_color VARCHAR(16) DEFAULT '#2D6A4F',
    zero_retention_default BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Link client folders (users) to their owning practitioner
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS practitioner_id UUID REFERENCES practitioners(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS client_notes TEXT,
    ADD COLUMN IF NOT EXISTS is_archived BOOLEAN DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_users_practitioner_id ON users(practitioner_id);

-- Track Zero-Retention auto-deleted raw files on test_results
ALTER TABLE test_results
    ADD COLUMN IF NOT EXISTS zero_retention BOOLEAN DEFAULT FALSE;

-- Auto-update trigger for practitioners
DROP TRIGGER IF EXISTS update_practitioners_updated_at ON practitioners;
CREATE TRIGGER update_practitioners_updated_at
    BEFORE UPDATE ON practitioners
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();
