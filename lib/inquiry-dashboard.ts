import "server-only";

import { getDatabasePool } from "@/lib/db";

export type InquiryAreaReport = {
  area_id: string;
  area_name: string;
  area_status: string;
  branch_name: string | null;
  box_count: number;
  collection_count: number;
  verified_count: number;
  pending_count: number;
  flagged_count: number;
  verified_amount: string;
  pending_amount: string;
  task_count: number;
  completed_task_count: number;
};

export async function getInquiryAreaReports(teamId: string, cityId: string) {
  const pool = getDatabasePool();
  const [areas, monthly, recent] = await Promise.all([
    pool.query<InquiryAreaReport>(`
      WITH assigned_areas AS (
        SELECT area.area_id, area.city_id, area.area_name, area.status AS area_status,
          STRING_AGG(DISTINCT branch.branch_name, ', ' ORDER BY branch.branch_name) AS branch_name
        FROM inquiry_area_assignments assignment
        JOIN managed_areas area ON area.area_id = assignment.area_id AND area.city_id = assignment.city_id
        LEFT JOIN branches branch ON branch.city_id = area.city_id AND (
          branch.branch_id = area.branch_id OR EXISTS (
            SELECT 1 FROM area_branch_assignments area_branch
            WHERE area_branch.area_id = area.area_id AND area_branch.city_id = area.city_id
              AND area_branch.branch_id = branch.branch_id
          )
        )
        WHERE assignment.team_id = $1 AND assignment.city_id = $2
        GROUP BY area.area_id, area.city_id, area.area_name, area.status
      ), area_boxes AS (
        SELECT area.area_id, box.box_id
        FROM assigned_areas area
        JOIN donation_boxes box ON box.city_id = area.city_id
          AND LOWER(TRIM(box.area)) = LOWER(TRIM(area.area_name))
      ), collection_totals AS (
        SELECT area.area_id,
          COUNT(collection.collection_id)::int AS collection_count,
          COUNT(collection.collection_id) FILTER (WHERE collection.collection_status = 'Verified')::int AS verified_count,
          COUNT(collection.collection_id) FILTER (WHERE collection.collection_status = 'Pending Verification')::int AS pending_count,
          COUNT(collection.collection_id) FILTER (WHERE collection.collection_status = 'Flagged')::int AS flagged_count,
          COALESCE(SUM(collection.collection_amount_pkr) FILTER (WHERE collection.collection_status = 'Verified'), 0)::text AS verified_amount,
          COALESCE(SUM(collection.collection_amount_pkr) FILTER (WHERE collection.collection_status = 'Pending Verification'), 0)::text AS pending_amount
        FROM assigned_areas area
        LEFT JOIN area_boxes box ON box.area_id = area.area_id
        LEFT JOIN collections collection ON collection.box_id = box.box_id
          AND collection.city_id = area.city_id AND collection.collection_status <> 'Voided'
        GROUP BY area.area_id
      ), task_totals AS (
        SELECT area.area_id, COUNT(task.task_id)::int AS task_count,
          COUNT(task.task_id) FILTER (WHERE task.task_status = 'Completed')::int AS completed_task_count
        FROM assigned_areas area
        LEFT JOIN area_boxes box ON box.area_id = area.area_id
        LEFT JOIN rider_tasks task ON task.box_id = box.box_id
        GROUP BY area.area_id
      ), box_totals AS (
        SELECT area_id, COUNT(*)::int AS box_count FROM area_boxes GROUP BY area_id
      )
      SELECT area.area_id, area.area_name, area.area_status, area.branch_name,
        COALESCE(box.box_count, 0)::int AS box_count,
        COALESCE(collection.collection_count, 0)::int AS collection_count,
        COALESCE(collection.verified_count, 0)::int AS verified_count,
        COALESCE(collection.pending_count, 0)::int AS pending_count,
        COALESCE(collection.flagged_count, 0)::int AS flagged_count,
        COALESCE(collection.verified_amount, '0') AS verified_amount,
        COALESCE(collection.pending_amount, '0') AS pending_amount,
        COALESCE(task.task_count, 0)::int AS task_count,
        COALESCE(task.completed_task_count, 0)::int AS completed_task_count
      FROM assigned_areas area
      LEFT JOIN box_totals box USING (area_id)
      LEFT JOIN collection_totals collection USING (area_id)
      LEFT JOIN task_totals task USING (area_id)
      ORDER BY area.area_name
    `, [teamId, cityId]),
    pool.query<{ month: string; collection_count: number; verified_amount: string; pending_count: number }>(`
      WITH assigned_areas AS (
        SELECT area.area_id, area.city_id, area.area_name
        FROM inquiry_area_assignments assignment
        JOIN managed_areas area ON area.area_id = assignment.area_id AND area.city_id = assignment.city_id
        WHERE assignment.team_id = $1 AND assignment.city_id = $2
      )
      SELECT TO_CHAR(DATE_TRUNC('month', collection.collection_date), 'YYYY-MM') AS month,
        COUNT(collection.collection_id)::int AS collection_count,
        COALESCE(SUM(collection.collection_amount_pkr) FILTER (WHERE collection.collection_status = 'Verified'), 0)::text AS verified_amount,
        COUNT(collection.collection_id) FILTER (WHERE collection.collection_status = 'Pending Verification')::int AS pending_count
      FROM assigned_areas area
      JOIN donation_boxes box ON box.city_id = area.city_id AND LOWER(TRIM(box.area)) = LOWER(TRIM(area.area_name))
      JOIN collections collection ON collection.box_id = box.box_id AND collection.city_id = box.city_id
        AND collection.collection_status <> 'Voided'
        AND collection.collection_date >= DATE_TRUNC('month', CURRENT_DATE) - INTERVAL '5 months'
      GROUP BY DATE_TRUNC('month', collection.collection_date)
      ORDER BY DATE_TRUNC('month', collection.collection_date)
    `, [teamId, cityId]),
    pool.query<{ collection_id: string; area_name: string; collection_date: string; collection_time: string | null; collection_status: string; collection_amount: string; box_id: string }>(`
      WITH assigned_areas AS (
        SELECT area.area_id, area.city_id, area.area_name
        FROM inquiry_area_assignments assignment
        JOIN managed_areas area ON area.area_id = assignment.area_id AND area.city_id = assignment.city_id
        WHERE assignment.team_id = $1 AND assignment.city_id = $2
      )
      SELECT collection.collection_id, area.area_name,
        TO_CHAR(collection.collection_date, 'YYYY-MM-DD') AS collection_date,
        TO_CHAR(collection.collection_time, 'HH24:MI') AS collection_time,
        collection.collection_status, collection.collection_amount_pkr::text AS collection_amount,
        collection.box_id
      FROM assigned_areas area
      JOIN donation_boxes box ON box.city_id = area.city_id AND LOWER(TRIM(box.area)) = LOWER(TRIM(area.area_name))
      JOIN collections collection ON collection.box_id = box.box_id AND collection.city_id = box.city_id
      WHERE collection.collection_status <> 'Voided'
      ORDER BY collection.collection_date DESC, collection.collection_time DESC NULLS LAST, collection.collection_id DESC
      LIMIT 12
    `, [teamId, cityId]),
  ]);
  return { areas: areas.rows, monthly: monthly.rows, recent: recent.rows };
}

export async function listInquiryManagedBranches(teamId: string, cityId: string) {
  return getDatabasePool().query<{ branch_id: string; city_id: string; branch_name: string; area_names: string[] }>(`
    SELECT branch.branch_id, branch.city_id, branch.branch_name,
      ARRAY_AGG(DISTINCT area.area_name ORDER BY area.area_name) AS area_names
    FROM branches branch
    JOIN inquiry_area_assignments assignment ON assignment.team_id = $1 AND assignment.city_id = $2
    JOIN managed_areas area ON area.area_id = assignment.area_id AND area.city_id = assignment.city_id
      AND area.status = 'active'
    WHERE branch.city_id = $2 AND branch.status = 'active'
      AND (area.branch_id IS NULL OR area.branch_id = branch.branch_id OR EXISTS (
        SELECT 1 FROM area_branch_assignments area_branch
        WHERE area_branch.area_id = area.area_id AND area_branch.city_id = area.city_id
          AND area_branch.branch_id = branch.branch_id
      ))
    GROUP BY branch.branch_id
    ORDER BY branch.branch_name
  `, [teamId, cityId]).then(result => result.rows);
}

export async function listInquiryManagedAreas(teamId: string, cityId: string) {
  const result = await getDatabasePool().query<{ area_id: string; area_name: string }>(`
    SELECT area.area_id, area.area_name
    FROM inquiry_area_assignments assignment
    JOIN managed_areas area ON area.area_id = assignment.area_id AND area.city_id = assignment.city_id
    WHERE assignment.team_id = $1 AND assignment.city_id = $2 AND area.status = 'active'
    ORDER BY area.area_name
  `, [teamId, cityId]);
  return result.rows;
}
