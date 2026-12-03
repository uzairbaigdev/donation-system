BEGIN;

ALTER TABLE team_members ADD COLUMN IF NOT EXISTS inquiry_permissions JSONB;

INSERT INTO roles (role_id, role_key, display_name)
VALUES (5, 'inquiry_officer', 'Inquiry Officer')
ON CONFLICT (role_key) DO UPDATE SET display_name = EXCLUDED.display_name;

CREATE SEQUENCE IF NOT EXISTS managed_area_id_seq;
CREATE TABLE IF NOT EXISTS managed_areas (
  area_id VARCHAR(20) PRIMARY KEY DEFAULT ('AREA-' || TO_CHAR(nextval('managed_area_id_seq'), 'FM000')),
  city_id VARCHAR(16) NOT NULL REFERENCES cities(city_id),
  branch_id VARCHAR(16),
  area_name VARCHAR(120) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_by_team_id VARCHAR(40) NOT NULL REFERENCES team_members(team_id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (city_id, area_name),
  UNIQUE (area_id, city_id),
  FOREIGN KEY (branch_id, city_id) REFERENCES branches(branch_id, city_id)
);

CREATE TABLE IF NOT EXISTS inquiry_area_assignments (
  team_id VARCHAR(40) NOT NULL REFERENCES team_members(team_id),
  area_id VARCHAR(20) NOT NULL REFERENCES managed_areas(area_id),
  city_id VARCHAR(16) NOT NULL REFERENCES cities(city_id),
  assigned_by_team_id VARCHAR(40) NOT NULL REFERENCES team_members(team_id),
  permissions JSONB NOT NULL DEFAULT '{}'::jsonb,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (team_id, area_id),
  FOREIGN KEY (area_id, city_id) REFERENCES managed_areas(area_id, city_id)
);

<<<<<<< HEAD
=======
ALTER TABLE riders ADD COLUMN IF NOT EXISTS officer_type VARCHAR(24) NOT NULL DEFAULT 'collection_officer';
DO $$ BEGIN
  ALTER TABLE riders ADD CONSTRAINT riders_officer_type_check
    CHECK (officer_type IN ('collection_officer', 'installation_officer'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
CREATE TABLE IF NOT EXISTS rider_area_assignments (
  rider_id VARCHAR(16) NOT NULL REFERENCES riders(rider_id) ON DELETE CASCADE,
  area_id VARCHAR(20) NOT NULL REFERENCES managed_areas(area_id),
  city_id VARCHAR(16) NOT NULL REFERENCES cities(city_id),
  assigned_by_team_id VARCHAR(40) NOT NULL REFERENCES team_members(team_id),
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (rider_id, area_id),
  FOREIGN KEY (area_id, city_id) REFERENCES managed_areas(area_id, city_id)
);

CREATE INDEX IF NOT EXISTS managed_areas_city_idx ON managed_areas(city_id, status);
CREATE INDEX IF NOT EXISTS inquiry_area_assignments_city_idx ON inquiry_area_assignments(city_id, team_id);
CREATE INDEX IF NOT EXISTS rider_area_assignments_area_idx ON rider_area_assignments(city_id, area_id, rider_id);

CREATE TABLE IF NOT EXISTS rider_routes (
  route_id VARCHAR(20) PRIMARY KEY DEFAULT ('RTE-' || TO_CHAR(nextval('rider_task_id_seq'), 'FM000')),
  city_id VARCHAR(16) NOT NULL REFERENCES cities(city_id),
  area_id VARCHAR(20) REFERENCES managed_areas(area_id),
  rider_id VARCHAR(16) NOT NULL REFERENCES riders(rider_id),
  route_date DATE NOT NULL,
  route_notes TEXT,
  box_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  planned_by_team_id VARCHAR(40) NOT NULL REFERENCES team_members(team_id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS box_attention_flags (
  flag_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  box_id VARCHAR(16) NOT NULL REFERENCES donation_boxes(box_id),
  city_id VARCHAR(16) NOT NULL REFERENCES cities(city_id),
  severity VARCHAR(16) NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  alert_type VARCHAR(80) NOT NULL,
  alert_message TEXT NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'acknowledged', 'resolved')),
  flagged_by_team_id VARCHAR(40) REFERENCES team_members(team_id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolved_at TIMESTAMPTZ,
  resolved_by_team_id VARCHAR(40) REFERENCES team_members(team_id)
);
CREATE INDEX IF NOT EXISTS box_attention_flags_city_status_idx ON box_attention_flags(city_id, status);
COMMIT;
