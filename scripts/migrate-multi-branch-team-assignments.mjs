import fs from 'node:fs/promises';
import nextEnv from '@next/env';
import pg from 'pg';

nextEnv.loadEnvConfig(process.cwd());
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
const url = new URL(process.env.DATABASE_URL);
url.searchParams.set('sslmode', 'verify-full');
const pool = new pg.Pool({ connectionString: url.toString(), connectionTimeoutMillis: 15000, max: 1 });

try {
  await pool.query(await fs.readFile('database/migrate_multi_branch_team_assignments.sql', 'utf8'));
  const { rows } = await pool.query(`
    SELECT pg_get_constraintdef(oid) AS definition
    FROM pg_constraint
    WHERE conrelid = 'public.team_member_branch_assignments'::regclass AND contype = 'p'
  `);
  if (rows[0]?.definition !== 'PRIMARY KEY (team_id, branch_id)') {
    throw new Error('Multi-branch account assignment key verification failed.');
  }
  console.log('Multi-branch account assignment migration applied and verified.');
} finally {
  await pool.end();
}
