import { withApiErrors } from "@/lib/api-errors";
import { getDatabasePool } from "@/lib/db";
import { getOperationsSession, hasValidRequestOrigin } from "@/lib/operations-auth";

const severities = ["low", "medium", "high", "critical"] as const;

async function handlePOST(request: Request) {
  const session = await getOperationsSession();
  if (!session) return Response.json({ error: "Sign in to add a box alert." }, { status: 401 });
  if (session.role !== "inquiry_officer" || !session.cityId) {
    return Response.json({ error: "Only Inquiry Officers can add alerts to donation boxes." }, { status: 403 });
  }
  if (!hasValidRequestOrigin(request)) return Response.json({ error: "Invalid request origin." }, { status: 403 });

  let input: unknown;
  try { input = await request.json(); } catch { return Response.json({ error: "Enter the alert details." }, { status: 400 }); }
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return Response.json({ error: "Enter the alert details." }, { status: 400 });
  }

  const body = input as Record<string, unknown>;
  const boxId = typeof body.boxId === "string" ? body.boxId.trim() : "";
  const severity = typeof body.severity === "string" ? body.severity.trim().toLowerCase() : "";
  const alertType = typeof body.alertType === "string" ? body.alertType.trim() : "";
  const alertMessage = typeof body.alertMessage === "string" ? body.alertMessage.trim() : "";
  if (!boxId || boxId.length > 16) return Response.json({ error: "Choose a valid donation box." }, { status: 400 });
  if (!severities.includes(severity as typeof severities[number])) return Response.json({ error: "Choose a valid alert severity." }, { status: 400 });
  if (alertType.length < 2 || alertType.length > 80) return Response.json({ error: "Alert type must be between 2 and 80 characters." }, { status: 400 });
  if (alertMessage.length < 5 || alertMessage.length > 2000) return Response.json({ error: "Describe the issue in 5 to 2,000 characters." }, { status: 400 });

  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");
    const box = await client.query(`
      SELECT box.box_id
      FROM inquiry_area_assignments assignment
      JOIN managed_areas area ON area.area_id = assignment.area_id
        AND area.city_id = assignment.city_id AND area.status = 'active'
      JOIN donation_boxes box ON box.city_id = area.city_id
        AND LOWER(TRIM(box.area)) = LOWER(TRIM(area.area_name))
      WHERE assignment.team_id = $1 AND assignment.city_id = $2 AND box.box_id = $3
      FOR SHARE OF assignment, area, box
    `, [session.userId, session.cityId, boxId]);
    if (!box.rowCount) {
      await client.query("ROLLBACK");
      return Response.json({ error: "You can add alerts only to boxes in your active assigned areas." }, { status: 403 });
    }

    const result = await client.query<{ flag_id: string; created_at: Date }>(`
      INSERT INTO box_attention_flags (box_id, city_id, severity, alert_type, alert_message, flagged_by_team_id)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING flag_id::text, created_at
    `, [boxId, session.cityId, severity, alertType, alertMessage, session.userId]);
    const alert = result.rows[0];
    if (!alert) throw new Error("The box alert could not be saved.");

    await client.query("COMMIT");
    return Response.json({ alert: { flagId: alert.flag_id, createdAt: alert.created_at.toISOString() } }, {
      status: 201,
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error("Could not create Inquiry Officer box alert.", error);
    return Response.json({ error: "The box alert could not be saved." }, { status: 503 });
  } finally {
    client.release();
  }
}

export const POST = withApiErrors(handlePOST);
