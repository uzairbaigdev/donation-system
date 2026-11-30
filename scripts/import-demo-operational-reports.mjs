import { createHash } from 'node:crypto';
import nextEnv from '@next/env';
import pg from 'pg';

nextEnv.loadEnvConfig(process.cwd());
const connection = new URL(process.env.DATABASE_URL || '');
connection.searchParams.set('sslmode', 'verify-full');
const pool = new pg.Pool({ connectionString: connection.toString(), max: 1, connectionTimeoutMillis: 15000 });
const client = await pool.connect();

try {
  const current = await client.query('SELECT current_database() AS name');
  if (current.rows[0].name !== 'sadqa_manager') {
    throw new Error('This demo-only import is restricted to the sadqa_manager development database.');
  }

  const existing = await client.query(`SELECT
    (SELECT count(*)::int FROM monthly_collection_reports WHERE source_value_state IS DISTINCT FROM 'demo') AS actual_collections,
    (SELECT count(*)::int FROM monthly_expense_reports WHERE source_value_state IS DISTINCT FROM 'demo') AS actual_expenses,
    (SELECT count(*)::int FROM monthly_staff_counts) AS staff_reports,
    (SELECT count(*)::int FROM report_import_batches WHERE source_file_name NOT LIKE 'DEMO SAMPLE AGGREGATES%') AS other_imports`);
  if (existing.rows[0].actual_collections || existing.rows[0].actual_expenses || existing.rows[0].staff_reports || existing.rows[0].other_imports) {
    throw new Error('Actual report rows already exist. Demo imports are blocked to protect them.');
  }

  await client.query('BEGIN');
  await client.query("SELECT pg_advisory_xact_lock(hashtext('sadqa-monthly-report-import'))");
  await client.query(`INSERT INTO reporting_cities(city_name,normalized_city_name,province,operational_city_id)
    SELECT city.city_name,lower(regexp_replace(trim(city.city_name),'\\s+',' ','g')),city.province,city.city_id
    FROM cities city
    WHERE EXISTS(SELECT 1 FROM collections c WHERE c.city_id=city.city_id AND c.is_demo_record)
       OR EXISTS(SELECT 1 FROM operational_costs cost WHERE cost.city_id=city.city_id AND cost.notes ILIKE 'Illustrative cost only; replace with approved accounting data.%')
    ON CONFLICT(normalized_city_name) DO UPDATE SET operational_city_id=EXCLUDED.operational_city_id`);

  const fingerprint = createHash('sha256').update('saylani-sadqa-manager-demo-operational-aggregates-v1').digest('hex');
  const batch = await client.query(`INSERT INTO report_import_batches(source_sha256,source_file_name,reconciliation)
    VALUES($1,$2,$3::jsonb)
    ON CONFLICT(source_sha256) DO UPDATE SET source_file_name=EXCLUDED.source_file_name,reconciliation=EXCLUDED.reconciliation
    RETURNING batch_id`, [fingerprint, 'DEMO SAMPLE AGGREGATES - seeded operational data, not actual reports', JSON.stringify({
      kind: 'demo_operational_aggregates',
      warning: 'Development samples only; not actual financial reports.',
      collections: 'Verified is_demo_record rows through the current database date, grouped by city and month. Reporting channel and box snapshots are not supplied.',
      expenses: 'Only operational_costs rows explicitly marked illustrative in their notes.',
      staff: 'Not derived because the database has no monthly staff snapshots.',
    })]);
  const batchId = batch.rows[0].batch_id;

  const collections = await client.query(`WITH grouped AS (
      SELECT c.city_id,date_trunc('month',c.collection_date)::date AS report_month,
        SUM(c.collection_amount_pkr)::numeric(24,10) AS amount_pkr
      FROM collections c
      WHERE c.is_demo_record=true AND c.collection_status='Verified' AND c.collection_date<=CURRENT_DATE
      GROUP BY c.city_id,date_trunc('month',c.collection_date)::date
    ), ranked AS (
      SELECT grouped.*,row_number() OVER(ORDER BY city_id,report_month)::int AS source_row FROM grouped
    )
    INSERT INTO monthly_collection_reports(city_id,report_month,collection_channel,box_count,amount_pkr,source_city_name,source_sheet,source_row,source_value_state,import_batch_id)
    SELECT reporting.city_id,ranked.report_month,'demo',NULL,ranked.amount_pkr,city.city_name,'demo_verified_collections',ranked.source_row,'demo',$1
    FROM ranked JOIN cities city USING(city_id)
    JOIN reporting_cities reporting ON reporting.operational_city_id=city.city_id
    ON CONFLICT(city_id,report_month,collection_channel) DO UPDATE SET
      box_count=EXCLUDED.box_count,amount_pkr=EXCLUDED.amount_pkr,source_city_name=EXCLUDED.source_city_name,
      source_sheet=EXCLUDED.source_sheet,source_row=EXCLUDED.source_row,source_value_state=EXCLUDED.source_value_state,
      import_batch_id=EXCLUDED.import_batch_id,imported_at=CURRENT_TIMESTAMP`, [batchId]);

  const expenses = await client.query(`WITH grouped AS (
      SELECT cost.city_id,to_date(cost.month||'-01','YYYY-MM-DD') AS report_month,cost.cost_category,
        SUM(cost.cost_amount_pkr)::numeric(24,10) AS amount_pkr
      FROM operational_costs cost
      WHERE cost.notes ILIKE 'Illustrative cost only; replace with approved accounting data.%'
      GROUP BY cost.city_id,cost.month,cost.cost_category
    ), ranked AS (
      SELECT grouped.*,row_number() OVER(ORDER BY city_id,report_month,cost_category)::int AS source_row FROM grouped
    )
    INSERT INTO monthly_expense_reports(city_id,report_month,expense_category,amount_pkr,source_city_name,source_sheet,source_row,source_value_state,import_batch_id)
    SELECT reporting.city_id,ranked.report_month,'DEMO - '||ranked.cost_category,ranked.amount_pkr,city.city_name,'demo_illustrative_costs',ranked.source_row,'demo',$1
    FROM ranked JOIN cities city USING(city_id)
    JOIN reporting_cities reporting ON reporting.operational_city_id=city.city_id
    ON CONFLICT(city_id,report_month,expense_category) DO UPDATE SET
      amount_pkr=EXCLUDED.amount_pkr,source_city_name=EXCLUDED.source_city_name,
      source_sheet=EXCLUDED.source_sheet,source_row=EXCLUDED.source_row,source_value_state=EXCLUDED.source_value_state,
      import_batch_id=EXCLUDED.import_batch_id,imported_at=CURRENT_TIMESTAMP`, [batchId]);

  await client.query('COMMIT');
  console.log(JSON.stringify({
    importedDemoCollectionAggregates: collections.rowCount,
    importedIllustrativeCostAggregates: expenses.rowCount,
    importedMonthlyStaffSnapshots: 0,
    warning: 'Demo-only aggregates. They are not actual financial reports.',
  }));
} catch (error) {
  await client.query('ROLLBACK').catch(() => {});
  throw error;
} finally {
  client.release();
  await pool.end();
}
