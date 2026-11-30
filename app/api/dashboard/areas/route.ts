import { cookies } from "next/headers";
import { SESSION_COOKIE_NAME, verifyUserSession } from "@/lib/session";
import { isCurrentLoginSession } from "@/lib/admin-accounts";
import { getDatabasePool } from "@/lib/db";
import { hasValidRequestOrigin } from "@/lib/operations-auth";

async function getSession() {
  const cookieStore = await cookies();
  const session = verifyUserSession(cookieStore.get(SESSION_COOKIE_NAME)?.value);
  return session && await isCurrentLoginSession(session) ? session : null;
}

export async function GET() {
  const session = await getSession();
  if (!session || (session.role !== "admin" && session.role !== "super_admin" && session.role !== "inquiry_officer")) {
    return Response.json({ error: "Area management access is required." }, { status: 403 });
  }
  const cityId = session.role === "super_admin" ? null : session.cityId;
  const assignedOfficerId = session.role === "inquiry_officer" ? session.userId : null;
  const result = await getDatabasePool().query(`
    SELECT area.area_id, area.city_id, city.city_name, area.area_name, area.branch_id,
      area.status, area.created_at,
      COALESCE(array_agg(DISTINCT member.full_name) FILTER (WHERE member.full_name IS NOT NULL), '{}') AS officers
    FROM managed_areas area
    JOIN cities city ON city.city_id = area.city_id
    LEFT JOIN inquiry_area_assignments assignment ON assignment.area_id = area.area_id
    LEFT JOIN team_members member ON member.team_id = assignment.team_id
    WHERE ($1::text IS NULL OR area.city_id = $1)
      AND ($2::text IS NULL OR EXISTS (
        SELECT 1 FROM inquiry_area_assignments scoped
        WHERE scoped.area_id = area.area_id AND scoped.team_id = $2
      ))
    GROUP BY area.area_id, city.city_name
    ORDER BY city.city_name, area.area_name
  `, [cityId, assignedOfficerId]);
  return Response.json({ areas: result.rows });
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session || session.role !== "admin") {
    return Response.json({ error: "Only a City Admin can create areas." }, { status: 403 });
  }
  if (!hasValidRequestOrigin(request)) return Response.json({ error: "Invalid request origin." }, { status: 403 });
  if (!session.cityId) return Response.json({ error: "Your account needs a city assignment." }, { status: 400 });
  const body = await request.json().catch(() => null);
  const areaName = typeof body?.areaName === "string" ? body.areaName.trim() : "";
  const referenceAreaSlug = typeof body?.referenceAreaSlug === "string" ? body.referenceAreaSlug.trim() : "";
  const branchId = typeof body?.branchId === "string" ? body.branchId.trim() : null;
  if (!referenceAreaSlug && (areaName.length < 2 || areaName.length > 120)) {
    return Response.json({ error: "Area name must be between 2 and 120 characters." }, { status: 400 });
  }
  let selectedAreaName = areaName;
  if (referenceAreaSlug) {
    const reference = await getDatabasePool().query<{ area_name: string }>(
      "SELECT area_name FROM location_reference_areas WHERE area_slug = $1 AND city_id = $2",
      [referenceAreaSlug, session.cityId],
    );
    if (!reference.rows[0]) return Response.json({ error: "Choose an area from your assigned city's directory." }, { status: 400 });
    selectedAreaName = reference.rows[0].area_name;
  }
  if (branchId) {
    const branch = await getDatabasePool().query(
      "SELECT 1 FROM branches WHERE branch_id = $1 AND city_id = $2 AND status = 'active'",
      [branchId, session.cityId],
    );
    if (!branch.rowCount) return Response.json({ error: "Choose an active branch in your city." }, { status: 400 });
  }
  try {
    const result = await getDatabasePool().query(`
      INSERT INTO managed_areas (city_id, branch_id, area_name, created_by_team_id, reference_area_slug)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING area_id, city_id, area_name, branch_id, status, created_at
    `, [session.cityId, branchId, selectedAreaName, session.userId, referenceAreaSlug || null]);
    return Response.json({ area: result.rows[0] }, { status: 201 });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
      return Response.json({ error: "This area already exists in your city." }, { status: 409 });
    }
    throw error;
  }
}

export async function PATCH(request: Request) {
  const session = await getSession();
  if (!session || session.role !== "admin") {
    return Response.json({ error: "Only a City Admin can manage areas." }, { status: 403 });
  }
  if (!session.cityId) return Response.json({ error: "Your account needs a city assignment." }, { status: 400 });
  if (!hasValidRequestOrigin(request)) return Response.json({ error: "Invalid request origin." }, { status: 403 });

  const body = await request.json().catch(() => null);
  const areaId = typeof body?.areaId === "string" ? body.areaId.trim() : "";
  const areaName = typeof body?.areaName === "string" ? body.areaName.trim() : undefined;
  const branchId = typeof body?.branchId === "string" ? body.branchId.trim() : undefined;
  const branchIdUpdate = branchId === undefined ? undefined : (branchId || null);
  const status = typeof body?.status === "string" ? body.status : undefined;
  const officerIds = Array.isArray(body?.officerIds)
    ? [...new Set(body.officerIds.filter((id: unknown): id is string => typeof id === "string" && id.trim().length > 0))]
    : null;

  if (!areaId) return Response.json({ error: "Select an area." }, { status: 400 });
  if (areaName !== undefined && (areaName.length < 2 || areaName.length > 120)) {
    return Response.json({ error: "Area name must be between 2 and 120 characters." }, { status: 400 });
  }
  if (status !== undefined && !["active", "inactive"].includes(status)) {
    return Response.json({ error: "Choose a valid area status." }, { status: 400 });
  }

  const pool = getDatabasePool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const areaResult = await client.query<{ area_id: string }>(
      "SELECT area_id FROM managed_areas WHERE area_id = $1 AND city_id = $2 FOR UPDATE",
      [areaId, session.cityId],
    );
    if (!areaResult.rows[0]) {
      await client.query("ROLLBACK");
      return Response.json({ error: "This area was not found in your city." }, { status: 404 });
    }

    if (branchId) {
      const branch = await client.query(
        "SELECT 1 FROM branches WHERE branch_id = $1 AND city_id = $2 AND status = 'active'",
        [branchId, session.cityId],
      );
      if (!branch.rowCount) {
        await client.query("ROLLBACK");
        return Response.json({ error: "Choose an active branch in your city." }, { status: 400 });
      }
    }

    if (officerIds !== null) {
      if (officerIds.length) {
        const officers = await client.query<{ team_id: string }>(
          `SELECT member.team_id
           FROM team_members member
           JOIN roles role ON role.role_id = member.role_id
           WHERE member.city_id = $1
             AND role.role_key = 'inquiry_officer'
             AND member.identity_type = 'login_account'
             AND member.account_status = 'active'
             AND member.deleted_at IS NULL
             AND member.team_id = ANY($2::text[])`,
          [session.cityId, officerIds],
        );
        if (officers.rowCount !== officerIds.length) {
          await client.query("ROLLBACK");
          return Response.json({ error: "One or more officers are not valid active Inquiry Officers in your city." }, { status: 400 });
        }
      }

      await client.query(
        "DELETE FROM inquiry_area_assignments WHERE area_id = $1 AND city_id = $2",
        [areaId, session.cityId],
      );
      if (officerIds.length) {
        await client.query(
          `INSERT INTO inquiry_area_assignments
            (team_id, area_id, city_id, assigned_by_team_id, permissions)
           SELECT officer_id, $1, $2, $3, '{}'::jsonb
           FROM unnest($4::text[]) AS officer_id`,
          [areaId, session.cityId, session.userId, officerIds],
        );
      }
    }

    const updated = await client.query(
      `UPDATE managed_areas
       SET area_name = COALESCE($2, area_name),
           branch_id = CASE WHEN $6 THEN $3 ELSE branch_id END,
           status = COALESCE($4, status),
           updated_at = CURRENT_TIMESTAMP
       WHERE area_id = $1 AND city_id = $5
       RETURNING area_id, area_name, branch_id, status`,
      [areaId, areaName ?? null, branchIdUpdate ?? null, status ?? null, session.cityId, branchId !== undefined],
    );
    await client.query("COMMIT");
    return Response.json({ area: updated.rows[0] });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
      return Response.json({ error: "This area name already exists in your city." }, { status: 409 });
    }
    throw error;
  } finally {
    client.release();
  }
}
