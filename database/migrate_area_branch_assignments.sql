BEGIN;

CREATE TABLE IF NOT EXISTS area_branch_assignments (
  area_id VARCHAR(20) NOT NULL,
  city_id VARCHAR(16) NOT NULL,
  branch_id VARCHAR(16) NOT NULL,
  assigned_by_team_id VARCHAR(40) REFERENCES team_members(team_id),
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (area_id, branch_id),
  FOREIGN KEY (area_id, city_id) REFERENCES managed_areas(area_id, city_id),
  FOREIGN KEY (branch_id, city_id) REFERENCES branches(branch_id, city_id)
);

INSERT INTO area_branch_assignments (area_id, city_id, branch_id, assigned_by_team_id)
SELECT area.area_id, area.city_id, area.branch_id, area.created_by_team_id
FROM managed_areas area
WHERE area.branch_id IS NOT NULL
ON CONFLICT (area_id, branch_id) DO NOTHING;

CREATE INDEX IF NOT EXISTS area_branch_assignments_branch_idx
  ON area_branch_assignments(city_id, branch_id, area_id);

COMMIT;
