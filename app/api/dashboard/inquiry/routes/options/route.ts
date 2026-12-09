import { withApiErrors } from "@/lib/api-errors";
import { getOperationsSession } from "@/lib/operations-auth";
import { getActiveTeamBranch } from "@/lib/city-branches";
import { getBranchAdminRouteOptions, getInquiryRouteOptions } from "@/lib/inquiry-routes";

type RouteOptions = NonNullable<Awaited<ReturnType<typeof getInquiryRouteOptions>>>;

async function handleGET(request: Request) {
  const session = await getOperationsSession();
  if (!session) return Response.json({ error: "Sign in to plan a route." }, { status: 401 });
  if (!['inquiry_officer', 'city_manager'].includes(session.role) || !session.cityId) {
    return Response.json({ error: "Route Planner access is required." }, { status: 403 });
  }

  const url = new URL(request.url);
  const areaId = url.searchParams.get("areaId")?.trim() ?? "";
  const branchId = url.searchParams.get("branchId")?.trim() || null;
  if (!areaId || areaId.length > 20 || (branchId && branchId.length > 16)) {
    return Response.json({ error: "Choose a valid assigned area and branch." }, { status: 400 });
  }

  let options: RouteOptions | null;
  if (session.role === 'city_manager') {
    const assignedBranch = await getActiveTeamBranch(session.userId, session.cityId);
    if (!assignedBranch) return Response.json({ error: "An active branch assignment is required." }, { status: 403 });
    if (branchId && branchId !== assignedBranch.branchId) return Response.json({ error: "You can only plan routes for your assigned branch." }, { status: 403 });
    options = await getBranchAdminRouteOptions(session.cityId, areaId, assignedBranch.branchId);
  } else {
    options = await getInquiryRouteOptions(session.userId, session.cityId, areaId, branchId);
  }
  if (!options) return Response.json({ error: "That area or branch is not assigned to your account." }, { status: 403 });
  return Response.json(options, { headers: { "Cache-Control": "no-store" } });
}

export const GET = withApiErrors(handleGET);
