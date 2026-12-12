import { randomBytes } from "node:crypto";
import { after } from "next/server";
import { revalidateTag } from "next/cache";
import { withApiErrors } from "@/lib/api-errors";
import { getDatabasePool } from "@/lib/db";
import { getActiveTeamBranch } from "@/lib/city-branches";
import { getOperationsSession, hasValidRequestOrigin } from "@/lib/operations-auth";
import { dispatchQueuedRiderPushes, enqueueRiderTaskPush } from "@/lib/rider-push-notifications";

const taskTypes = ["Scheduled Collection", "Box Verification", "Follow-up Visit"] as const;

async function handlePOST(request: Request) {
  const session = await getOperationsSession();
  if (!session) return Response.json({ error: "Sign in to assign a route." }, { status: 401 });
  if (!['inquiry_officer', 'city_manager'].includes(session.role) || !session.cityId) {
    return Response.json({ error: "Route assignment access is required." }, { status: 403 });
  }
  const isBranchAdmin = session.role === 'city_manager';
  if (!hasValidRequestOrigin(request)) return Response.json({ error: "Invalid request origin." }, { status: 403 });

  let input: unknown;
  try { input = await request.json(); } catch { return Response.json({ error: "Enter route details." }, { status: 400 }); }
  if (typeof input !== "object" || input === null) return Response.json({ error: "Enter route details." }, { status: 400 });
  const body = input as Record<string, unknown>;
  const areaId = typeof body.areaId === "string" ? body.areaId.trim() : "";
  const branchId = typeof body.branchId === "string" ? body.branchId.trim() : "";
  const riderId = typeof body.riderId === "string" ? body.riderId.trim() : "";
  const routeDate = typeof body.routeDate === "string" ? body.routeDate.trim() : "";
  const taskType = typeof body.taskType === "string" ? body.taskType : "";
  const notes = typeof body.notes === "string" ? body.notes.trim() : "";
  const boxIds = Array.isArray(body.boxIds) && body.boxIds.every((id): id is string => typeof id === "string")
    ? body.boxIds.map(id => id.trim())
    : [];
  const assignedBranch = isBranchAdmin ? await getActiveTeamBranch(session.userId, session.cityId) : null;

  if (!areaId || areaId.length > 20 || !branchId || branchId.length > 16 || !riderId || riderId.length > 16) {
    return Response.json({ error: "Choose an assigned area, branch, and active rider." }, { status: 400 });
  }
  if (isBranchAdmin && (!assignedBranch || branchId !== assignedBranch.branchId)) {
    return Response.json({ error: "You can only assign routes within your active branch." }, { status: 403 });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(routeDate) || Number.isNaN(Date.parse(`${routeDate}T00:00:00.000Z`)) || new Date(`${routeDate}T00:00:00.000Z`).toISOString().slice(0, 10) !== routeDate) {
    return Response.json({ error: "Choose a valid route date." }, { status: 400 });
  }
  if (!taskTypes.includes(taskType as typeof taskTypes[number])) {
    return Response.json({ error: "Choose a valid route activity." }, { status: 400 });
  }
  if (notes.length > 500) return Response.json({ error: "Route notes must be 500 characters or fewer." }, { status: 400 });
  if (!boxIds.length || boxIds.length > 100 || boxIds.some(id => !id || id.length > 16) || new Set(boxIds).size !== boxIds.length) {
    return Response.json({ error: "Select between 1 and 100 unique mapped stops." }, { status: 400 });
  }

  const client = await getDatabasePool().connect();
  let enqueueTaskId: string | null = null;
  try {
    await client.query("BEGIN");
    const areaBranch = isBranchAdmin
      ? await client.query(`
          SELECT area.area_id
          FROM managed_areas area
          JOIN branches branch ON branch.branch_id = $3 AND branch.city_id = area.city_id
            AND branch.status = 'active'
          WHERE area.area_id = $2 AND area.city_id = $1 AND area.status = 'active'
            AND (area.branch_id = branch.branch_id OR EXISTS (
              SELECT 1 FROM area_branch_assignments mapping
              WHERE mapping.area_id = area.area_id AND mapping.city_id = area.city_id
                AND mapping.branch_id = branch.branch_id
            ))
          FOR SHARE OF area, branch
        `, [session.cityId, areaId, branchId])
      : await client.query(`
          SELECT area.area_id
          FROM inquiry_area_assignments assignment
          JOIN managed_areas area ON area.area_id = assignment.area_id AND area.city_id = assignment.city_id
          JOIN branches branch ON branch.branch_id = $4 AND branch.city_id = assignment.city_id
            AND branch.status = 'active'
          WHERE assignment.team_id = $1 AND assignment.city_id = $2
            AND assignment.area_id = $3 AND area.status = 'active'
            AND (area.branch_id = branch.branch_id OR EXISTS (
              SELECT 1 FROM area_branch_assignments area_branch
              WHERE area_branch.area_id = area.area_id AND area_branch.city_id = area.city_id
                AND area_branch.branch_id = branch.branch_id
            ))
          FOR SHARE OF area, branch
        `, [session.userId, session.cityId, areaId, branchId]);
    if (!areaBranch.rowCount) {
      await client.query("ROLLBACK");
      return Response.json({ error: isBranchAdmin ? "This area is not assigned to your active branch." : "This branch is not under an active area assigned to you." }, { status: 403 });
    }

    const riderResult = await client.query<{ rider_id: string; team_id: string }>(`
      SELECT rider.rider_id, rider.team_id
      FROM riders rider
      JOIN team_members account ON account.team_id = rider.team_id
      JOIN roles role ON role.role_id = account.role_id AND role.role_key = 'rider'
      WHERE rider.rider_id = $1 AND rider.employment_status = 'Active'
        AND account.city_id = $2 AND account.account_status = 'active'
        AND account.deleted_at IS NULL AND account.identity_type = 'login_account'
        AND account.branch_id = $4
        AND EXISTS (SELECT 1 FROM rider_area_assignments assigned_area
          WHERE assigned_area.rider_id = rider.rider_id AND assigned_area.city_id = $2
            AND assigned_area.area_id = $3)
      FOR UPDATE OF rider
    `, [riderId, session.cityId, areaId, branchId]);
    if (!riderResult.rowCount) {
      await client.query("ROLLBACK");
      return Response.json({ error: "Choose an active Rider assigned to this branch and area." }, { status: 400 });
    }
    const rider = riderResult.rows[0];
    if (!rider) throw new Error("Rider lookup returned no rider.");

    const boxResult = await client.query<{ box_id: string }>(`
      SELECT box.box_id
      FROM donation_boxes box
      JOIN branch_box_assignments box_branch ON box_branch.box_id = box.box_id
        AND box_branch.city_id = box.city_id AND box_branch.branch_id = $4
      JOIN managed_areas area ON area.area_id = $3 AND area.city_id = box.city_id
        AND area.status = 'active' AND LOWER(TRIM(area.area_name)) = LOWER(TRIM(box.area))
      WHERE box.box_id = ANY($5::varchar[]) AND box.city_id = $2 AND box.box_status = 'Active'
        AND ($1::varchar IS NULL OR EXISTS (
          SELECT 1 FROM inquiry_area_assignments assignment
          WHERE assignment.area_id = area.area_id AND assignment.city_id = area.city_id
            AND assignment.team_id = $1
        ))
        AND box.latitude IS NOT NULL AND box.longitude IS NOT NULL
        AND (area.branch_id = box_branch.branch_id OR EXISTS (
          SELECT 1 FROM area_branch_assignments area_branch
          WHERE area_branch.area_id = area.area_id AND area_branch.city_id = area.city_id
            AND area_branch.branch_id = box_branch.branch_id
        ))
      FOR UPDATE OF box
    `, [isBranchAdmin ? null : session.userId, session.cityId, areaId, branchId, boxIds]);
    if (boxResult.rowCount !== boxIds.length || boxResult.rows.some(box => !boxIds.includes(box.box_id))) {
      await client.query("ROLLBACK");
      return Response.json({ error: "Every stop must be a mapped active box in your assigned area and selected branch." }, { status: 403 });
    }

    const conflicts = await client.query(`
      SELECT 1 FROM rider_tasks
      WHERE rider_id = $1 AND task_date = $2 AND box_id = ANY($3::varchar[])
        AND task_status IN ('Assigned', 'In Progress')
      LIMIT 1
    `, [riderId, routeDate, boxIds]);
    if (conflicts.rowCount) {
      await client.query("ROLLBACK");
      return Response.json({ error: "This rider already has an open task for one or more selected stops on that date." }, { status: 409 });
    }

    const routeResult = await client.query<{ route_id: string }>(`
      INSERT INTO rider_routes (city_id, area_id, branch_id, rider_id, route_date, route_notes, box_ids, planned_by_team_id)
      VALUES ($1, $2, $3, $4, $5, NULLIF($6, ''), $7::jsonb, $8)
      RETURNING route_id
    `, [session.cityId, areaId, branchId, riderId, routeDate, notes, JSON.stringify(boxIds), session.userId]);
    const routeId = routeResult.rows[0]?.route_id;
    if (!routeId) throw new Error("Route creation returned no route identifier.");

    const taskResult = await client.query<{ task_id: string; box_id: string }>(`
      INSERT INTO rider_tasks (
        rider_id, box_id, task_date, task_type, task_status, workflow_stage,
        workflow_events, route_id, route_stop_order
      )
      SELECT $1, stop.box_id, $3, $4, 'Assigned', 'assigned',
        jsonb_build_array(jsonb_build_object(
          'event', 'route_assigned', 'status', 'Assigned', 'actor_team_id', $5::text,
          'at', CURRENT_TIMESTAMP, 'route_id', $6::text, 'stop_order', stop.stop_order::int
        )), $6, stop.stop_order::smallint
      FROM unnest($2::varchar[]) WITH ORDINALITY AS stop(box_id, stop_order)
      ORDER BY stop.stop_order
      RETURNING task_id, box_id
    `, [riderId, boxIds, routeDate, taskType, session.userId, routeId]);
    for (const task of taskResult.rows) {
      enqueueTaskId = task.task_id;
      await enqueueRiderTaskPush(
        client,
        `assigned:${task.task_id}`,
        rider.team_id,
        task.task_id,
        "New task assigned",
        `${taskType} at box ${task.box_id} is scheduled for ${routeDate}.`,
      );
      enqueueTaskId = null;
    }
    await client.query(`
      INSERT INTO activity_audit_log (audit_id, entity_type, entity_id, action, actor_team_id, before_data, after_data)
      VALUES ($1, 'rider_route', $2, 'assigned', $3, NULL, $4::jsonb)
    `, [randomBytes(16).toString("hex"), routeId, session.userId, JSON.stringify({ areaId, branchId, riderId, routeDate, boxIds })]);

    await client.query("COMMIT");
    after(() => dispatchQueuedRiderPushes({ checkReceipts: false }));
    revalidateTag("dashboard-db-records", { expire: 0 });
    return Response.json({ routeId, assignedStops: boxIds.length }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    if (enqueueTaskId) {
      console.error("Could not enqueue Rider task push.", { taskId: enqueueTaskId, error });
      return Response.json({
        error: "Route assignment was cancelled because a Rider task notification could not be queued.",
      }, { status: 500 });
    }
    const databaseError = error as { code?: string; message?: string };
    console.error("Could not assign Rider route.", { code: databaseError.code, message: databaseError.message });
    if (databaseError.code === "42P01" || databaseError.code === "42703") {
      return Response.json({ error: "The route database schema is not installed. Apply the inquiry route planner migration, then retry." }, { status: 503 });
    }
    const developmentDetail = process.env.NODE_ENV === "development" && databaseError.message
      ? ` [${databaseError.code || "database error"}] ${databaseError.message}`
      : "";
    return Response.json({
      error: `The route could not be assigned.${developmentDetail}`,
    }, { status: 503 });
  } finally {
    client.release();
  }
}

export const POST = withApiErrors(handlePOST);
