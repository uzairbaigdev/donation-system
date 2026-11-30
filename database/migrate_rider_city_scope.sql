BEGIN;

-- Riders belong to a city-wide work pool. Preserve all tasks, box links,
-- collection history, cash records, and audit history.
DELETE FROM rider_area_assignments assignment
USING riders rider, team_members member, roles role
WHERE assignment.rider_id = rider.rider_id
  AND rider.team_id = member.team_id
  AND member.role_id = role.role_id
  AND role.role_key = 'rider';

DELETE FROM team_member_branch_assignments assignment
USING team_members member, roles role
WHERE assignment.team_id = member.team_id
  AND member.role_id = role.role_id
  AND role.role_key = 'rider';

UPDATE team_members member
SET branch_id = NULL, assigned_branch = NULL
FROM roles role
WHERE member.role_id = role.role_id AND role.role_key = 'rider'
  AND (member.branch_id IS NOT NULL OR member.assigned_branch IS NOT NULL);

UPDATE riders rider
SET assigned_zone = 'Citywide'
FROM team_members member, roles role
WHERE rider.team_id = member.team_id
  AND member.role_id = role.role_id
  AND role.role_key = 'rider'
  AND rider.assigned_zone IS DISTINCT FROM 'Citywide';

COMMIT;
