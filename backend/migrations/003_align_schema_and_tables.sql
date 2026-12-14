-- Migration: Align test_results column widths, age constraint, and add cache/preferences tables
-- Keeps SQL migrations fully synchronized with SQLAlchemy ORM models.py

-- Expand test_results value & reference_range columns to match models.py (VARCHAR(500))
ALTER TABLE test_results
    ALTER COLUMN value TYPE VARCHAR(500),
    ALTER COLUMN reference_range TYPE VARCHAR(500);

-- Align users.age check constraint with models.py (age > 0 AND age < 150)
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_age_check;
ALTER TABLE users ADD CONSTRAINT users_age_check CHECK (age > 0 AND age < 150);

-- Ensure health_insight_cache table exists
CREATE TABLE IF NOT EXISTS health_insight_cache (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    insights_json JSONB NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Ensure user_preferences table exists
CREATE TABLE IF NOT EXISTS user_preferences (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    health_goals JSONB DEFAULT '[]',
    dietary_restrictions JSONB DEFAULT '[]',
    exercise_frequency VARCHAR(50),
    activity_level VARCHAR(50),
    health_concerns JSONB DEFAULT '[]',
    allergies JSONB DEFAULT '[]',
    sleep_hours INTEGER,
    stress_level VARCHAR(20),
    smoking_status VARCHAR(20),
    alcohol_consumption VARCHAR(50),
    questionnaire_completed BOOLEAN DEFAULT false,
    questionnaire_completed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Auto-update triggers for new tables (idempotent)
DROP TRIGGER IF EXISTS update_health_insight_cache_updated_at ON health_insight_cache;
CREATE TRIGGER update_health_insight_cache_updated_at
    BEFORE UPDATE ON health_insight_cache
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_user_preferences_updated_at ON user_preferences;
CREATE TRIGGER update_user_preferences_updated_at
    BEFORE UPDATE ON user_preferences
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();
