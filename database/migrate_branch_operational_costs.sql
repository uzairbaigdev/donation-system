BEGIN;

CREATE SEQUENCE IF NOT EXISTS branch_operational_cost_id_seq;

CREATE TABLE IF NOT EXISTS branch_operational_costs (
  cost_record_id VARCHAR(24) PRIMARY KEY DEFAULT ('BCST-' || TO_CHAR(nextval('branch_operational_cost_id_seq'), 'FM000000')),
  city_id VARCHAR(16) NOT NULL REFERENCES cities(city_id),
  branch_id VARCHAR(16) NOT NULL,
  month CHAR(7) NOT NULL CHECK (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  cost_category VARCHAR(80) NOT NULL,
  cost_amount_pkr NUMERIC(14, 2) NOT NULL CHECK (cost_amount_pkr > 0),
  notes TEXT,
  recorded_by_team_id VARCHAR(40) NOT NULL REFERENCES team_members(team_id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (branch_id, city_id) REFERENCES branches(branch_id, city_id)
);

CREATE INDEX IF NOT EXISTS branch_operational_costs_branch_month_idx
  ON branch_operational_costs (branch_id, month);
CREATE INDEX IF NOT EXISTS branch_operational_costs_city_month_idx
  ON branch_operational_costs (city_id, month);

COMMIT;
