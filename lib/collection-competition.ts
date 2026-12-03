import "server-only";

import { getDatabasePool } from "@/lib/db";
import type { UserSession } from "@/lib/session";

export type CompetitionEntry = {
  name: string;
  value: number | null;
  detail: string;
};

export type CollectionCompetitionData = {
  cities: CompetitionEntry[];
  branches: CompetitionEntry[];
  areas: CompetitionEntry[];
};

type CompetitionRow = { name: string; amount: string; collection_count: number; box_count: number; detail: string | null };

function toEntries(rows: CompetitionRow[]): CompetitionEntry[] {
  return rows.map(row => ({
    name: row.name,
    value: row.collection_count > 0 ? Number(row.amount) : null,
    detail: `${row.collection_count.toLocaleString()} verified collections · ${row.box_count.toLocaleString()} boxes${row.detail ? ` · ${row.detail}` : ""}`,
  }));
}

export async function getCollectionCompetition(session: Pick<UserSession, "role" | "userId" | "cityId">): Promise<CollectionCompetitionData> {
  if (session.role !== "super_admin" && session.role !== "admin" && session.role !== "city_manager" && session.role !== "inquiry_officer") {
    return { cities: [], branches: [], areas: [] };
  }
  if (!session.cityId && session.role !== "super_admin") return { cities: [], branches: [], areas: [] };
  const pool = getDatabasePool();
  const cityParam = session.role === "super_admin" ? null : session.cityId;
  const inquiryParam = session.role === "inquiry_officer" ? session.userId : null;

  const cityQuery = session.role === "super_admin"
    ? pool.query<CompetitionRow>(`
        SELECT city.city_name AS name,
          COALESCE(SUM(collection.collection_amount_pkr), 0)::text AS amount,
          COUNT(collection.collection_id)::int AS collection_count,
          COUNT(DISTINCT collection.box_id)::int AS box_count,
          NULL::text AS detail
        FROM cities city
        LEFT JOIN collections collection ON collection.city_id = city.city_id
          AND collection.collection_status = 'Verified'
<<<<<<< HEAD
          AND collection.is_demo_record = FALSE
          AND EXISTS (SELECT 1 FROM donation_boxes real_box WHERE real_box.box_id = collection.box_id
            AND real_box.city_id = collection.city_id AND real_box.is_demo_record = FALSE)
          AND collection.collection_date >= DATE_TRUNC('month', CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Karachi')::date
          AND collection.collection_date < (DATE_TRUNC('month', CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Karachi') + INTERVAL '1 month')::date
=======
          AND collection.collection_date >= DATE_TRUNC('month', CURRENT_DATE)
          AND collection.collection_date < DATE_TRUNC('month', CURRENT_DATE) + INTERVAL '1 month'
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
        GROUP BY city.city_id
        ORDER BY SUM(collection.collection_amount_pkr) DESC NULLS LAST, city.city_name
      `)
    : Promise.resolve({ rows: [] as CompetitionRow[] });

  const branchQuery = pool.query<CompetitionRow>(`
    SELECT branch.branch_name AS name,
      COALESCE(SUM(collection.collection_amount_pkr), 0)::text AS amount,
      COUNT(collection.collection_id)::int AS collection_count,
      COUNT(DISTINCT branch_box.box_id)::int AS box_count,
      CONCAT(city.city_name, ' · ', INITCAP(branch.status)) AS detail
    FROM branches branch
    JOIN cities city ON city.city_id = branch.city_id
    LEFT JOIN branch_box_assignments branch_box ON branch_box.branch_id = branch.branch_id
      AND branch_box.city_id = branch.city_id
<<<<<<< HEAD
      AND EXISTS (SELECT 1 FROM donation_boxes real_box WHERE real_box.box_id = branch_box.box_id
        AND real_box.city_id = branch_box.city_id AND real_box.is_demo_record = FALSE)
=======
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
      AND ($2::text IS NULL OR EXISTS (
        SELECT 1 FROM donation_boxes scoped_box
        JOIN managed_areas scoped_area ON scoped_area.city_id = scoped_box.city_id
          AND LOWER(TRIM(scoped_area.area_name)) = LOWER(TRIM(scoped_box.area))
        JOIN inquiry_area_assignments scoped_assignment ON scoped_assignment.area_id = scoped_area.area_id
          AND scoped_assignment.city_id = scoped_area.city_id AND scoped_assignment.team_id = $2
        WHERE scoped_box.box_id = branch_box.box_id AND scoped_area.status = 'active'
          AND (scoped_area.branch_id = branch_box.branch_id OR EXISTS (
            SELECT 1 FROM area_branch_assignments scoped_area_branch
            WHERE scoped_area_branch.area_id = scoped_area.area_id
              AND scoped_area_branch.city_id = scoped_area.city_id
              AND scoped_area_branch.branch_id = branch_box.branch_id
          ))
      ))
    LEFT JOIN collections collection ON collection.box_id = branch_box.box_id
      AND collection.city_id = branch_box.city_id AND collection.collection_status = 'Verified'
<<<<<<< HEAD
      AND collection.is_demo_record = FALSE
      AND collection.collection_date >= DATE_TRUNC('month', CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Karachi')::date
      AND collection.collection_date < (DATE_TRUNC('month', CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Karachi') + INTERVAL '1 month')::date
=======
      AND collection.collection_date >= DATE_TRUNC('month', CURRENT_DATE)
      AND collection.collection_date < DATE_TRUNC('month', CURRENT_DATE) + INTERVAL '1 month'
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
    WHERE branch.status = 'active'
      AND ($1::text IS NULL OR branch.city_id = $1)
      AND ($2::text IS NULL OR EXISTS (
        SELECT 1 FROM inquiry_area_assignments inquiry_assignment
        JOIN managed_areas area ON area.area_id = inquiry_assignment.area_id
          AND area.city_id = inquiry_assignment.city_id
        WHERE inquiry_assignment.team_id = $2 AND inquiry_assignment.city_id = branch.city_id
          AND area.status = 'active'
          AND (area.branch_id = branch.branch_id OR EXISTS (
            SELECT 1 FROM area_branch_assignments area_branch
            WHERE area_branch.area_id = area.area_id AND area_branch.city_id = area.city_id
              AND area_branch.branch_id = branch.branch_id
          ))
      ))
    GROUP BY branch.branch_id, city.city_name
    ORDER BY SUM(collection.collection_amount_pkr) DESC NULLS LAST, city.city_name, branch.branch_name
  `, [cityParam, inquiryParam]);

  const areaQuery = session.role === "super_admin" || session.role === "admin" || session.role === "city_manager"
    ? pool.query<CompetitionRow>(`
        SELECT area.area_name AS name,
          COALESCE(SUM(collection.collection_amount_pkr), 0)::text AS amount,
          COUNT(collection.collection_id)::int AS collection_count,
          COUNT(DISTINCT box.box_id)::int AS box_count,
          CONCAT(city.city_name, ' · ', INITCAP(area.status)) AS detail
        FROM managed_areas area
        JOIN cities city ON city.city_id = area.city_id
        LEFT JOIN donation_boxes box ON box.city_id = area.city_id
<<<<<<< HEAD
          AND LOWER(TRIM(box.area)) = LOWER(TRIM(area.area_name)) AND box.is_demo_record = FALSE
        LEFT JOIN collections collection ON collection.box_id = box.box_id
          AND collection.city_id = box.city_id AND collection.collection_status = 'Verified'
          AND collection.is_demo_record = FALSE
          AND collection.collection_date >= DATE_TRUNC('month', CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Karachi')::date
          AND collection.collection_date < (DATE_TRUNC('month', CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Karachi') + INTERVAL '1 month')::date
=======
          AND LOWER(TRIM(box.area)) = LOWER(TRIM(area.area_name))
        LEFT JOIN collections collection ON collection.box_id = box.box_id
          AND collection.city_id = box.city_id AND collection.collection_status = 'Verified'
          AND collection.collection_date >= DATE_TRUNC('month', CURRENT_DATE)
          AND collection.collection_date < DATE_TRUNC('month', CURRENT_DATE) + INTERVAL '1 month'
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
        WHERE area.status = 'active'
          AND ($1::text IS NULL OR area.city_id = $1)
        GROUP BY area.area_id, city.city_name
        ORDER BY SUM(collection.collection_amount_pkr) DESC NULLS LAST, city.city_name, area.area_name
      `, [cityParam])
    : Promise.resolve({ rows: [] as CompetitionRow[] });

  const [cities, branches, areas] = await Promise.all([cityQuery, branchQuery, areaQuery]);
  return {
    cities: toEntries(cities.rows),
    branches: toEntries(branches.rows),
    areas: toEntries(areas.rows),
  };
}
