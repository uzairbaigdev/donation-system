import "server-only";

import { getDatabasePool } from "@/lib/db";
import type { DataRecord } from "@/lib/dashboard-types";
import type { AssignedTeamBranch } from "@/lib/city-branches";

export type DonationBoxAreaOption = { area_id: string; area_name: string; branch_ids: string[] };
export type DonationBoxBranchOption = { branch_id: string; branch_name: string };

export async function getDonationBoxPageData(cityId: string, branch: AssignedTeamBranch | null) {
  const pool = getDatabasePool();
  const params: string[] = [cityId];
  const branchFilter = branch ? `AND assignment.branch_id = $2` : "";
  if (branch) params.push(branch.branchId);
  const [boxes, partners, users, riders, areas, branches] = await Promise.all([
    pool.query(`
      SELECT box.box_id, box.qr_code, box.city_id, box.area, box.district,
        box.location_type, box.location_description, box.custodian_team_id,
        box.partner_id, box.assigned_rider_id, box.installation_date,
        box.box_status, box.last_verified_date, box.security_level,
        branch.branch_name AS branch_id
      FROM donation_boxes box
      LEFT JOIN branch_box_assignments assignment ON assignment.box_id = box.box_id
      LEFT JOIN branches branch ON branch.branch_id = assignment.branch_id
      WHERE box.city_id = $1 ${branchFilter}
      ORDER BY box.box_id
    `, params),
    pool.query("SELECT partner_id, partner_name, city_id FROM partners WHERE city_id = $1 ORDER BY partner_name", [cityId]),
    pool.query(`SELECT member.team_id, member.full_name, member.city_id, member.identity_type
      FROM team_members member
      LEFT JOIN team_member_branch_assignments assignment ON assignment.team_id = member.team_id
      WHERE member.city_id = $1 AND member.identity_type = 'field_staff' AND member.deleted_at IS NULL
      ${branch ? "AND COALESCE(member.branch_id, assignment.branch_id) = $2" : ""}
      ORDER BY member.full_name`, params),
    pool.query(`SELECT rider.rider_id, member.full_name AS rider_name, member.city_id, member.branch_id,
        rider.employment_status,
        assigned_area.area_id AS assigned_area_id
      FROM riders rider JOIN team_members member USING (team_id)
      LEFT JOIN LATERAL (
        SELECT assignment.area_id FROM rider_area_assignments assignment
        WHERE assignment.rider_id = rider.rider_id AND assignment.city_id = member.city_id
        ORDER BY assignment.assigned_at DESC, assignment.area_id LIMIT 1
      ) assigned_area ON TRUE
      WHERE member.city_id = $1 AND member.account_status = 'active' AND member.deleted_at IS NULL
      ORDER BY member.full_name`, [cityId]),
    pool.query<DonationBoxAreaOption>(`
      SELECT area.area_id, area.area_name, ARRAY(
        SELECT branch.branch_id FROM branches branch
        WHERE branch.city_id = area.city_id AND branch.status = 'active'
          AND (area.branch_id = branch.branch_id OR EXISTS (
            SELECT 1 FROM area_branch_assignments mapping
            WHERE mapping.area_id = area.area_id AND mapping.city_id = area.city_id
              AND mapping.branch_id = branch.branch_id
          ))
        ORDER BY branch.branch_name
      ) AS branch_ids
      FROM managed_areas area
      WHERE area.city_id = $1 AND area.status = 'active'
      ORDER BY area.area_name
    `, [cityId]),
    pool.query<DonationBoxBranchOption>(`
      SELECT branch_id, branch_name FROM branches
      WHERE city_id = $1 AND status = 'active'
      ORDER BY branch_name
    `, [cityId]),
  ]);
  return {
    boxes: boxes.rows as DataRecord[],
    partners: partners.rows as DataRecord[],
    users: users.rows as DataRecord[],
    riders: riders.rows as DataRecord[],
    areas: areas.rows,
    branches: branches.rows,
  };
}
