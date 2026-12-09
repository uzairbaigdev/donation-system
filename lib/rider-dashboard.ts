import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDatabasePool } from "@/lib/db";
import { SESSION_COOKIE_NAME, verifyUserSession } from "@/lib/session";
import { normalizeRecordRows } from './record-values';
import { isCurrentLoginSession } from './admin-accounts';

type RiderProfile = {
  rider_id: string;
  team_id: string;
  full_name: string;
  email: string;
  phone: string | null;
  city_id: string | null;
  city_name: string | null;
  assigned_area: string | null;
  branch_name: string | null;
  employment_status: string;
};

const normalizeRows=normalizeRecordRows;

export async function getRiderSession() {
  const cookieStore = await cookies();
  const session = verifyUserSession(cookieStore.get(SESSION_COOKIE_NAME)?.value);
  if (!session || !await isCurrentLoginSession(session)) redirect("/sign-in");
  if (session.role !== "rider") redirect("/dashboard");
  return session;
}

export async function getRiderDashboard(userId: string) {
  // Operational task state must be read fresh for each request.
  const pool = getDatabasePool();
  const profileResult = await pool.query<RiderProfile>(`
    SELECT rider.rider_id, user_record.team_id, user_record.full_name,
      user_record.email, user_record.phone, user_record.city_id, city.city_name,
      assigned_area.area_name AS assigned_area, branch.branch_name, rider.employment_status
    FROM riders rider
    JOIN team_members user_record ON user_record.team_id = rider.team_id
    LEFT JOIN cities city ON city.city_id = user_record.city_id
    LEFT JOIN branches branch ON branch.branch_id = user_record.branch_id AND branch.city_id = user_record.city_id
    LEFT JOIN LATERAL (
      SELECT area.area_name
      FROM rider_area_assignments assignment
      JOIN managed_areas area ON area.area_id = assignment.area_id AND area.city_id = assignment.city_id
      WHERE assignment.rider_id = rider.rider_id
      ORDER BY assignment.assigned_at DESC
      LIMIT 1
    ) assigned_area ON TRUE
    WHERE rider.team_id = $1
    LIMIT 1
  `, [userId]);
  const profile = profileResult.rows[0];
  if (!profile) return null;

  const [taskResult, collectionResult, fieldLogResult, summaryResult] = await Promise.all([
    pool.query(`
      SELECT task.task_id, task.task_date, task.task_type, task.task_status,
        task.completion_time,
        TO_CHAR(task.completed_at AT TIME ZONE 'Asia/Karachi','YYYY-MM-DD HH24:MI') AS completed_at,
        task.workflow_stage, task.workflow_events::text, task.notes,
        task.route_id, task.route_stop_order,
        route.route_date::text AS route_date, route.route_notes,
        route.area_id AS route_area_id, route_area.area_name AS route_area_name,
        route.branch_id AS route_branch_id, route_branch.branch_name AS route_branch_name,
        COALESCE(route_stops.stops, '[]'::jsonb)::text AS route_stops,
        submitted_collection.collection_id, submitted_collection.collection_amount_pkr::float8 AS collected_amount_pkr,
        submitted_collection.collection_status,
        box.box_id, box.qr_code, box.area,
        box.location_type, box.location_description, box.box_status,
        city.city_name, partner.partner_name
      FROM rider_tasks task
      JOIN donation_boxes box ON box.box_id = task.box_id
      JOIN cities city ON city.city_id = box.city_id
      LEFT JOIN partners partner ON partner.partner_id = box.partner_id
      LEFT JOIN rider_routes route ON route.route_id = task.route_id AND route.rider_id = task.rider_id
      LEFT JOIN managed_areas route_area ON route_area.area_id = route.area_id AND route_area.city_id = route.city_id
      LEFT JOIN branches route_branch ON route_branch.branch_id = route.branch_id AND route_branch.city_id = route.city_id
      LEFT JOIN LATERAL (
        SELECT jsonb_agg(jsonb_build_object(
          'box_id', route_box.box_id,
          'latitude', route_box.latitude::float8,
          'longitude', route_box.longitude::float8,
          'location_description', route_box.location_description
        ) ORDER BY route_stop.stop_order) AS stops
        FROM jsonb_array_elements_text(route.box_ids) WITH ORDINALITY AS route_stop(box_id, stop_order)
        JOIN donation_boxes route_box ON route_box.box_id = route_stop.box_id
      ) route_stops ON TRUE
      LEFT JOIN LATERAL (
        SELECT submission.collection_id FROM (
          SELECT event.value->>'collection_id' AS collection_id,(event.value->>'at')::timestamptz AS submitted_at
          FROM jsonb_array_elements(COALESCE(task.workflow_events,'[]'::jsonb)) event(value)
          WHERE event.value->>'event'='collection_submitted'
          UNION ALL
          SELECT audit.entity_id AS collection_id,audit.occurred_at AS submitted_at
          FROM activity_audit_log audit
          WHERE audit.entity_type='collection' AND audit.after_data->>'taskId'=task.task_id
        ) submission ORDER BY submission.submitted_at DESC NULLS LAST LIMIT 1
      ) task_submission ON TRUE
      LEFT JOIN collections submitted_collection ON submitted_collection.collection_id=task_submission.collection_id
      WHERE task.rider_id = $1
      ORDER BY task.notification_created_at DESC NULLS LAST, task.task_date DESC, task.task_id DESC
    `, [profile.rider_id]),
    pool.query(`
      SELECT collection_id, collection_date, collection_time, box_id,
        collection_amount_pkr, collection_status, cash_handover_status,
        deposit_status, discrepancy_amount_pkr, notes, cash_breakdown::text, rider_task_id
      FROM collections WHERE collection_status <> 'Voided' AND rider_id = $1
      ORDER BY collection_date DESC, collection_id DESC
      LIMIT 100
    `, [profile.rider_id]),
    pool.query(`
      SELECT field_collection_id, collection_date, collection_time, box_id,
        area, location_type, total_cash_counted_pkr, collection_status,
        cash_handover_status, deposit_status, discrepancy_amount_pkr, remarks
      FROM field_collection_logs WHERE collection_status IS DISTINCT FROM 'Voided' AND rider_id = $1
      ORDER BY collection_date DESC, field_collection_id DESC
      LIMIT 100
    `, [profile.rider_id]),
    pool.query(`
      SELECT
        (SELECT COUNT(*)::int FROM rider_tasks WHERE rider_id = $1) AS task_count,
        (SELECT COUNT(*)::int FROM rider_tasks WHERE rider_id = $1 AND task_status = 'Completed') AS completed_tasks,
        (SELECT COUNT(*)::int FROM rider_tasks WHERE rider_id = $1 AND task_status IN ('Assigned', 'In Progress')) AS open_tasks,
        (SELECT COUNT(*)::int FROM donation_boxes WHERE assigned_rider_id = $1 AND box_status = 'Active') AS active_boxes,
        (SELECT COUNT(*)::int FROM collections WHERE collection_status <> 'Voided' AND rider_id = $1) AS collection_count,
        (SELECT COALESCE(SUM(collection_amount_pkr), 0) FROM collections WHERE collection_status <> 'Voided' AND rider_id = $1) AS verified_total
    `, [profile.rider_id]),
  ]);
  const summary = summaryResult.rows[0] ?? {};
  return {
    profile,
    tasks: normalizeRows(taskResult.rows),
    collections: normalizeRows(collectionResult.rows),
    fieldLogs: normalizeRows(fieldLogResult.rows),
    summary: {
      taskCount: Number(summary.task_count || 0),
      completedTasks: Number(summary.completed_tasks || 0),
      openTasks: Number(summary.open_tasks || 0),
      activeBoxes: Number(summary.active_boxes || 0),
      collectionCount: Number(summary.collection_count || 0),
      verifiedTotal: Number(summary.verified_total || 0),
    },
  };
}
