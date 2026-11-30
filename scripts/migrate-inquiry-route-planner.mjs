import fs from "node:fs/promises";
import nextEnv from "@next/env";
import pg from "pg";

nextEnv.loadEnvConfig(process.cwd());
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required.");
const url = new URL(process.env.DATABASE_URL);
url.searchParams.set("sslmode", "verify-full");
const pool = new pg.Pool({ connectionString: url.toString(), connectionTimeoutMillis: 15_000, max: 1 });

try {
  await pool.query(await fs.readFile("database/migrate_inquiry_route_planner.sql", "utf8"));
  const { rows } = await pool.query(`
    SELECT to_regclass('public.rider_routes') IS NOT NULL AS rider_routes,
      EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='rider_tasks' AND column_name='route_id') AS task_route_id,
      EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='rider_tasks' AND column_name='route_stop_order') AS task_route_order
  `);
  if (Object.values(rows[0]).some(value => value !== true)) throw new Error("Route planner migration verification failed.");
  console.log("Inquiry Officer route planner migration applied and verified.");
} finally {
  await pool.end();
}
