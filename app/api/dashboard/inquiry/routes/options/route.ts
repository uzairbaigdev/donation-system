import { withApiErrors } from "@/lib/api-errors";
import { getOperationsSession } from "@/lib/operations-auth";
import { getInquiryRouteOptions } from "@/lib/inquiry-routes";

async function handleGET(request: Request) {
  const session = await getOperationsSession();
  if (!session) return Response.json({ error: "Sign in to plan a route." }, { status: 401 });
  if (session.role !== "inquiry_officer" || !session.cityId) {
    return Response.json({ error: "Only Inquiry Officers can use this route planner." }, { status: 403 });
  }

  const url = new URL(request.url);
  const areaId = url.searchParams.get("areaId")?.trim() ?? "";
  const branchId = url.searchParams.get("branchId")?.trim() || null;
  if (!areaId || areaId.length > 20 || (branchId && branchId.length > 16)) {
    return Response.json({ error: "Choose a valid assigned area and branch." }, { status: 400 });
  }

  const options = await getInquiryRouteOptions(session.userId, session.cityId, areaId, branchId);
  if (!options) return Response.json({ error: "That area or branch is not assigned to your account." }, { status: 403 });
  return Response.json(options, { headers: { "Cache-Control": "no-store" } });
}

export const GET = withApiErrors(handleGET);
