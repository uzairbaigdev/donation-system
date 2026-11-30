import fs from 'node:fs/promises';
import nextEnv from '@next/env';
import pg from 'pg';

nextEnv.loadEnvConfig(process.cwd());
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
const url = new URL(process.env.DATABASE_URL);
url.searchParams.set('sslmode', 'verify-full');
const pool = new pg.Pool({ connectionString: url.toString(), connectionTimeoutMillis: 15000, max: 1 });

try {
  await pool.query(await fs.readFile('database/migrate_rider_city_scope.sql', 'utf8'));
  const { rows: [result] } = await pool.query(`
    SELECT
      (SELECT COUNT(*)::int FROM team_member_branch_assignments assignment
       JOIN team_members member USING (team_id) JOIN roles role USING (role_id)
       WHERE role.role_key = 'rider') AS branch_links,
      (SELECT COUNT(*)::int FROM rider_area_assignments assignment
       JOIN riders rider USING (rider_id) JOIN team_members member USING (team_id)
       JOIN roles role USING (role_id) WHERE role.role_key = 'rider') AS area_links,
      (SELECT COUNT(*)::int FROM riders rider
       JOIN team_members member USING (team_id) JOIN roles role USING (role_id)
       WHERE role.role_key = 'rider' AND rider.assigned_zone <> 'Citywide') AS non_citywide_riders
  `);
  if (result.branch_links || result.area_links || result.non_citywide_riders) {
    throw new Error('Rider city-scope migration verification failed.');
  }
  console.log('Riders now use city-wide assignment scope. Existing work and collection history were preserved.');
} finally {
  await pool.end();
}
