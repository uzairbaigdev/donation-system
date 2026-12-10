import "server-only";

import { revalidateTag } from "next/cache";
import { getDatabasePool } from "@/lib/db";
import type { AppRole } from "@/lib/session";
import type { UserSession } from "@/lib/session";
import type { QueryResult, QueryResultRow } from "pg";
import { deletableRoles, editableRoles } from './permissions';

export type TeamRole = "admin" | "city_manager" | "inquiry_officer" | "rider";
export type TeamAccount = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: "City Admin" | "Branch Admin" | "Inquiry Officer" | "Rider";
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
export type TeamAreaOption = { area_id: string; city_id: string; area_name: string; branch_ids: string[] };

export async function listActiveTeamBranches(cityId?: string | null): Promise<TeamBranchOption[]> {
  const result = await getDatabasePool().query<TeamBranchOption>(
    `SELECT branch_id, city_id, branch_name FROM branches WHERE status = 'active' AND ($1::text IS NULL OR city_id = $1) ORDER BY branch_name`,
    [cityId ?? null],
  );
  return result.rows;
}

export async function listActiveAssignedBranchIds(teamId: string, cityId: string): Promise<string[]> {
  const result = await getDatabasePool().query<{ branch_id: string }>(`
    SELECT branch.branch_id
    FROM branches branch
    WHERE branch.city_id = $2 AND branch.status = 'active'
      AND (
        EXISTS (SELECT 1 FROM team_members member
          WHERE member.team_id = $1 AND member.city_id = $2 AND member.branch_id = branch.branch_id)
        OR EXISTS (SELECT 1 FROM team_member_branch_assignments assignment
          WHERE assignment.team_id = $1 AND assignment.city_id = $2 AND assignment.branch_id = branch.branch_id)
      )
    ORDER BY branch.branch_id
  `, [teamId, cityId]);
  return result.rows.map(row => row.branch_id);
}

export async function listActiveTeamAreas(cityId?: string | null, branchId?: string | null): Promise<TeamAreaOption[]> {
  const result = await getDatabasePool().query<TeamAreaOption>(
    `SELECT area.area_id, area.city_id, area.area_name,
       ARRAY(SELECT DISTINCT eligible.branch_id FROM (
         SELECT area.branch_id WHERE area.branch_id IS NOT NULL
         UNION ALL SELECT mapping.branch_id FROM area_branch_assignments mapping
           WHERE mapping.area_id = area.area_id AND mapping.city_id = area.city_id
       ) eligible ORDER BY eligible.branch_id) AS branch_ids
     FROM managed_areas area
     WHERE area.status = 'active' AND ($1::text IS NULL OR area.city_id = $1)
       AND ($2::text IS NULL OR area.branch_id = $2 OR EXISTS (
         SELECT 1 FROM area_branch_assignments mapping WHERE mapping.area_id = area.area_id
           AND mapping.city_id = area.city_id AND mapping.branch_id = $2
       ))
     ORDER BY area.area_name`,
    [cityId ?? null, branchId ?? null],
  );
  return result.rows;
}

function getTeamRoleLabel(role: TeamRole): TeamAccount["role"] {
  if (role === "admin") return "City Admin";
  if (role === "city_manager") return "Branch Admin";
  if (role === "inquiry_officer") return "Inquiry Officer";
  return "Rider";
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
    } else if (session.role === "city_manager") {
      filter += " AND r.role_key IN ('city_manager', 'branch_admin', 'inquiry_officer', 'rider') AND u.team_id <> $2";
      parameters.push(session.userId);
      const managerBranches = `(
        SELECT branch.branch_id FROM branches branch
        WHERE branch.city_id = $1 AND branch.status = 'active' AND (
          branch.branch_id = (SELECT manager.branch_id FROM team_members manager WHERE manager.team_id = $2 AND manager.city_id = $1)
          OR EXISTS (SELECT 1 FROM team_member_branch_assignments manager_assignment
            WHERE manager_assignment.team_id = $2 AND manager_assignment.city_id = $1
              AND manager_assignment.branch_id = branch.branch_id)
        )
      )`;
      filter += ` AND (
        (r.role_key = 'rider' AND (
          u.branch_id IN ${managerBranches}
          OR EXISTS (
            SELECT 1 FROM riders scoped_rider
            JOIN rider_area_assignments rider_area ON rider_area.rider_id = scoped_rider.rider_id
            JOIN managed_areas rider_managed_area ON rider_managed_area.area_id = rider_area.area_id
              AND rider_managed_area.city_id = rider_area.city_id
            WHERE scoped_rider.team_id = u.team_id AND (
              rider_managed_area.branch_id IN ${managerBranches}
              OR EXISTS (SELECT 1 FROM area_branch_assignments area_branch
                WHERE area_branch.area_id = rider_managed_area.area_id AND area_branch.city_id = rider_managed_area.city_id
                  AND area_branch.branch_id IN ${managerBranches})
            )
          )
        ))
        OR (r.role_key = 'inquiry_officer' AND EXISTS (
          SELECT 1 FROM inquiry_area_assignments inquiry_assignment
          JOIN managed_areas inquiry_area ON inquiry_area.area_id = inquiry_assignment.area_id
            AND inquiry_area.city_id = inquiry_assignment.city_id AND inquiry_area.status = 'active'
          WHERE inquiry_assignment.team_id = u.team_id AND inquiry_assignment.city_id = $1
            AND (inquiry_area.branch_id IN ${managerBranches}
              OR EXISTS (SELECT 1 FROM area_branch_assignments area_branch
                WHERE area_branch.area_id = inquiry_area.area_id AND area_branch.city_id = inquiry_area.city_id
                  AND area_branch.branch_id IN ${managerBranches}))
        ))
      )`;
    } else if (session.role === "inquiry_officer") {
      parameters.push(session.userId);
      const inquiryParam = `$${parameters.length}`;
      filter += ` AND (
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
    } else {
      filter += " AND r.role_key = 'rider'";
    }
  }
  const result = await getDatabasePool().query<QueryResultRow & {
    team_id: string; full_name: string; email: string; phone: string; role_key: TeamRole;
    city_id: string | null; city_name: string | null;
    branch_id: string | null; branch_name: string | null;
    account_status: TeamAccount["accountStatus"];
    employment_status: TeamAccount["employmentStatus"];
    assigned_area_ids: string[] | null; assigned_areas: string[] | null; created_at: Date | null;
  }>(`
    SELECT u.team_id, u.full_name, u.email, u.phone, u.account_status,
      CASE r.role_key WHEN 'city_admin' THEN 'admin' WHEN 'branch_admin' THEN 'city_manager' ELSE r.role_key END AS role_key, u.city_id, city.city_name,
      rider.employment_status, u.created_at,
      '{}'::text[] AS assigned_area_ids,
      '{}'::text[] AS assigned_areas
    FROM team_members u
    JOIN roles r ON r.role_id = u.role_id
    LEFT JOIN cities city ON city.city_id = u.city_id
    LEFT JOIN riders rider ON rider.team_id = u.team_id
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
    branchId: branchByTeam.get(row.team_id)?.branchId ?? null,
    branchName: branchByTeam.get(row.team_id)?.branchName ?? null,
    zone: null,
    assignedAreaIds: areasByTeam.get(row.team_id)?.ids ?? [],
    assignedAreas: areasByTeam.get(row.team_id)?.names ?? [],
    accountStatus: row.account_status,
    employmentStatus: row.employment_status, createdAt: row.created_at?.toISOString() ?? null,
  }));
}

async function inquiryOfficerSharesAssignedBranch(actor: UserSession, targetTeamId: string): Promise<boolean> {
  if (actor.role !== 'city_manager' || !actor.cityId) return false;
  const result = await getDatabasePool().query(`
    SELECT 1
    FROM inquiry_area_assignments target_assignment
    JOIN managed_areas target_area ON target_area.area_id = target_assignment.area_id
      AND target_area.city_id = target_assignment.city_id AND target_area.status = 'active'
    WHERE target_assignment.team_id = $3 AND target_assignment.city_id = $1
      AND EXISTS (
        SELECT 1 FROM branches branch
        WHERE branch.city_id = $1 AND branch.status = 'active'
          AND (branch.branch_id = (SELECT member.branch_id FROM team_members member WHERE member.team_id = $2 AND member.city_id = $1)
            OR EXISTS (SELECT 1 FROM team_member_branch_assignments manager_assignment
              WHERE manager_assignment.team_id = $2 AND manager_assignment.city_id = $1
                AND manager_assignment.branch_id = branch.branch_id))
          AND (target_area.branch_id = branch.branch_id OR EXISTS (
            SELECT 1 FROM area_branch_assignments area_branch
            WHERE area_branch.area_id = target_area.area_id AND area_branch.city_id = target_area.city_id
              AND area_branch.branch_id = branch.branch_id
          ))
      )
    LIMIT 1
  `, [actor.cityId, actor.userId, targetTeamId]);
  return result.rowCount === 1;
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
    if (input.actor.role === 'city_manager'
      && (targetRole !== 'inquiry_officer' || !await inquiryOfficerSharesAssignedBranch(input.actor, target.team_id))) {
      throw new TeamAccountDeleteError("You can only manage Inquiry Officers assigned to your branches.", 403);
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

export async function updateTeamAccount(input:{userId:string;name:string;email:string;phone:string;accountStatus:TeamAccount['accountStatus'];employmentStatus:string;riderBranchId?:string;riderAreaId?:string;actor:UserSession}):Promise<TeamAccount> {
  if(input.userId===input.actor.userId || !editableRoles[input.actor.role].length) throw new TeamAccountDeleteError('You cannot edit this account.',403);
  const client=await getDatabasePool().connect();
  try {
    await client.query('BEGIN');
    const {rows:[target]}=await client.query<{role_key:string;city_id:string|null}>(`SELECT r.role_key,u.city_id FROM team_members u JOIN roles r USING(role_id) WHERE u.team_id=$1 AND u.identity_type='login_account' AND u.deleted_at IS NULL FOR UPDATE OF u`,[input.userId]);
    if(!target) throw new TeamAccountDeleteError('This account was not found or has been removed.',404);
    const role=normalizeLoginRole(target.role_key);
    if(!role || !editableRoles[input.actor.role].includes(role as TeamRole) || (input.actor.role!=='super_admin'&&(!input.actor.cityId||target.city_id!==input.actor.cityId))) throw new TeamAccountDeleteError('You cannot edit this role or accounts outside your city.',403);
    if(input.actor.role==='city_manager' && (role!=='inquiry_officer'||!await inquiryOfficerSharesAssignedBranch(input.actor,input.userId))) throw new TeamAccountDeleteError('You can only manage Inquiry Officers assigned to your branches.',403);
    if(role==='rider'&&!['Active','Inactive'].includes(input.employmentStatus)) throw new TeamAccountDeleteError('Choose a valid employment status.',400);
    await client.query(`UPDATE team_members SET full_name=$2,email=$3,phone=$4,account_status=$5 WHERE team_id=$1`,[input.userId,input.name,input.email,input.phone,input.accountStatus]);
    if(role==='rider') {
      const updated=await client.query("UPDATE riders SET name=$2, employment_status=$3 WHERE team_id=$1",[input.userId,input.name,input.employmentStatus]);
      if(updated.rowCount!==1) throw new TeamAccountDeleteError('Rider profile is missing. Contact your administrator.',409);
      if(input.riderBranchId || input.riderAreaId) {
        if(input.actor.role!=='admin'||!input.riderBranchId||!input.riderAreaId) throw new TeamAccountDeleteError('Only a City Admin can assign a Rider to a branch and area.',403);
        const scope=await client.query<{area_name:string;branch_name:string}>(`SELECT area.area_name, branch.branch_name FROM branches branch
          JOIN managed_areas area ON area.city_id=branch.city_id AND area.area_id=$3 AND area.status='active'
          WHERE branch.branch_id=$1 AND branch.city_id=$2 AND branch.status='active'
            AND (area.branch_id=branch.branch_id OR EXISTS (SELECT 1 FROM area_branch_assignments mapping
              WHERE mapping.area_id=area.area_id AND mapping.city_id=area.city_id AND mapping.branch_id=branch.branch_id))`,[input.riderBranchId,target.city_id,input.riderAreaId]);
        if(!scope.rows[0]) throw new TeamAccountDeleteError('Choose an active area assigned to the selected branch in this city.',400);
        await client.query(`UPDATE team_members member SET branch_id=$2, assigned_branch=branch.branch_name
          FROM branches branch WHERE member.team_id=$1 AND branch.branch_id=$2 AND branch.city_id=member.city_id`,[input.userId,input.riderBranchId]);
        await client.query(`UPDATE riders SET assigned_area=$2, "assigned-branch"=$3 WHERE team_id=$1`,[input.userId,scope.rows[0].area_name,scope.rows[0].branch_name]);
        await client.query('DELETE FROM rider_area_assignments WHERE rider_id=(SELECT rider_id FROM riders WHERE team_id=$1)',[input.userId]);
        const assignment=await client.query(`INSERT INTO rider_area_assignments(rider_id,area_id,city_id,assigned_by_team_id)
          SELECT rider.rider_id,area.area_id,area.city_id,$3 FROM riders rider JOIN managed_areas area
            ON area.area_id=$2 AND area.city_id=$4 AND area.status='active' WHERE rider.team_id=$1`,[input.userId,input.riderAreaId,input.actor.userId,target.city_id]);
        if(assignment.rowCount!==1) throw new TeamAccountDeleteError('Could not save the Rider area assignment.',409);
      }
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
  employmentStatus?: "Active" | "Inactive"; assignedAreaIds?: string[]; assignedAreaSlugs?: string[]; branchIds?: string[]; assignedBranchNames?: string[]; riderBranchId?: string; riderAreaId?: string; assignedByTeamId?: string;
}): Promise<TeamAccount> {
  const pool = getDatabasePool();
  const isRider = input.role === "rider";
  const branchIds = input.role === "city_manager" ? [...new Set(input.branchIds ?? [])] : [];
  const branchNames = input.assignedBranchNames ?? [];
  let effectiveAreaIds = input.role === "inquiry_officer" ? [...new Set(input.assignedAreaIds ?? [])] : isRider && input.riderAreaId ? [input.riderAreaId] : [];
  const accountBranchId = isRider ? input.riderBranchId ?? null : branchIds[0] ?? null;
  const accountBranchName = isRider ? null : branchNames[0] ?? null;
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
      input.role === 'admin' ? 'city_admin' : input.role === 'city_manager' ? 'branch_admin' : input.role === 'inquiry_officer' ? 'inquiry_officer' : 'rider', accountBranchId, accountBranchName]);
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
        throw new Error("Choose valid branches for this City Manager account.");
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
      if (!client || !input.assignedByTeamId || !input.riderBranchId || !input.riderAreaId) {
        throw new Error("Choose an active branch and area for this Rider.");
      }
      const scope = await client.query<{area_name:string;branch_name:string}>(`
        SELECT area.area_name, branch.branch_name FROM branches branch
        JOIN managed_areas area ON area.city_id = branch.city_id AND area.area_id = $3
          AND area.status = 'active'
        WHERE branch.branch_id = $1 AND branch.city_id = $2 AND branch.status = 'active'
          AND (area.branch_id = branch.branch_id OR EXISTS (
            SELECT 1 FROM area_branch_assignments mapping
            WHERE mapping.area_id = area.area_id AND mapping.city_id = area.city_id
              AND mapping.branch_id = branch.branch_id
          ))
      `, [input.riderBranchId, input.cityId, input.riderAreaId]);
      if (scope.rowCount !== 1) throw new Error("Choose an active area assigned to the selected branch in this city.");
      await client!.query(`
        INSERT INTO riders (team_id, name, employment_status, assigned_area, "assigned-branch")
        VALUES ($1, $2, $3, $4, $5)
      `, [account.team_id, account.full_name, input.employmentStatus, scope.rows[0].area_name, scope.rows[0].branch_name]);
      const areaAssignment = await client.query(`
        INSERT INTO rider_area_assignments (rider_id, area_id, city_id, assigned_by_team_id)
        SELECT rider.rider_id, area.area_id, area.city_id, $3
        FROM riders rider JOIN managed_areas area ON area.area_id = $2 AND area.city_id = $4
          AND area.status = 'active'
        WHERE rider.team_id = $1
      `, [account.team_id, input.riderAreaId, input.assignedByTeamId, input.cityId]);
      if (areaAssignment.rowCount !== 1) throw new Error("Could not save the Rider's area assignment.");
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
      role: getTeamRoleLabel(account.role_key), cityId: account.city_id, cityName: account.city_name,
      branchId: account.branch_id, branchName: isRider ? account.branch_name : branchNames.join(", ") || null,
      zone: null,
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
