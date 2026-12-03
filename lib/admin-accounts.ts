import "server-only";

import { revalidateTag } from "next/cache";
import { getDatabasePool } from "@/lib/db";
import type { AppRole } from "@/lib/session";
import type { UserSession } from "@/lib/session";
import type { QueryResult, QueryResultRow } from "pg";
import { deletableRoles, editableRoles } from './permissions';

<<<<<<< HEAD
export type TeamRole = "admin" | "city_manager" | "inquiry_officer" | "rider";
=======
export type TeamRole = "admin" | "city_manager" | "inquiry_officer" | "rider" | "collection_officer" | "installation_officer";
export type RiderOfficerType = "collection_officer" | "installation_officer";
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
export type TeamAccount = {
  id: string;
  name: string;
  email: string;
  phone: string;
<<<<<<< HEAD
  role: "City Admin" | "Branch Admin" | "Inquiry Officer" | "Rider";
=======
  role: "City Admin" | "Branch Admin" | "Inquiry Officer" | "Collection Officer" | "Installation Officer";
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
  cityId: string | null;
  cityName: string | null;
  branchId: string | null;
  branchName: string | null;
  zone: string | null;
  assignedAreaIds: string[];
  assignedAreas: string[];
  accountStatus: "active" | "inactive" | "suspended";
  employmentStatus: "Active" | "Inactive" | null;
  createdAt: string | null;
};

export type TeamBranchOption = { branch_id: string; city_id: string; branch_name: string; area_names?: string[] };
export type TeamAreaOption = { area_id: string; city_id: string; area_name: string };

export async function listActiveTeamBranches(cityId?: string | null): Promise<TeamBranchOption[]> {
  const result = await getDatabasePool().query<TeamBranchOption>(
    `SELECT branch_id, city_id, branch_name FROM branches WHERE status = 'active' AND ($1::text IS NULL OR city_id = $1) ORDER BY branch_name`,
    [cityId ?? null],
  );
  return result.rows;
}

export async function listActiveTeamAreas(cityId?: string | null, branchId?: string | null): Promise<TeamAreaOption[]> {
  const result = await getDatabasePool().query<TeamAreaOption>(
    `SELECT area_id, city_id, area_name FROM managed_areas
     WHERE status = 'active' AND ($1::text IS NULL OR city_id = $1)
       AND ($2::text IS NULL OR branch_id = $2)
     ORDER BY area_name`,
    [cityId ?? null, branchId ?? null],
  );
  return result.rows;
}

<<<<<<< HEAD
function getTeamRoleLabel(role: TeamRole): TeamAccount["role"] {
  if (role === "admin") return "City Admin";
  if (role === "city_manager") return "Branch Admin";
  if (role === "inquiry_officer") return "Inquiry Officer";
  return "Rider";
=======
function getTeamRoleLabel(role: TeamRole, officerType?: RiderOfficerType | null): TeamAccount["role"] {
  if (role === "admin") return "City Admin";
  if (role === "city_manager") return "Branch Admin";
  if (role === "inquiry_officer") return "Inquiry Officer";
  return officerType === "installation_officer" ? "Installation Officer" : "Collection Officer";
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
}

export async function listTeamAccounts(session: UserSession): Promise<TeamAccount[]> {
  const parameters: unknown[] = [];
  let filter = "r.role_key IN ('admin', 'city_admin', 'city_manager', 'branch_admin', 'inquiry_officer', 'rider')";
  if (session.role !== "super_admin") {
    if (!session.cityId) return [];
    parameters.push(session.cityId);
    filter += ` AND u.city_id = $${parameters.length}`;
    if (session.role === "admin") {
      filter += " AND r.role_key IN ('city_manager', 'branch_admin', 'inquiry_officer', 'rider')";
    } else if (session.role === "inquiry_officer") {
      parameters.push(session.userId);
      const inquiryParam = `$${parameters.length}`;
      filter += ` AND (
<<<<<<< HEAD
        r.role_key = 'rider'
        OR (
          r.role_key IN ('city_manager', 'branch_admin')
          AND EXISTS (
            SELECT 1
            FROM team_member_branch_assignments target_assignment
            WHERE target_assignment.team_id = u.team_id
              AND target_assignment.city_id = u.city_id
              AND EXISTS (
                SELECT 1
                FROM inquiry_area_assignments inquiry_assignment
                JOIN managed_areas inquiry_area
                  ON inquiry_area.area_id = inquiry_assignment.area_id
                  AND inquiry_area.city_id = inquiry_assignment.city_id
                WHERE inquiry_assignment.team_id = ${inquiryParam}
                  AND inquiry_assignment.city_id = u.city_id
                  AND inquiry_area.status = 'active'
                  AND (
                    inquiry_area.branch_id IS NULL
                    OR inquiry_area.branch_id = target_assignment.branch_id
                    OR EXISTS (
                      SELECT 1
                      FROM area_branch_assignments area_branch
                      WHERE area_branch.area_id = inquiry_area.area_id
                        AND area_branch.city_id = inquiry_area.city_id
                        AND area_branch.branch_id = target_assignment.branch_id
                    )
                  )
              )
          )
        )
      )`;
=======
        r.role_key = 'rider' OR (r.role_key IN ('city_manager', 'branch_admin') AND EXISTS (
          SELECT 1 FROM team_member_branch_assignments target_assignment
          WHERE target_assignment.team_id = u.team_id AND target_assignment.city_id = u.city_id
            AND EXISTS (
              SELECT 1 FROM inquiry_area_assignments inquiry_assignment
              JOIN managed_areas inquiry_area ON inquiry_area.area_id = inquiry_assignment.area_id
                AND inquiry_area.city_id = inquiry_assignment.city_id
              WHERE inquiry_assignment.team_id = ${inquiryParam}
                AND inquiry_assignment.city_id = u.city_id AND inquiry_area.status = 'active'
                AND (inquiry_area.branch_id IS NULL OR inquiry_area.branch_id = target_assignment.branch_id OR EXISTS (
                  SELECT 1 FROM area_branch_assignments area_branch
                  WHERE area_branch.area_id = inquiry_area.area_id AND area_branch.city_id = inquiry_area.city_id
                    AND area_branch.branch_id = target_assignment.branch_id
                ))
            )
        ))`;
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
    } else {
      filter += " AND r.role_key = 'rider'";
    }
  }
<<<<<<< HEAD
=======
  const branchColumns = session.role === "super_admin"
    ? "NULL::VARCHAR AS branch_id, NULL::TEXT AS branch_name"
    : "CASE WHEN r.role_key = 'rider' THEN NULL ELSE COALESCE(u.branch_id, primary_branch.branch_id) END AS branch_id, CASE WHEN r.role_key = 'rider' THEN NULL ELSE branch_names.branch_name END AS branch_name";
  const branchJoins = session.role === "super_admin" ? "" : `
    LEFT JOIN LATERAL (
      SELECT branch.branch_id FROM branches branch
      WHERE branch.city_id = u.city_id AND (
        branch.branch_id = u.branch_id OR EXISTS (
          SELECT 1 FROM team_member_branch_assignments assignment
          WHERE assignment.team_id = u.team_id AND assignment.branch_id = branch.branch_id
        )
      )
      ORDER BY CASE WHEN branch.branch_id = u.branch_id THEN 0 ELSE 1 END, branch.branch_name
      LIMIT 1
    ) primary_branch ON TRUE
    LEFT JOIN LATERAL (
      SELECT string_agg(branch.branch_name, ', ' ORDER BY branch.branch_name) AS branch_name
      FROM branches branch
      WHERE branch.city_id = u.city_id AND (
        branch.branch_id = u.branch_id OR EXISTS (
          SELECT 1 FROM team_member_branch_assignments assignment
          WHERE assignment.team_id = u.team_id AND assignment.branch_id = branch.branch_id
        )
      )
    ) branch_names ON TRUE`;
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
  const result = await getDatabasePool().query<QueryResultRow & {
    team_id: string; full_name: string; email: string; phone: string; role_key: TeamRole;
    city_id: string | null; city_name: string | null;
    branch_id: string | null; branch_name: string | null;
    assigned_zone: string | null; account_status: TeamAccount["accountStatus"];
<<<<<<< HEAD
    employment_status: TeamAccount["employmentStatus"];
=======
    employment_status: TeamAccount["employmentStatus"]; officer_type: RiderOfficerType | null;
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
    assigned_area_ids: string[] | null; assigned_areas: string[] | null; created_at: Date | null;
  }>(`
    SELECT u.team_id, u.full_name, u.email, u.phone, u.account_status,
      CASE r.role_key WHEN 'city_admin' THEN 'admin' WHEN 'branch_admin' THEN 'city_manager' ELSE r.role_key END AS role_key, u.city_id, city.city_name,
<<<<<<< HEAD
      rider.assigned_zone, rider.employment_status, u.created_at,
      '{}'::text[] AS assigned_area_ids,
      '{}'::text[] AS assigned_areas
=======
      rider.assigned_zone, rider.employment_status, rider.officer_type, u.created_at,
      CASE WHEN r.role_key = 'rider' THEN '{}'::text[] ELSE rider_areas.area_ids END AS assigned_area_ids,
      CASE WHEN r.role_key = 'rider' THEN '{}'::text[] ELSE rider_areas.area_names END AS assigned_areas, ${branchColumns}
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
    FROM team_members u
    JOIN roles r ON r.role_id = u.role_id
    LEFT JOIN cities city ON city.city_id = u.city_id
    LEFT JOIN riders rider ON rider.team_id = u.team_id
<<<<<<< HEAD
    WHERE u.identity_type = 'login_account' AND u.deleted_at IS NULL AND ${filter}
    ORDER BY u.created_at DESC, u.full_name
  `, parameters);

  const branchByTeam = new Map<string, { branchId: string | null; branchName: string | null }>();
  const accountIds = result.rows.map((row) => row.team_id);
  const areasByTeam = new Map<string, { ids: string[]; names: string[] }>();
  if (accountIds.length) {
    const areaResult = await getDatabasePool().query<QueryResultRow & {
      team_id: string;
      area_id: string | null;
      area_name: string | null;
    }>(`
      SELECT u.team_id, area.area_id, area.area_name
      FROM team_members u
      LEFT JOIN riders rider ON rider.team_id = u.team_id
      LEFT JOIN rider_area_assignments rider_assignment ON rider_assignment.rider_id = rider.rider_id
      LEFT JOIN inquiry_area_assignments inquiry_assignment ON inquiry_assignment.team_id = u.team_id
      LEFT JOIN managed_areas area ON area.area_id = COALESCE(rider_assignment.area_id, inquiry_assignment.area_id)
      WHERE u.team_id = ANY($1::text[])
        AND area.area_id IS NOT NULL
      ORDER BY u.team_id, area.area_name
    `, [accountIds]);
    for (const row of areaResult.rows) {
      if (!row.area_id || !row.area_name) continue;
      const existing = areasByTeam.get(row.team_id) ?? { ids: [], names: [] };
      if (!existing.ids.includes(row.area_id)) existing.ids.push(row.area_id);
      if (!existing.names.includes(row.area_name)) existing.names.push(row.area_name);
      areasByTeam.set(row.team_id, existing);
    }

    const branchResult = await getDatabasePool().query<QueryResultRow & {
      team_id: string;
      primary_branch_id: string | null;
      assigned_branch_id: string | null;
      branch_name: string | null;
    }>(`
      SELECT member.team_id, member.branch_id AS primary_branch_id,
        assignment.branch_id AS assigned_branch_id, branch.branch_name
      FROM team_members member
      LEFT JOIN team_member_branch_assignments assignment
        ON assignment.team_id = member.team_id AND assignment.city_id = member.city_id
      LEFT JOIN branches branch
        ON branch.branch_id = COALESCE(member.branch_id, assignment.branch_id)
        AND branch.city_id = member.city_id
      WHERE member.team_id = ANY($1::text[])
      ORDER BY member.team_id, branch.branch_name
    `, [accountIds]);
    for (const row of branchResult.rows) {
      const existing = branchByTeam.get(row.team_id);
      const branchId = row.primary_branch_id ?? row.assigned_branch_id ?? existing?.branchId ?? null;
      const names = existing?.branchName ? existing.branchName.split(", ") : [];
      if (row.branch_name && !names.includes(row.branch_name)) names.push(row.branch_name);
      branchByTeam.set(row.team_id, { branchId, branchName: names.length ? names.join(", ") : null });
    }
  }

  return result.rows.map((row) => ({
    id: row.team_id, name: row.full_name, email: row.email, phone: row.phone,
    role: getTeamRoleLabel(row.role_key), cityId: row.city_id, cityName: row.city_name,
    branchId: row.role_key === "rider" ? null : (branchByTeam.get(row.team_id)?.branchId ?? null),
    branchName: row.role_key === "rider" ? null : (branchByTeam.get(row.team_id)?.branchName ?? null),
    zone: row.assigned_zone,
    assignedAreaIds: row.role_key === "rider" ? [] : (areasByTeam.get(row.team_id)?.ids ?? []),
    assignedAreas: row.role_key === "rider" ? [] : (areasByTeam.get(row.team_id)?.names ?? []),
    accountStatus: row.account_status,
=======
    LEFT JOIN LATERAL (
      SELECT COALESCE(
        (SELECT array_agg(area.area_id::text ORDER BY area.area_name) FROM rider_area_assignments assignment JOIN managed_areas area ON area.area_id = assignment.area_id WHERE assignment.rider_id = rider.rider_id),
        (SELECT array_agg(area.area_id::text ORDER BY area.area_name) FROM inquiry_area_assignments assignment JOIN managed_areas area ON area.area_id = assignment.area_id WHERE assignment.team_id = u.team_id),
        '{}'::text[]
      ) AS area_ids,
      COALESCE(
        (SELECT array_agg(area.area_name::text ORDER BY area.area_name) FROM rider_area_assignments assignment JOIN managed_areas area ON area.area_id = assignment.area_id WHERE assignment.rider_id = rider.rider_id),
        (SELECT array_agg(area.area_name::text ORDER BY area.area_name) FROM inquiry_area_assignments assignment JOIN managed_areas area ON area.area_id = assignment.area_id WHERE assignment.team_id = u.team_id),
        '{}'::text[]
      ) AS area_names
    ) rider_areas ON TRUE
    ${branchJoins}
    WHERE u.identity_type = 'login_account' AND u.deleted_at IS NULL AND ${filter}
    ORDER BY u.created_at DESC, u.full_name
  `, parameters);
  return result.rows.map((row) => ({
    id: row.team_id, name: row.full_name, email: row.email, phone: row.phone,
    role: getTeamRoleLabel(row.role_key, row.officer_type), cityId: row.city_id, cityName: row.city_name,
    branchId: row.branch_id, branchName: row.branch_name,
    zone: row.assigned_zone, assignedAreaIds: row.assigned_area_ids ?? [], assignedAreas: row.assigned_areas ?? [], accountStatus: row.account_status,
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
    employmentStatus: row.employment_status, createdAt: row.created_at?.toISOString() ?? null,
  }));
}

export class TeamAccountDeleteError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "TeamAccountDeleteError";
  }
}

export async function softDeleteTeamAccount(input: {
  userId: string;
  confirmedEmail: string;
  actor: UserSession;
}): Promise<void> {
  const allowedTargets = deletableRoles[input.actor.role];
  if (!allowedTargets?.length || !deletableRoles[input.actor.role].length) throw new TeamAccountDeleteError("You cannot delete team accounts.", 403);
  if (input.userId === input.actor.userId) {
    throw new TeamAccountDeleteError("You cannot delete your own account.", 403);
  }

  const client = await getDatabasePool().connect();
  let transactionOpen = false;
  try {
    await client.query("BEGIN");
    transactionOpen = true;
    const result = await client.query<QueryResultRow & {
      team_id: string; email: string; city_id: string | null; role_key: string;
    }>(`
      SELECT u.team_id, u.email, u.city_id, role.role_key
      FROM team_members u
      JOIN roles role ON role.role_id = u.role_id
      WHERE u.team_id = $1
        AND u.identity_type = 'login_account'
        AND u.deleted_at IS NULL
      FOR UPDATE OF u
    `, [input.userId]);
    const target = result.rows[0];
    if (!target) throw new TeamAccountDeleteError("This account was not found or has already been deleted.", 404);
    const targetRole = normalizeLoginRole(target.role_key);
    if (!targetRole || !allowedTargets.includes(targetRole as TeamRole)) {
      throw new TeamAccountDeleteError("You are not allowed to delete this role.", 403);
    }
    if (input.actor.role !== "super_admin" && (!input.actor.cityId || target.city_id !== input.actor.cityId)) {
      throw new TeamAccountDeleteError("You can only delete accounts in your assigned city.", 403);
    }
    if (target.email.trim().toLowerCase() !== input.confirmedEmail.trim().toLowerCase()) {
      throw new TeamAccountDeleteError("The confirmation email does not match this account.", 400);
    }

    await client.query(`
      UPDATE team_members
      SET account_status = 'inactive', deleted_at = CURRENT_TIMESTAMP
      WHERE team_id = $1
    `, [target.team_id]);
    if (target.role_key === "rider") {
      await client.query("UPDATE riders SET employment_status = 'Inactive' WHERE team_id = $1", [target.team_id]);
    }
    await client.query("COMMIT");
    transactionOpen = false;
    revalidateTag("dashboard-db-records", { expire: 0 });
  } catch (error) {
    if (transactionOpen) {
      try { await client.query("ROLLBACK"); } catch { /* Preserve the original failure. */ }
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function updateTeamAccount(input:{userId:string;name:string;email:string;phone:string;accountStatus:TeamAccount['accountStatus'];assignedZone:string;employmentStatus:string;actor:UserSession}):Promise<TeamAccount> {
  if(input.userId===input.actor.userId || !editableRoles[input.actor.role].length) throw new TeamAccountDeleteError('You cannot edit this account.',403);
  const client=await getDatabasePool().connect();
  try {
    await client.query('BEGIN');
    const {rows:[target]}=await client.query<{role_key:string;city_id:string|null}>(`SELECT r.role_key,u.city_id FROM team_members u JOIN roles r USING(role_id) WHERE u.team_id=$1 AND u.identity_type='login_account' AND u.deleted_at IS NULL FOR UPDATE OF u`,[input.userId]);
    if(!target) throw new TeamAccountDeleteError('This account was not found or has been removed.',404);
    const role=normalizeLoginRole(target.role_key);
    if(!role || !editableRoles[input.actor.role].includes(role as TeamRole) || (input.actor.role!=='super_admin'&&(!input.actor.cityId||target.city_id!==input.actor.cityId))) throw new TeamAccountDeleteError('You cannot edit this role or accounts outside your city.',403);
    if(role==='rider'&&!['Active','Inactive'].includes(input.employmentStatus)) throw new TeamAccountDeleteError('Choose a valid employment status.',400);
    await client.query(`UPDATE team_members SET full_name=$2,email=$3,phone=$4,account_status=$5 WHERE team_id=$1`,[input.userId,input.name,input.email,input.phone,input.accountStatus]);
    if(role==='rider') {
      const updated=await client.query("UPDATE riders SET assigned_zone='Citywide',employment_status=$2 WHERE team_id=$1",[input.userId,input.employmentStatus]);
      if(updated.rowCount!==1) throw new TeamAccountDeleteError('Rider profile is missing. Contact your administrator.',409);
      await client.query("UPDATE team_members SET branch_id = NULL, assigned_branch = NULL WHERE team_id = $1", [input.userId]);
      await client.query("DELETE FROM team_member_branch_assignments WHERE team_id = $1", [input.userId]);
      await client.query("DELETE FROM rider_area_assignments WHERE rider_id = (SELECT rider_id FROM riders WHERE team_id = $1)", [input.userId]);
    }
    await client.query('COMMIT');
  } catch(error) {await client.query('ROLLBACK');throw error;} finally {client.release();}
  revalidateTag('dashboard-db-records',{expire:0});
  const account=(await listTeamAccounts(input.actor)).find(account=>account.id===input.userId);
  if(!account) throw new Error('Saved account could not be loaded.');
  return account;
}

export async function isActiveLoginAccount(userId: string): Promise<boolean> {
  const result = await getDatabasePool().query(`
    SELECT 1 FROM team_members
    WHERE team_id = $1
      AND identity_type = 'login_account'
      AND account_status = 'active'
      AND deleted_at IS NULL
    LIMIT 1
  `, [userId]);
  return result.rowCount === 1;
}

export function isRetryableDatabaseLookupError(error: unknown): boolean {
  const retryableCodes = new Set(["ENOTFOUND", "EAI_AGAIN", "ECONNRESET", "ETIMEDOUT"]);
  const pending: unknown[] = [error];
  const visited = new Set<object>();
  while (pending.length) {
    const current = pending.pop();
    if (!current || typeof current !== "object" || visited.has(current)) continue;
    visited.add(current);
    const databaseError = current as { code?: unknown; cause?: unknown; errors?: unknown };
    if (typeof databaseError.code === "string" && retryableCodes.has(databaseError.code)) return true;
    if (databaseError.cause) pending.push(databaseError.cause);
    if (Array.isArray(databaseError.errors)) pending.push(...databaseError.errors);
  }
  return false;
}

export async function isCurrentLoginSession(session: UserSession): Promise<boolean> {
  let result: QueryResult<{ role_key: string; city_id: string | null }>;
  for (let attempt = 0; ; attempt += 1) {
    try {
      result = await getDatabasePool().query<{ role_key: string; city_id: string | null }>(`
        SELECT role.role_key, account.city_id
        FROM team_members account
        JOIN roles role USING (role_id)
        WHERE account.team_id = $1
          AND account.identity_type = 'login_account'
          AND account.account_status = 'active'
          AND account.deleted_at IS NULL
        LIMIT 1
      `, [session.userId]);
      break;
    } catch (error) {
      if (attempt >= 5 || !isRetryableDatabaseLookupError(error)) throw error;
      const delayMs = Math.min(250 * (2 ** attempt), 4000);
      await new Promise(resolve => setTimeout(resolve, delayMs));
    }
  }
  const account=result.rows[0];
  return Boolean(account && normalizeLoginRole(account.role_key)===session.role && account.city_id===session.cityId);
}
export async function createTeamAccount(input: {
  name: string; email: string; phone: string; passwordHash: string; role: TeamRole;
  cityId: string; accountStatus: TeamAccount["accountStatus"];
<<<<<<< HEAD
  assignedZone?: string; employmentStatus?: "Active" | "Inactive"; assignedAreaIds?: string[]; assignedAreaSlugs?: string[]; branchIds?: string[]; assignedBranchNames?: string[]; assignedByTeamId?: string;
}): Promise<TeamAccount> {
  const pool = getDatabasePool();
  const isRider = input.role === "rider";
=======
  assignedZone?: string; employmentStatus?: "Active" | "Inactive"; officerType?: RiderOfficerType; assignedAreaIds?: string[]; assignedAreaSlugs?: string[]; branchIds?: string[]; assignedBranchNames?: string[]; assignedByTeamId?: string;
}): Promise<TeamAccount> {
  const pool = getDatabasePool();
  const isRider = input.role === "rider" || input.role === "collection_officer" || input.role === "installation_officer";
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
  const branchIds = input.role === "city_manager" ? [...new Set(input.branchIds ?? [])] : [];
  const branchNames = input.assignedBranchNames ?? [];
  let effectiveAreaIds = input.role === "inquiry_officer" ? [...new Set(input.assignedAreaIds ?? [])] : [];
  const client = isRider || input.role === "city_manager" || input.role === "inquiry_officer" ? await pool.connect() : null;
  try {
    if (client) await client.query("BEGIN");
    const result = await (client ?? pool).query<QueryResultRow & {
      team_id: string; full_name: string; email: string; phone: string; role_key: TeamRole;
      city_id: string; city_name: string; branch_id: string | null; branch_name: string | null;
      account_status: TeamAccount["accountStatus"]; created_at: Date;
    }>(`
      INSERT INTO team_members (full_name, email, phone, city_id, role_id, identity_type, account_status, password_hash, assigned_branch, branch_id)
      VALUES ($1, $2, $3, $4,
        (SELECT role_id FROM roles WHERE role_key IN ($5::text, $8::text)
         ORDER BY CASE WHEN role_key = $5::text THEN 0 ELSE 1 END LIMIT 1),
        'login_account', $6, $7, $10, $9)
      RETURNING team_id, full_name, email, phone, city_id, account_status, created_at, branch_id,
        $5::VARCHAR AS role_key,
        (SELECT city_name FROM cities WHERE city_id = $4) AS city_name,
        (SELECT branch_name FROM branches WHERE branch_id = $9) AS branch_name
    `, [input.name, input.email.toLowerCase(), input.phone, input.cityId, isRider ? 'rider' : input.role, input.accountStatus, input.passwordHash,
      input.role === 'admin' ? 'city_admin' : input.role === 'city_manager' ? 'branch_admin' : input.role === 'inquiry_officer' ? 'inquiry_officer' : 'rider', branchIds[0] ?? null, branchNames[0] ?? null]);
    const account = result.rows[0];
    if (!account) throw new Error("Account could not be created. Check that the selected role and city exist.");
    if (input.role === "inquiry_officer" && input.assignedAreaSlugs?.length) {
      if (!client || !input.assignedByTeamId) throw new Error("City Admin context is required to activate directory areas.");
      const slugs = [...new Set(input.assignedAreaSlugs)];
      const refs = await client.query<{ area_slug: string; area_name: string }>(
        "SELECT area_slug, area_name FROM location_reference_areas WHERE city_id = $1 AND area_slug = ANY($2::text[])",
        [input.cityId, slugs],
      );
      if (refs.rowCount !== slugs.length) throw new Error("One or more selected directory areas are no longer available in this city.");
      for (const ref of refs.rows) {
        await client.query(`
          INSERT INTO managed_areas (city_id, area_name, created_by_team_id, reference_area_slug)
          VALUES ($1, $2, $3, $4)
          ON CONFLICT DO NOTHING
        `, [input.cityId, ref.area_name, input.assignedByTeamId, ref.area_slug]);
        const managed = await client.query<{ area_id: string }>(`
          SELECT area_id FROM managed_areas
          WHERE city_id = $1 AND status = 'active'
            AND (reference_area_slug = $2 OR LOWER(area_name) = LOWER($3))
          ORDER BY CASE WHEN reference_area_slug = $2 THEN 0 ELSE 1 END
          LIMIT 1
        `, [input.cityId, ref.area_slug, ref.area_name]);
        if (!managed.rows[0]) throw new Error("A selected directory area conflicts with an inactive or unavailable area. Review it in Area Management.");
        effectiveAreaIds.push(managed.rows[0].area_id);
      }
      effectiveAreaIds = [...new Set(effectiveAreaIds)];
    }
    if (branchIds.length) {
      if (branchIds.length !== branchNames.length || branchNames.some(name => name.length > 120) || !input.assignedByTeamId) {
        throw new Error("Choose a valid branch for this Branch Admin account.");
      }
      const assignments = await client!.query(`
        INSERT INTO team_member_branch_assignments (team_id, city_id, branch_id, assigned_by_team_id)
        SELECT $1, $2, branch_id, $3 FROM branches
          WHERE branch_id = ANY($4::varchar[]) AND city_id = $2::varchar
        ON CONFLICT (team_id, branch_id) DO NOTHING
      `, [account.team_id, input.cityId, input.assignedByTeamId, branchIds]);
      if (assignments.rowCount !== branchIds.length) throw new Error("Choose active branches in the account's city.");
    }
    if (isRider) {
      await client!.query(`
<<<<<<< HEAD
        INSERT INTO riders (team_id, employment_status, assigned_zone)
        VALUES ($1, $2, $3)
      `, [account.team_id, input.employmentStatus, 'Citywide']);
=======
        INSERT INTO riders (team_id, employment_status, assigned_zone, officer_type)
        VALUES ($1, $2, $3, $4)
      `, [account.team_id, input.employmentStatus, 'Citywide', input.officerType ?? (input.role === 'installation_officer' ? 'installation_officer' : 'collection_officer')]);
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
    }
    if (input.role === "inquiry_officer") {
      const areaIds = effectiveAreaIds;
      if (!areaIds.length) throw new Error("Assign at least one area to this Inquiry Officer.");
      const assignments = await client!.query(
        `INSERT INTO inquiry_area_assignments (team_id, area_id, city_id, assigned_by_team_id)
          SELECT $1, area_id, $2, $3 FROM managed_areas WHERE area_id = ANY($4::text[]) AND city_id = $2::varchar AND status = 'active'`,
        [account.team_id, input.cityId, input.assignedByTeamId, areaIds],
      );
      if (assignments.rowCount !== areaIds.length) throw new Error('One or more assigned areas are no longer active in this city.');
    }
    if (client) {
      await client.query("COMMIT");
    }
    revalidateTag("dashboard-db-records", { expire: 0 });
    return {
      id: account.team_id, name: account.full_name, email: account.email, phone: account.phone,
<<<<<<< HEAD
      role: getTeamRoleLabel(account.role_key), cityId: account.city_id, cityName: account.city_name,
=======
      role: getTeamRoleLabel(account.role_key, input.officerType ?? (input.role === 'installation_officer' ? 'installation_officer' : isRider ? 'collection_officer' : null)), cityId: account.city_id, cityName: account.city_name,
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
      branchId: isRider ? null : account.branch_id, branchName: isRider ? null : branchNames.join(", ") || null,
      zone: isRider ? "Citywide" : null,
      assignedAreaIds: effectiveAreaIds,
      assignedAreas: effectiveAreaIds.length ? (await pool.query<{ area_name: string }>('SELECT area_name FROM managed_areas WHERE area_id = ANY($1::text[]) ORDER BY area_name', [effectiveAreaIds])).rows.map(row => row.area_name) : [],
      accountStatus: account.account_status,
      employmentStatus: isRider ? input.employmentStatus ?? "Active" : null,
      createdAt: account.created_at?.toISOString() ?? null,
    };
  } catch (error) {
    if (client) await client.query("ROLLBACK");
    throw error;
  } finally {
    client?.release();
  }
}

type DatabaseAdmin = QueryResultRow & {
  team_id: string;
  full_name: string;
  email: string;
  password_hash?: string;
  created_at: Date | null;
  role_key: string;
  display_name: string;
};

function normalizeLoginRole(roleKey: string): AppRole | null {
  switch (roleKey) {
    case "super_admin":
    case "admin":
    case "city_manager":
    case "inquiry_officer":
    case "rider":
      return roleKey;
    case "city_admin":
      return "admin";
    case "branch_admin":
      return "city_manager";
    default:
      return null;
  }
}

export async function findLoginAccountByEmail(email: string): Promise<{
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  role: AppRole;
  cityId: string | null;
} | null> {
  const result = await getDatabasePool().query<DatabaseAdmin & {
    city_id: string | null;
    account_status: string;
    identity_type: string;
  }>(`
    SELECT u.team_id, u.full_name, u.email, u.password_hash, u.created_at,
           u.city_id, u.account_status, u.identity_type,
           r.role_key, r.display_name
    FROM team_members AS u
    JOIN roles AS r ON r.role_id = u.role_id
    WHERE LOWER(u.email) = $1
      AND u.identity_type = 'login_account'
      AND u.deleted_at IS NULL
    LIMIT 1
  `, [email.toLowerCase()]);

  const user = result.rows[0];
  if (!user || user.account_status !== "active" || !user.password_hash) return null;
  const role = normalizeLoginRole(user.role_key);
  if (!role) return null;

  return {
    id: user.team_id,
    email: user.email,
    name: user.full_name,
    passwordHash: user.password_hash,
    role,
    cityId: user.city_id,
  };
}
