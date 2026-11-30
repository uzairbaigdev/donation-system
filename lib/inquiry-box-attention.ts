import "server-only";

import { getDatabasePool } from "@/lib/db";

export type InquiryBoxAlert = {
  flag_id: string;
  severity: "low" | "medium" | "high" | "critical";
  alert_type: string;
  alert_message: string;
  status: "open" | "acknowledged" | "resolved";
  created_at: string;
  flagged_by: string | null;
};

export type RiderBoxConditionReport = {
  report_id: string;
  condition_status: string;
  condition_note: string | null;
  reported_at: string;
  rider_name: string | null;
  reported_by: string | null;
};

export type InquiryBoxAttentionRecord = {
  box_id: string;
  area_name: string;
  location_type: string;
  location_description: string;
  box_status: string;
  last_verified_date: string | null;
  latitude: number | null;
  longitude: number | null;
  branch_names: string[];
  assigned_rider: string | null;
  alerts: InquiryBoxAlert[];
  condition_reports: RiderBoxConditionReport[];
};

export async function listInquiryBoxAttention(teamId: string, cityId: string): Promise<InquiryBoxAttentionRecord[]> {
  const result = await getDatabasePool().query<InquiryBoxAttentionRecord>(`
    SELECT box.box_id, area.area_name, box.location_type, box.location_description,
      box.box_status, TO_CHAR(box.last_verified_date, 'YYYY-MM-DD') AS last_verified_date,
      box.latitude::float8 AS latitude, box.longitude::float8 AS longitude,
      COALESCE(branches.branch_names, '{}'::text[]) AS branch_names,
      rider.full_name AS assigned_rider,
      COALESCE(alerts.alerts, '[]'::jsonb) AS alerts,
      COALESCE(condition_reports.reports, '[]'::jsonb) AS condition_reports
    FROM inquiry_area_assignments assignment
    JOIN managed_areas area ON area.area_id = assignment.area_id
      AND area.city_id = assignment.city_id AND area.status = 'active'
    JOIN donation_boxes box ON box.city_id = area.city_id
      AND LOWER(TRIM(box.area)) = LOWER(TRIM(area.area_name))
    LEFT JOIN riders assigned_rider ON assigned_rider.rider_id = box.assigned_rider_id
    LEFT JOIN team_members rider ON rider.team_id = assigned_rider.team_id
    LEFT JOIN LATERAL (
      SELECT array_agg(DISTINCT branch.branch_name ORDER BY branch.branch_name) AS branch_names
      FROM branch_box_assignments box_branch
      JOIN branches branch ON branch.branch_id = box_branch.branch_id
        AND branch.city_id = box_branch.city_id
      WHERE box_branch.box_id = box.box_id AND box_branch.city_id = box.city_id
    ) branches ON TRUE
    LEFT JOIN LATERAL (
      SELECT jsonb_agg(jsonb_build_object(
        'flag_id', flag.flag_id::text,
        'severity', flag.severity,
        'alert_type', flag.alert_type,
        'alert_message', flag.alert_message,
        'status', flag.status,
        'created_at', TO_CHAR(flag.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI'),
        'flagged_by', flagged_by.full_name
      ) ORDER BY flag.created_at DESC, flag.flag_id DESC) AS alerts
      FROM box_attention_flags flag
      LEFT JOIN team_members flagged_by ON flagged_by.team_id = flag.flagged_by_team_id
      WHERE flag.box_id = box.box_id AND flag.city_id = box.city_id
    ) alerts ON TRUE
    LEFT JOIN LATERAL (
      SELECT jsonb_agg(jsonb_build_object(
        'report_id', report.report_id::text,
        'condition_status', report.condition_status,
        'condition_note', report.condition_note,
        'reported_at', TO_CHAR(report.reported_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI'),
        'rider_name', reporting_rider.full_name,
        'reported_by', reporter.full_name
      ) ORDER BY report.reported_at DESC, report.report_id DESC) AS reports
      FROM rider_box_condition_reports report
      LEFT JOIN riders report_rider ON report_rider.rider_id = report.rider_id
      LEFT JOIN team_members reporting_rider ON reporting_rider.team_id = report_rider.team_id
      LEFT JOIN team_members reporter ON reporter.team_id = report.reported_by_team_id
      WHERE report.box_id = box.box_id
    ) condition_reports ON TRUE
    WHERE assignment.team_id = $1 AND assignment.city_id = $2
    ORDER BY area.area_name, box.box_id
  `, [teamId, cityId]);
  return result.rows;
}
