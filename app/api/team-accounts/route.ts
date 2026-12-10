import { withApiErrors } from '@/lib/api-errors';
import { createTeamAccount, updateTeamAccount, isCurrentLoginSession, listActiveAssignedBranchIds, listTeamAccounts, softDeleteTeamAccount, TeamAccountDeleteError, type TeamRole } from "@/lib/admin-accounts";
import { hashPassword } from "@/lib/auth";
import { SESSION_COOKIE_NAME, verifyUserSession } from "@/lib/session";
import { getDatabasePool } from "@/lib/db";
import { hasValidRequestOrigin } from "@/lib/operations-auth";
import { cookies } from "next/headers";
import { creatableRoles, deletableRoles, editableRoles } from '@/lib/permissions';

const allowedRoles = creatableRoles;

async function getSession() {
  const cookieStore = await cookies();
  const session = verifyUserSession(cookieStore.get(SESSION_COOKIE_NAME)?.value);
  if (!session || !await isCurrentLoginSession(session)) return null;
  return session;
}

async function handleDELETE(request: Request) {
  const session = await getSession();
  if (!session || !deletableRoles[session.role].length) {
    return Response.json({ error: "Team management access is required." }, { status: 403 });
  }
  if (!hasValidRequestOrigin(request)) {
    return Response.json({ error: "Invalid request origin." }, { status: 403 });
  }
  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return Response.json({ error: "Confirm the account you want to delete." }, { status: 400 });
  }
  if (typeof input !== "object" || input === null || !("userId" in input) || typeof input.userId !== "string" || !("confirmedEmail" in input) || typeof input.confirmedEmail !== "string") {
    return Response.json({ error: "Enter the account ID and confirm its email address." }, { status: 400 });
  }
  try {
    await softDeleteTeamAccount({ userId: input.userId, confirmedEmail: input.confirmedEmail, actor: session });
    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof TeamAccountDeleteError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    console.error("Could not delete team account.", error);
    return Response.json({ error: "Could not delete this account. Check the server logs." }, { status: 503 });
  }
}

async function handleGET() {
  const session = await getSession();
  if (!session || !allowedRoles[session.role].length) {
    return Response.json({ error: "Team management access is required." }, { status: 403 });
  }
  try {
    const accounts = await listTeamAccounts(session);
    return Response.json({ accounts }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("Could not list team accounts.", error);
    return Response.json({ error: "Team accounts are temporarily unavailable." }, { status: 503 });
  }
}

async function handlePOST(request: Request) {
  const session = await getSession();
  if (!session || !allowedRoles[session.role].length) {
    return Response.json({ error: "Team management access is required." }, { status: 403 });
  }
  if (!hasValidRequestOrigin(request)) {
    return Response.json({ error: "Invalid request origin." }, { status: 403 });
  }

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }
  if (typeof input !== "object" || input === null) {
    return Response.json({ error: "Enter the account details." }, { status: 400 });
  }
  const body = input as Record<string, unknown>;
  const { name, email, phone, password, role, cityId: requestedCity, accountStatus, employmentStatus } = body;
  if (typeof name !== "string" || typeof email !== "string" || typeof phone !== "string" || typeof password !== "string" || typeof role !== "string") {
    return Response.json({ error: "Enter the name, phone, email, password, and role." }, { status: 400 });
  }
  if (!allowedRoles[session.role].includes(role as TeamRole)) {
    return Response.json({ error: "You are not allowed to create this role." }, { status: 403 });
  }
  const cleanName = name.trim();
  const cleanEmail = email.trim().toLowerCase();
  const cleanPhone = phone.trim();
  if (cleanName.length < 2 || cleanName.length > 120) {
    return Response.json({ error: "Name must be between 2 and 120 characters." }, { status: 400 });
  }
  if (cleanEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return Response.json({ error: "Enter a valid email address." }, { status: 400 });
  }
  const phoneDigits = cleanPhone.replace(/\D/g, "");
  if (cleanPhone.length > 32 || !/^\+?[\d\s().-]{6,31}$/.test(cleanPhone) || phoneDigits.length < 7 || phoneDigits.length > 15) {
    return Response.json({ error: "Enter a valid phone number (7–15 digits)." }, { status: 400 });
  }
  if (password.length < 12 || password.length > 1024) {
    return Response.json({ error: "Passwords must be between 12 and 1024 characters." }, { status: 400 });
  }
  const cityId = session.role === "super_admin"
    ? (typeof requestedCity === "string" ? requestedCity.trim() : "")
    : session.cityId ?? "";
  if (!cityId) return Response.json({ error: "Select or assign a city before creating this account." }, { status: 400 });
  const cityExists = await getDatabasePool().query("SELECT 1 FROM cities WHERE city_id = $1", [cityId]);
  if (cityExists.rowCount === 0) return Response.json({ error: "Choose a valid city." }, { status: 400 });
  if (typeof accountStatus !== "string" || !["active", "inactive", "suspended"].includes(accountStatus)) {
    return Response.json({ error: "Choose a valid account status." }, { status: 400 });
  }
  if ("branchIds" in body && (!Array.isArray(body.branchIds) || !body.branchIds.every(id => typeof id === "string"))) {
    return Response.json({ error: "Choose valid branch assignments." }, { status: 400 });
  }
  const branchIds = Array.isArray(body.branchIds)
    ? [...new Set(body.branchIds.map(id => String(id).trim()).filter(Boolean))]
    : [];
  const isFieldOfficer = role === "rider";
  const isInquiryOfficer = role === "inquiry_officer";
  const needsBranchAssignment = role === "city_manager";
  const riderBranchId = typeof body.riderBranchId === "string" ? body.riderBranchId.trim() : "";
  const riderAreaId = typeof body.riderAreaId === "string" ? body.riderAreaId.trim() : "";
  if (isFieldOfficer && session.role !== "admin") return Response.json({ error: "Only City Admins can create Riders." }, { status: 403 });
  if (isFieldOfficer && (!riderBranchId || riderBranchId.length > 16 || !riderAreaId || riderAreaId.length > 20)) {
    return Response.json({ error: "Choose one branch and one area for this Rider." }, { status: 400 });
  }
  if (!needsBranchAssignment && branchIds.length) return Response.json({ error: "Riders are assigned to a city and do not require a branch assignment." }, { status: 400 });
  if (needsBranchAssignment && branchIds.length === 0) return Response.json({ error: "Choose at least one active branch." }, { status: 400 });
  let assignedBranchNames: string[] = [];
  if (branchIds.length) {
    if (branchIds.some(id => id.length > 40)) return Response.json({ error: "Choose valid branch assignments." }, { status: 400 });
    const branchResult = await getDatabasePool().query<{ branch_id: string; branch_name: string }>(
      `SELECT branch.branch_id, branch.branch_name FROM branches branch
       WHERE branch.branch_id = ANY($1::varchar[]) AND branch.city_id = $2 AND branch.status = 'active'
         AND ($3::text IS NULL OR EXISTS (
           SELECT 1 FROM inquiry_area_assignments assignment
           JOIN managed_areas area ON area.area_id = assignment.area_id AND area.city_id = assignment.city_id
           WHERE assignment.team_id = $3 AND assignment.city_id = $2 AND area.status = 'active'
             AND (area.branch_id IS NULL OR area.branch_id = branch.branch_id OR EXISTS (
               SELECT 1 FROM area_branch_assignments area_branch
               WHERE area_branch.area_id = area.area_id AND area_branch.city_id = area.city_id
                 AND area_branch.branch_id = branch.branch_id
             ))
         ))`,
      [branchIds, cityId, session.role === "inquiry_officer" ? session.userId : null],
    );
    if (branchResult.rowCount !== branchIds.length) return Response.json({ error: "Choose active branches in your assigned city." }, { status: 400 });
    assignedBranchNames = branchIds.map(id => branchResult.rows.find(branch => branch.branch_id === id)!.branch_name);
    if (assignedBranchNames.some(name => name.length > 120)) return Response.json({ error: "A selected branch name is too long to save." }, { status: 400 });
  }
  if (isFieldOfficer) {
    const scope = await getDatabasePool().query(`
      SELECT 1 FROM branches branch
      JOIN managed_areas area ON area.city_id = branch.city_id AND area.area_id = $3
        AND area.status = 'active'
      WHERE branch.branch_id = $1 AND branch.city_id = $2 AND branch.status = 'active'
        AND (area.branch_id = branch.branch_id OR EXISTS (
          SELECT 1 FROM area_branch_assignments mapping
          WHERE mapping.area_id = area.area_id AND mapping.city_id = area.city_id
            AND mapping.branch_id = branch.branch_id
        ))
    `, [riderBranchId, cityId, riderAreaId]);
    if (!scope.rowCount) return Response.json({ error: "Choose an active area assigned to the selected branch in your city." }, { status: 400 });
  }
  if (isFieldOfficer && !["Active", "Inactive"].includes(String(employmentStatus))) {
    return Response.json({ error: "Choose Active or Inactive employment status for this Rider." }, { status: 400 });
  }
  if ("assignedAreaIds" in body && (!Array.isArray(body.assignedAreaIds) || !body.assignedAreaIds.every(id => typeof id === "string"))) {
    return Response.json({ error: "Choose valid area assignments." }, { status: 400 });
  }
  const assignedAreaIds = Array.isArray(body.assignedAreaIds)
    ? [...new Set(body.assignedAreaIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0).map(id => id.trim()))]
    : [];
  if ("assignedAreaSlugs" in body && (!Array.isArray(body.assignedAreaSlugs) || !body.assignedAreaSlugs.every(slug => typeof slug === "string"))) {
    return Response.json({ error: "Choose valid directory area assignments." }, { status: 400 });
  }
  const assignedAreaSlugs = Array.isArray(body.assignedAreaSlugs)
    ? [...new Set(body.assignedAreaSlugs.filter((slug): slug is string => typeof slug === "string" && slug.trim().length > 0).map(slug => slug.trim()))]
    : [];
  const allowsAreaAssignment = isInquiryOfficer;
  if (!allowsAreaAssignment && (assignedAreaIds.length || assignedAreaSlugs.length)) return Response.json({ error: "Riders are assigned to a city and do not require area assignments." }, { status: 400 });
  if (isInquiryOfficer && !assignedAreaIds.length && !assignedAreaSlugs.length) return Response.json({ error: "Assign at least one area to this Inquiry Officer." }, { status: 400 });
  if (assignedAreaSlugs.length && (!isInquiryOfficer || session.role !== "admin")) return Response.json({ error: "Only a City Admin can activate directory areas for an Inquiry Officer." }, { status: 403 });
  if (allowsAreaAssignment && assignedAreaIds.length) {
    const managerBranchIds = session.role === 'city_manager'
      ? await listActiveAssignedBranchIds(session.userId, cityId)
      : undefined;
    const areaCheck = await getDatabasePool().query<{ area_id: string }>(
      `SELECT area.area_id FROM managed_areas area WHERE area.city_id = $1 AND area.status = 'active'
       AND area.area_id = ANY($2::text[])
       AND ($3::boolean OR area.branch_id = ANY($4::varchar[]) OR EXISTS (
         SELECT 1 FROM area_branch_assignments mapping
         WHERE mapping.area_id = area.area_id AND mapping.city_id = area.city_id
           AND mapping.branch_id = ANY($4::varchar[])
       ))`,
      [cityId, assignedAreaIds, session.role !== 'city_manager', managerBranchIds ?? []],
    );
    if (areaCheck.rowCount !== assignedAreaIds.length) return Response.json({ error: session.role === 'city_manager' ? "Choose active areas served by your assigned branches." : "Choose active areas within your assigned city." }, { status: 400 });
  }
  if (assignedAreaSlugs.length) {
    const referenceCheck = await getDatabasePool().query<{ area_slug: string }>(
      "SELECT area_slug FROM location_reference_areas WHERE city_id = $1 AND area_slug = ANY($2::text[])",
      [cityId, assignedAreaSlugs],
    );
    if (referenceCheck.rowCount !== assignedAreaSlugs.length) return Response.json({ error: "Choose directory areas that belong to your assigned city." }, { status: 400 });
  }

  try {
    const passwordHash = await hashPassword(password);
    const account = await createTeamAccount({
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      passwordHash,
      role: role as TeamRole,
      cityId,
      accountStatus: accountStatus as "active" | "inactive" | "suspended",
      employmentStatus: isFieldOfficer ? employmentStatus as "Active" | "Inactive" : undefined,
      assignedAreaIds: allowsAreaAssignment ? assignedAreaIds : undefined,
      assignedAreaSlugs: isInquiryOfficer ? assignedAreaSlugs : undefined,
      branchIds,
      assignedBranchNames,
      riderBranchId: isFieldOfficer ? riderBranchId : undefined,
      riderAreaId: isFieldOfficer ? riderAreaId : undefined,
      assignedByTeamId: session.userId,
    });
    return Response.json({ account }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
      return Response.json({ error: "An account with this email already exists." }, { status: 409 });
    }
    console.error("Could not create team account.", error);
    return Response.json({ error: "Could not save the account. Check the server logs." }, { status: 503 });
  }
}

export const DELETE = withApiErrors(handleDELETE);
export const PATCH = withApiErrors(async(request:Request)=>{
  const session=await getSession();
  if(!session||!editableRoles[session.role].length) return Response.json({error:'Team management access is required.'},{status:403});
  if(!hasValidRequestOrigin(request)) return Response.json({error:'Invalid request origin.'},{status:403});
  let body:Record<string,unknown>;
  try {const input=await request.json();if(!input||typeof input!=='object'||Array.isArray(input)) throw new Error();body=input;} catch {return Response.json({error:'Enter valid account details.'},{status:400});}
  const text=(key:string)=>typeof body[key]==='string'?(body[key] as string).trim():'';
  const userId=text('userId'),name=text('name'),email=text('email').toLowerCase(),phone=text('phone'),accountStatus=text('accountStatus');
  if(!userId||name.length<2||name.length>120||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||phone.length>32||!/^\+?[\d\s().-]{6,31}$/.test(phone)||phone.replace(/\D/g,'').length<7||phone.replace(/\D/g,'').length>15||!['active','inactive','suspended'].includes(accountStatus)) return Response.json({error:'Enter a valid name, email, phone (7–15 digits), and account status.'},{status:400});
  if(['role','cityId','password','passwordHash'].some(key=>key in body)) return Response.json({error:'Role, city and password cannot be changed through this form.'},{status:400});
  const hasRiderAssignment = 'riderBranchId' in body || 'riderAreaId' in body;
  const riderBranchId=text('riderBranchId'),riderAreaId=text('riderAreaId');
  if(hasRiderAssignment&&(session.role!=='admin'||!riderBranchId||riderBranchId.length>40||!riderAreaId||riderAreaId.length>20)) return Response.json({error:'Choose one active branch and area. Only City Admins can change Rider assignments.'},{status:403});
  try {
    const account=await updateTeamAccount({userId,name,email,phone,accountStatus:accountStatus as 'active'|'inactive'|'suspended',employmentStatus:text('employmentStatus'),riderBranchId:hasRiderAssignment?riderBranchId:undefined,riderAreaId:hasRiderAssignment?riderAreaId:undefined,actor:session});
    return Response.json({account},{headers:{'Cache-Control':'no-store'}});
  }catch(error){
    if(error instanceof TeamAccountDeleteError) return Response.json({error:error.message},{status:error.status});
    if(typeof error==='object'&&error!==null&&'code' in error&&error.code==='23505') return Response.json({error:'An account with this email already exists.'},{status:409});
    throw error;
  }
});
export const GET = withApiErrors(handleGET);
export const POST = withApiErrors(handlePOST);
