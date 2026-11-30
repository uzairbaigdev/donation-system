import fs from 'node:fs/promises';
import nextEnv from '@next/env';
import pg from 'pg';

nextEnv.loadEnvConfig(process.cwd());
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
const url = new URL(process.env.DATABASE_URL);
url.searchParams.set('sslmode', 'verify-full');
const pool = new pg.Pool({ connectionString: url.toString(), connectionTimeoutMillis: 15000, max: 1 });

try {
  await pool.query(await fs.readFile('database/migrate_branch_operational_costs.sql', 'utf8'));
  const { rows } = await pool.query(`
    SELECT to_regclass('public.branch_operational_costs') IS NOT NULL AS cost_table,
      EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public'
        AND table_name='branch_operational_costs' AND column_name='branch_id') AS branch_scope
  `);
  if (rows[0].cost_table !== true || rows[0].branch_scope !== true) {
    throw new Error('Branch operational cost migration verification failed.');
  }
  console.log('Branch operational cost migration applied and verified.');
} finally {
  await pool.end();
}
