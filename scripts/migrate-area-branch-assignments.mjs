import fs from 'node:fs/promises';
import nextEnv from '@next/env';
import pg from 'pg';

nextEnv.loadEnvConfig(process.cwd());
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
const url = new URL(process.env.DATABASE_URL);
url.searchParams.set('sslmode', 'verify-full');
const pool = new pg.Pool({ connectionString: url.toString(), connectionTimeoutMillis: 15000, max: 1 });

try {
  await pool.query(await fs.readFile('database/migrate_area_branch_assignments.sql', 'utf8'));
  const { rows } = await pool.query(`
    SELECT to_regclass('public.area_branch_assignments') IS NOT NULL AS area_branch_assignments,
      (SELECT count(*) FROM area_branch_assignments)::int AS assignments
  `);
  if (rows[0].area_branch_assignments !== true) throw new Error('Area to branch migration verification failed.');
  console.log(`Area to branch assignment migration applied and verified (${rows[0].assignments} linked branches).`);
} finally {
  await pool.end();
}
