CREATE TABLE IF NOT EXISTS location_reference_cities (
  city_slug VARCHAR(80) PRIMARY KEY,
  city_id VARCHAR(16) NOT NULL UNIQUE REFERENCES cities(city_id),
  city_name VARCHAR(120) NOT NULL,
  province_name VARCHAR(100) NOT NULL,
  division_name VARCHAR(120),
  district_name VARCHAR(120),
  coordinates JSONB NOT NULL,
  bounds JSONB NOT NULL,
  postal_code_range JSONB,
  source_name VARCHAR(80) NOT NULL,
  source_version VARCHAR(40) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS location_reference_areas (
  area_slug VARCHAR(180) PRIMARY KEY,
  city_slug VARCHAR(80) NOT NULL REFERENCES location_reference_cities(city_slug) ON DELETE CASCADE,
  city_id VARCHAR(16) NOT NULL REFERENCES cities(city_id),
  area_name VARCHAR(160) NOT NULL,
  urdu_name VARCHAR(160),
  aliases JSONB NOT NULL DEFAULT '[]'::jsonb,
  postal_code VARCHAR(16),
  coordinates JSONB NOT NULL,
  area_type VARCHAR(48) NOT NULL,
  source_records JSONB NOT NULL DEFAULT '[]'::jsonb,
  source_name VARCHAR(80) NOT NULL,
  source_version VARCHAR(40) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE managed_areas
  ADD COLUMN IF NOT EXISTS reference_area_slug VARCHAR(180);

DO $$ BEGIN
  ALTER TABLE managed_areas
    ADD CONSTRAINT managed_areas_reference_area_fkey
    FOREIGN KEY (reference_area_slug) REFERENCES location_reference_areas(area_slug);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS managed_areas_reference_unique
  ON managed_areas(city_id, reference_area_slug)
  WHERE reference_area_slug IS NOT NULL;

CREATE INDEX IF NOT EXISTS location_reference_areas_city_name_idx
  ON location_reference_areas(city_id, area_name);
CREATE INDEX IF NOT EXISTS location_reference_areas_slug_name_idx
  ON location_reference_areas(city_slug, area_name, area_slug);

