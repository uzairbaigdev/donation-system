import fs from 'node:fs/promises';
import nextEnv from '@next/env';
import pg from 'pg';

nextEnv.loadEnvConfig(process.cwd());
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
const url = new URL(process.env.DATABASE_URL);
url.searchParams.set('sslmode', 'verify-full');
const pool = new pg.Pool({ connectionString: url.toString(), connectionTimeoutMillis: 15000, max: 1 });

async function getAssignmentCounts() {
  const { rows: [row] } = await pool.query(`
    SELECT
      COUNT(*) FILTER (WHERE member.branch_id IS NOT NULL)::int AS riders_with_branch,
      (SELECT COUNT(*)::int
       FROM rider_area_assignments assignment
       JOIN riders assigned_rider ON assigned_rider.rider_id = assignment.rider_id
       JOIN team_members assigned_member ON assigned_member.team_id = assigned_rider.team_id
       JOIN roles assigned_role ON assigned_role.role_id = assigned_member.role_id AND assigned_role.role_key = 'rider') AS rider_area_assignments,
      COUNT(*) FILTER (WHERE rider.assigned_zone IS DISTINCT FROM 'Unassigned')::int AS riders_with_legacy_zone
    FROM riders rider
    JOIN team_members member ON member.team_id = rider.team_id
    JOIN roles role ON role.role_id = member.role_id AND role.role_key = 'rider'
  `);
  return row;
}

try {
  const before = await getAssignmentCounts();
  await pool.query(await fs.readFile('database/migrate_rider_branch_area_scope.sql', 'utf8'));
  const { rows: [result] } = await pool.query(`
    SELECT data_type, character_maximum_length FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'riders' AND column_name = 'assigned_zone'
  `);
  if (!result || result.character_maximum_length !== 120) throw new Error('Rider area assignment migration verification failed.');
  const after = await getAssignmentCounts();
  if (after.riders_with_legacy_zone !== 0) throw new Error('Legacy Rider zone values remain after migration.');
  if (before.riders_with_branch !== after.riders_with_branch || before.rider_area_assignments !== after.rider_area_assignments) {
    throw new Error('Rider branch or area assignments changed during migration.');
  }
  console.log(`Rider zone cleanup verified. Preserved ${after.riders_with_branch} branch assignments and ${after.rider_area_assignments} area assignments.`);
} finally {
  await pool.end();
}
