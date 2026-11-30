import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import nextEnv from '@next/env';
import pg from 'pg';

nextEnv.loadEnvConfig(process.cwd());
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');

const dataPath = path.join(process.cwd(), 'database', 'data', 'pakistan-geography-catalog.json');
const migrationPath = path.join(process.cwd(), 'database', 'migrate_pakistan_geography_catalog.sql');
const catalog = JSON.parse(await readFile(dataPath, 'utf8'));
if (catalog.cities.length !== 79 || catalog.areas.length !== 3953) {
  throw new Error(`Unexpected source data totals: ${catalog.cities.length} cities, ${catalog.areas.length} areas.`);
}

const url = new URL(process.env.DATABASE_URL);
url.searchParams.set('sslmode', 'verify-full');
const pool = new pg.Pool({ connectionString: url.toString(), connectionTimeoutMillis: 15000, max: 1 });
const normalize = (value) => value.toLocaleLowerCase('en').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
const existingAliases = new Map([
  ['nawabshah', 'nawabshah shaheed benazirabad'],
]);

const client = await pool.connect();
try {
  await client.query('BEGIN');
  await client.query("SELECT pg_advisory_xact_lock(hashtext('pakistan_geography_catalog_import'))");
  await client.query(await readFile(migrationPath, 'utf8'));
  const existingResult = await client.query('SELECT city_id, city_name FROM cities ORDER BY city_name FOR UPDATE');
  const existingByName = new Map(existingResult.rows.map(row => [normalize(row.city_name), row.city_id]));
  const provinceName = (provinceId) => ({
    punjab: 'Punjab', sindh: 'Sindh', kpk: 'Khyber Pakhtunkhwa',
    balochistan: 'Balochistan', 'islamabad-ict': 'Islamabad Capital Territory',
    ajk: 'Azad Jammu and Kashmir', 'gilgit-baltistan': 'Gilgit-Baltistan',
  })[provinceId];
  const cityCandidates = catalog.cities.map(city => ({
    ...city,
    city_id: existingByName.get(normalize(city.name))
      ?? (existingAliases.has(normalize(city.name)) ? existingByName.get(existingAliases.get(normalize(city.name))) : undefined),
    generated_id: `GEO${createHash('sha256').update(`pak-geodata:${city.id}`).digest('hex').slice(0, 13).toUpperCase()}`,
  }));
  const missingCities = cityCandidates.filter(city => !city.city_id);
  if (missingCities.length) {
    const values = [];
    const parameters = [];
    for (const [index, city] of missingCities.entries()) {
      const first = index * 3 + 1;
      values.push(`($${first},$${first + 1},$${first + 2})`);
      parameters.push(city.generated_id, city.name, provinceName(city.provinceId));
    }
    await client.query(
      `INSERT INTO cities(city_id, city_name, province) VALUES ${values.join(',')}
       ON CONFLICT (city_name) DO NOTHING`,
      parameters,
    );
  }
  const resolvedResult = await client.query('SELECT city_id, city_name FROM cities');
  const resolvedByName = new Map(resolvedResult.rows.map(row => [normalize(row.city_name), row.city_id]));
  for (const city of cityCandidates) {
    city.city_id ??= resolvedByName.get(normalize(city.name))
      ?? (existingAliases.has(normalize(city.name)) ? resolvedByName.get(existingAliases.get(normalize(city.name))) : undefined);
    if (!city.city_id) throw new Error(`Could not resolve a project city for ${city.name}.`);
  }
  const projectCityIds = new Map();
  let insertedCities = missingCities.length;
  {
    const parameters = [];
    const values = cityCandidates.map((city, index) => {
      const first = index * 11 + 1;
      projectCityIds.set(city.id, city.city_id);
      parameters.push(city.id, city.city_id, city.name, city.provinceId, city.division ?? null, city.district ?? null,
        JSON.stringify(city.coordinates), JSON.stringify(city.bounds), JSON.stringify(city.postalCodeRange ?? null),
        catalog.source, catalog.sourceVersion);
      return `($${first},$${first + 1},$${first + 2},$${first + 3},$${first + 4},$${first + 5},$${first + 6}::jsonb,$${first + 7}::jsonb,$${first + 8}::jsonb,$${first + 9},$${first + 10})`;
    });
    await client.query(
      `INSERT INTO location_reference_cities
        (city_slug, city_id, city_name, province_name, division_name, district_name,
         coordinates, bounds, postal_code_range, source_name, source_version)
       VALUES ${values.join(',')}
       ON CONFLICT (city_slug) DO UPDATE SET
         city_id=EXCLUDED.city_id, city_name=EXCLUDED.city_name, province_name=EXCLUDED.province_name,
         division_name=EXCLUDED.division_name, district_name=EXCLUDED.district_name,
         coordinates=EXCLUDED.coordinates, bounds=EXCLUDED.bounds,
         postal_code_range=EXCLUDED.postal_code_range, source_name=EXCLUDED.source_name,
         source_version=EXCLUDED.source_version`,
      parameters,
    );
  }

  for (let offset = 0; offset < catalog.areas.length; offset += 250) {
    const batch = catalog.areas.slice(offset, offset + 250);
    const parameters = [];
    const rows = batch.map((area, index) => {
      const cityId = projectCityIds.get(area.cityId);
      if (!cityId) throw new Error(`No project city resolved for area ${area.id}.`);
      parameters.push(area.id, area.cityId, cityId, area.name, area.urduName ?? null,
        JSON.stringify(area.aliases ?? []), area.postalCode ?? null, JSON.stringify(area.coordinates),
        area.type, JSON.stringify({ verified: Boolean(area.verified), sources: area.sources ?? [] }),
        catalog.source, catalog.sourceVersion);
      const first = index * 12 + 1;
      return `($${first},$${first + 1},$${first + 2},$${first + 3},$${first + 4},$${first + 5}::jsonb,$${first + 6},$${first + 7}::jsonb,$${first + 8},$${first + 9}::jsonb,$${first + 10},$${first + 11})`;
    });
    await client.query(
      `INSERT INTO location_reference_areas
        (area_slug, city_slug, city_id, area_name, urdu_name, aliases, postal_code,
         coordinates, area_type, source_records, source_name, source_version)
       VALUES ${rows.join(',')}
       ON CONFLICT (area_slug) DO UPDATE SET
         city_slug=EXCLUDED.city_slug, city_id=EXCLUDED.city_id, area_name=EXCLUDED.area_name,
         urdu_name=EXCLUDED.urdu_name, aliases=EXCLUDED.aliases, postal_code=EXCLUDED.postal_code,
         coordinates=EXCLUDED.coordinates, area_type=EXCLUDED.area_type,
         source_records=EXCLUDED.source_records, source_name=EXCLUDED.source_name,
         source_version=EXCLUDED.source_version`,
      parameters,
    );
  }

  const counts = await client.query(`
    SELECT (SELECT COUNT(*)::int FROM cities) AS project_cities,
      (SELECT COUNT(*)::int FROM location_reference_cities) AS reference_cities,
      (SELECT COUNT(*)::int FROM location_reference_areas) AS reference_areas,
      (SELECT COUNT(*)::int FROM managed_areas WHERE reference_area_slug IS NOT NULL) AS activated_areas
  `);
  await client.query('COMMIT');
  console.log(JSON.stringify({ insertedCities, ...counts.rows[0] }));
} catch (error) {
  await client.query('ROLLBACK').catch(() => {});
  throw error;
} finally {
  client.release();
  await pool.end();
}
