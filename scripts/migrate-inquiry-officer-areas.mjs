import fs from 'node:fs/promises';
import nextEnv from '@next/env';
import pg from 'pg';

nextEnv.loadEnvConfig(process.cwd());
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
const url = new URL(process.env.DATABASE_URL);
url.searchParams.set('sslmode', 'verify-full');
const pool = new pg.Pool({ connectionString: url.toString(), connectionTimeoutMillis: 15000, max: 1 });

try {
  await pool.query(await fs.readFile('database/migrate_inquiry_officer_areas.sql', 'utf8'));
  const { rows } = await pool.query(`
    SELECT
      to_regclass('public.managed_areas') IS NOT NULL AS managed_areas,
      to_regclass('public.inquiry_area_assignments') IS NOT NULL AS inquiry_assignments,
      to_regclass('public.rider_area_assignments') IS NOT NULL AS rider_area_assignments,
<<<<<<< HEAD
      EXISTS (SELECT 1 FROM roles WHERE role_key = 'inquiry_officer') AS inquiry_role
=======
      EXISTS (SELECT 1 FROM roles WHERE role_key = 'inquiry_officer') AS inquiry_role,
      EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'riders' AND column_name = 'officer_type') AS rider_officer_type
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
  `);
  if (Object.values(rows[0]).some(value => value !== true)) throw new Error('Migration verification failed.');
  console.log('Managed area and officer assignment migration applied and verified.');
} finally {
  await pool.end();
}
