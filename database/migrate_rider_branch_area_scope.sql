BEGIN;

-- Rider assignments are stored on the login's branch and rider's single active area.
-- Keep the legacy zone field unassigned; the rider's actual area and branch are stored in their assignment tables.
ALTER TABLE riders ALTER COLUMN assigned_zone TYPE VARCHAR(120);
ALTER TABLE riders ALTER COLUMN assigned_zone SET DEFAULT 'Unassigned';
ALTER TABLE riders ADD COLUMN IF NOT EXISTS assigned_area TEXT;
ALTER TABLE riders ADD COLUMN IF NOT EXISTS assigned_branch TEXT;

UPDATE riders rider
SET assigned_zone = 'Unassigned'
FROM team_members member
JOIN roles role ON role.role_id = member.role_id AND role.role_key = 'rider'
WHERE rider.team_id = member.team_id
  AND rider.assigned_zone IS DISTINCT FROM 'Unassigned';

-- Mirror the canonical branch and area assignments into the Rider row so they
-- are visible directly in the riders table. Never invent assignments here.
UPDATE riders rider
SET assigned_branch = branch.branch_name
FROM team_members member
JOIN branches branch ON branch.branch_id = member.branch_id AND branch.city_id = member.city_id
JOIN roles role ON role.role_id = member.role_id AND role.role_key = 'rider'
WHERE rider.team_id = member.team_id
  AND rider.assigned_branch IS DISTINCT FROM branch.branch_name;

WITH selected_area AS (
  SELECT DISTINCT ON (assignment.rider_id)
    assignment.rider_id, area.area_name
  FROM rider_area_assignments assignment
  JOIN managed_areas area ON area.area_id = assignment.area_id AND area.city_id = assignment.city_id
  JOIN riders rider ON rider.rider_id = assignment.rider_id
  JOIN team_members member ON member.team_id = rider.team_id
  JOIN roles role ON role.role_id = member.role_id AND role.role_key = 'rider'
  ORDER BY assignment.rider_id, assignment.assigned_at DESC, assignment.area_id
)
UPDATE riders rider
SET assigned_area = selected_area.area_name
FROM selected_area
WHERE rider.rider_id = selected_area.rider_id
  AND rider.assigned_area IS DISTINCT FROM selected_area.area_name;

COMMIT;
