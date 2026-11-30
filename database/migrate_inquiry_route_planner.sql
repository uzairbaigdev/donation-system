BEGIN;

CREATE TABLE IF NOT EXISTS rider_routes (
  route_id VARCHAR(20) PRIMARY KEY DEFAULT ('RTE-' || TO_CHAR(nextval('rider_task_id_seq'), 'FM000')),
  city_id VARCHAR(16) NOT NULL REFERENCES cities(city_id),
  area_id VARCHAR(20) REFERENCES managed_areas(area_id),
  branch_id VARCHAR(16),
  rider_id VARCHAR(16) NOT NULL REFERENCES riders(rider_id),
  route_date DATE NOT NULL,
  route_notes TEXT,
  box_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  planned_by_team_id VARCHAR(40) NOT NULL REFERENCES team_members(team_id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE rider_routes ADD COLUMN IF NOT EXISTS branch_id VARCHAR(16);
DO $$ BEGIN
  ALTER TABLE rider_routes ADD CONSTRAINT rider_routes_branch_city_fkey
    FOREIGN KEY (branch_id, city_id) REFERENCES branches(branch_id, city_id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE rider_tasks ADD COLUMN IF NOT EXISTS route_id VARCHAR(20);
ALTER TABLE rider_tasks ADD COLUMN IF NOT EXISTS route_stop_order SMALLINT;

DO $$ BEGIN
  ALTER TABLE rider_tasks ADD CONSTRAINT rider_tasks_route_id_fkey
    FOREIGN KEY (route_id) REFERENCES rider_routes(route_id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE rider_tasks ADD CONSTRAINT rider_tasks_route_stop_order_check
    CHECK (route_stop_order IS NULL OR route_stop_order > 0);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS rider_tasks_route_stop_order_unique
  ON rider_tasks(route_id, route_stop_order) WHERE route_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS rider_routes_planned_by_date_idx
  ON rider_routes(planned_by_team_id, route_date DESC);

COMMIT;
