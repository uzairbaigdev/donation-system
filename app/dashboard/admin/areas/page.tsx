import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE_NAME, verifyUserSession } from "@/lib/session";
import { isCurrentLoginSession } from "@/lib/admin-accounts";
import AreaManagement from "@/components/dashboard/area-management";
import { getDatabasePool } from "@/lib/db";

export default async function AreaManagementPage() {
  const cookieStore = await cookies();
  const session = verifyUserSession(cookieStore.get(SESSION_COOKIE_NAME)?.value);
  if (!session || !await isCurrentLoginSession(session) || session.role !== "admin") redirect("/dashboard");

  const [areas, branches, officers, referenceAreas] = await Promise.all([
    getDatabasePool().query(`
      SELECT area.area_id, area.area_name, area.status, area.branch_id,
        COALESCE((
          SELECT array_agg(DISTINCT linked.branch_name::text ORDER BY linked.branch_name::text)
          FROM branches linked
          WHERE linked.city_id = area.city_id AND (
            linked.branch_id = area.branch_id OR EXISTS (
              SELECT 1 FROM area_branch_assignments area_branch
              WHERE area_branch.area_id = area.area_id AND area_branch.city_id = area.city_id
                AND area_branch.branch_id = linked.branch_id
            )
          )
        ), '{}'::text[]) AS branch_names,
        COALESCE(array_agg(DISTINCT member.full_name) FILTER (WHERE member.full_name IS NOT NULL), '{}') AS officer_names,
        COALESCE(array_agg(DISTINCT member.team_id) FILTER (WHERE member.team_id IS NOT NULL), '{}') AS officer_ids
      FROM managed_areas area
      LEFT JOIN inquiry_area_assignments assignment ON assignment.area_id = area.area_id
      LEFT JOIN team_members member ON member.team_id = assignment.team_id
      WHERE area.city_id = $1
      GROUP BY area.area_id
      ORDER BY area.area_name
    `, [session.cityId]),
    getDatabasePool().query(`
      SELECT branch_id, branch_name FROM branches
      WHERE city_id = $1 AND status = 'active' ORDER BY branch_name
    `, [session.cityId]),
    getDatabasePool().query(`
      SELECT member.team_id, member.full_name
      FROM team_members member
      JOIN roles role ON role.role_id = member.role_id
      WHERE member.city_id = $1
        AND role.role_key = 'inquiry_officer'
        AND member.identity_type = 'login_account'
        AND member.account_status = 'active'
        AND member.deleted_at IS NULL
      ORDER BY member.full_name
    `, [session.cityId]),
    getDatabasePool().query<{ area_slug: string; area_name: string }>(`
      SELECT DISTINCT ON (LOWER(reference.area_name)) reference.area_slug, reference.area_name
      FROM location_reference_areas reference
      WHERE reference.city_id = $1
        AND NOT EXISTS (
          SELECT 1 FROM managed_areas managed
          WHERE managed.city_id = reference.city_id
            AND (managed.reference_area_slug = reference.area_slug
              OR LOWER(managed.area_name) = LOWER(reference.area_name))
        )
      ORDER BY LOWER(reference.area_name), reference.area_name, reference.area_slug
    `, [session.cityId]),
  ]);

  return <AreaManagement
    initialAreas={areas.rows.map(row => ({
      areaId: String(row.area_id),
      areaName: String(row.area_name),
      status: String(row.status),
      branchId: row.branch_id ? String(row.branch_id) : null,
      branchNames: Array.isArray(row.branch_names) ? row.branch_names.map(String) : [],
      officerIds: Array.isArray(row.officer_ids) ? row.officer_ids.map(String) : [],
      officers: Array.isArray(row.officer_names) ? row.officer_names.map(String) : [],
    }))}
    branches={branches.rows.map(row => ({ branchId: String(row.branch_id), branchName: String(row.branch_name) }))}
    officers={officers.rows.map(row => ({ teamId: String(row.team_id), name: String(row.full_name) }))}
    referenceAreas={referenceAreas.rows.map(row => ({ areaSlug: String(row.area_slug), areaName: String(row.area_name) }))}
  />;
}
