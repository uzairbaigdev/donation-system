BEGIN;

-- Preserve the legacy single-branch columns as the primary branch, and ensure
-- every existing primary assignment is represented in the normalized table.
INSERT INTO team_member_branch_assignments (team_id, city_id, branch_id)
SELECT member.team_id, member.city_id, branch.branch_id
FROM team_members member
JOIN branches branch ON branch.branch_id = member.branch_id AND branch.city_id = member.city_id
WHERE member.branch_id IS NOT NULL AND member.city_id IS NOT NULL
ON CONFLICT DO NOTHING;

ALTER TABLE team_member_branch_assignments
  DROP CONSTRAINT IF EXISTS team_member_branch_assignments_pkey;
ALTER TABLE team_member_branch_assignments
  ADD CONSTRAINT team_member_branch_assignments_pkey PRIMARY KEY (team_id, branch_id);

COMMIT;
