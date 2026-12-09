import fs from 'node:fs/promises';
import nextEnv from '@next/env';
import pg from 'pg';

nextEnv.loadEnvConfig(process.cwd());
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
const url = new URL(process.env.DATABASE_URL);
url.searchParams.set('sslmode', 'verify-full');
const pool = new pg.Pool({ connectionString: url.toString(), connectionTimeoutMillis: 15000, max: 1 });

try {
  const { rows: [before] } = await pool.query(`
    SELECT
      COUNT(*) FILTER (WHERE area.area_name IS NOT NULL)::int AS assigned_areas,
      COUNT(*) FILTER (WHERE branch.branch_name IS NOT NULL)::int AS assigned_branches
    FROM riders rider
    JOIN team_members member ON member.team_id = rider.team_id
    JOIN roles role ON role.role_id = member.role_id AND role.role_key = 'rider'
    LEFT JOIN branches branch ON branch.branch_id = member.branch_id AND branch.city_id = member.city_id
    LEFT JOIN LATERAL (
      SELECT managed.area_name FROM rider_area_assignments assignment
      JOIN managed_areas managed ON managed.area_id = assignment.area_id AND managed.city_id = assignment.city_id
      WHERE assignment.rider_id = rider.rider_id
      ORDER BY assignment.assigned_at DESC, assignment.area_id LIMIT 1
    ) area ON true
  `);
  await pool.query(await fs.readFile('database/migrate_rider_assignment_columns.sql', 'utf8'));

  const { rows: [result] } = await pool.query(`
    SELECT
      COUNT(*) FILTER (WHERE area.area_name IS NOT NULL AND rider.assigned_area = area.area_name)::int AS verified_areas,
      COUNT(*) FILTER (WHERE branch.branch_name IS NOT NULL AND rider."assigned-branch" = branch.branch_name)::int AS verified_branches,
      COUNT(*) FILTER (WHERE area.area_name IS NOT NULL)::int AS expected_areas,
      COUNT(*) FILTER (WHERE branch.branch_name IS NOT NULL)::int AS expected_branches,
      COUNT(*)::int AS total_riders
    FROM riders rider
    JOIN team_members member ON member.team_id = rider.team_id
    JOIN roles role ON role.role_id = member.role_id AND role.role_key = 'rider'
    LEFT JOIN branches branch ON branch.branch_id = member.branch_id AND branch.city_id = member.city_id
    LEFT JOIN LATERAL (
      SELECT managed.area_name FROM rider_area_assignments assignment
      JOIN managed_areas managed ON managed.area_id = assignment.area_id AND managed.city_id = assignment.city_id
      WHERE assignment.rider_id = rider.rider_id
      ORDER BY assignment.assigned_at DESC, assignment.area_id LIMIT 1
    ) area ON true
  `);
  if (result.verified_areas !== result.expected_areas || result.verified_branches !== result.expected_branches) {
    throw new Error('Rider area/branch column verification failed; inspect existing assignments.');
  }
  if (before.assigned_areas !== result.expected_areas || before.assigned_branches !== result.expected_branches) {
    throw new Error('Rider assignment counts changed unexpectedly during the column migration.');
  }
  console.log(`Verified assigned_area for ${result.verified_areas}/${result.total_riders} riders and assigned-branch for ${result.verified_branches}/${result.total_riders} riders from their saved assignments.`);
} finally {
  await pool.end();
}
