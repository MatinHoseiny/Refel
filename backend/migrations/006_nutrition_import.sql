-- Refel v2.1 Nutrition Import (MyFitnessPal, MacroFactor, Cronometer, Lose It!, Yazio)
-- Idempotent migration supporting multi-app CSV averages & private nutrition screenshots

ALTER TABLE checkins
    ADD COLUMN IF NOT EXISTS nutrition_source VARCHAR(40),
    ADD COLUMN IF NOT EXISTS nutrition_import_type VARCHAR(20),
    ADD COLUMN IF NOT EXISTS nutrition_avg_calories INTEGER,
    ADD COLUMN IF NOT EXISTS nutrition_avg_protein_g INTEGER,
    ADD COLUMN IF NOT EXISTS nutrition_avg_carbs_g INTEGER,
    ADD COLUMN IF NOT EXISTS nutrition_avg_fat_g INTEGER,
    ADD COLUMN IF NOT EXISTS nutrition_avg_fiber_g INTEGER,
    ADD COLUMN IF NOT EXISTS nutrition_days_logged SMALLINT,
    ADD COLUMN IF NOT EXISTS nutrition_screenshot_path VARCHAR(512);
