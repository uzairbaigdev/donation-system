import { randomBytes } from "node:crypto";
import { withApiErrors } from "@/lib/api-errors";
import { getDatabasePool } from "@/lib/db";
import { getOperationsSession, hasValidRequestOrigin } from "@/lib/operations-auth";

async function handlePOST(request: Request) {
  const session = await getOperationsSession();
  if (!session) return Response.json({ error: "Sign in to record branch costs." }, { status: 401 });
  if (session.role !== "super_admin") return Response.json({ error: "Super Admin access is required." }, { status: 403 });
  if (!hasValidRequestOrigin(request)) return Response.json({ error: "Invalid request origin." }, { status: 403 });

  let input: unknown;
  try { input = await request.json(); } catch { return Response.json({ error: "Enter branch cost details." }, { status: 400 }); }
  if (!input || typeof input !== "object" || Array.isArray(input)) return Response.json({ error: "Enter branch cost details." }, { status: 400 });
  const body = input as Record<string, unknown>;
  const branchId = typeof body.branchId === "string" ? body.branchId.trim() : "";
  const month = typeof body.month === "string" ? body.month.trim() : "";
  const category = typeof body.category === "string" ? body.category.trim() : "";
  const amount = typeof body.amount === "string" ? body.amount.trim() : "";
  const notes = typeof body.notes === "string" ? body.notes.trim() : "";

  if (!branchId || branchId.length > 16) return Response.json({ error: "Choose a valid branch." }, { status: 400 });
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return Response.json({ error: "Choose a valid cost month." }, { status: 400 });
  if (category.length < 2 || category.length > 80) return Response.json({ error: "Cost category must be between 2 and 80 characters." }, { status: 400 });
  if (!/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/.test(amount) || Number(amount) <= 0) {
    return Response.json({ error: "Enter a positive amount with up to 12 digits and 2 decimal places." }, { status: 400 });
  }
  if (notes.length > 2000) return Response.json({ error: "Notes must be 2,000 characters or fewer." }, { status: 400 });

  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");
    const result = await client.query<{ cost_record_id: string; city_id: string }>(`
    INSERT INTO branch_operational_costs (city_id, branch_id, month, cost_category, cost_amount_pkr, notes, recorded_by_team_id)
    SELECT branch.city_id, branch.branch_id, $2, $3, $4::numeric, NULLIF($5, ''), $6
    FROM branches branch
    WHERE branch.branch_id = $1 AND branch.status = 'active'
    RETURNING cost_record_id, city_id
    `, [branchId, month, category, amount, notes, session.userId]);
    if (!result.rowCount) {
      await client.query("ROLLBACK");
      return Response.json({ error: "Choose an active branch." }, { status: 400 });
    }
    const cost = result.rows[0];
    await client.query(`
      INSERT INTO activity_audit_log (audit_id, entity_type, entity_id, action, actor_team_id, before_data, after_data)
      VALUES ($1, 'branch_operational_cost', $2, 'recorded', $3, NULL, $4::jsonb)
    `, [randomBytes(16).toString("hex"), cost.cost_record_id, session.userId, JSON.stringify({ branchId, cityId: cost.city_id, month, category, amount, notes: notes || null })]);
    await client.query("COMMIT");
    return Response.json({ costRecordId: cost.cost_record_id }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error("Could not record Super Admin branch operating cost.", error);
    return Response.json({ error: "The branch cost could not be saved." }, { status: 503 });
  } finally {
    client.release();
  }
}

export const POST = withApiErrors(handlePOST);
