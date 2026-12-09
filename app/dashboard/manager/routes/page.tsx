import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import DashboardSkeleton from "@/components/dashboard/dashboard-skeleton";
import PageHeading from "@/components/dashboard/page-heading";
import InquiryRoutePlanner from "@/components/dashboard/inquiry-route-planner";
import { getActiveTeamBranch } from "@/lib/city-branches";
import { isCurrentLoginSession } from "@/lib/admin-accounts";
import { listBranchAdminRouteAreas, listInquiryPlannedRoutes } from "@/lib/inquiry-routes";
import { SESSION_COOKIE_NAME, verifyUserSession } from "@/lib/session";

export default function BranchAdminRoutePlannerPage({ searchParams }: { searchParams: Promise<{ riderId?: string; areaId?: string; branchId?: string }> }) {
  return <Suspense fallback={<DashboardSkeleton />}><BranchAdminRoutePlannerContent searchParams={searchParams} /></Suspense>;
}

async function BranchAdminRoutePlannerContent({ searchParams }: { searchParams: Promise<{ riderId?: string; areaId?: string; branchId?: string }> }) {
  await connection();
  const cookieStore = await cookies();
  const session = verifyUserSession(cookieStore.get(SESSION_COOKIE_NAME)?.value);
  if (!session || session.role !== "city_manager" || !await isCurrentLoginSession(session) || !session.cityId) redirect("/sign-in");

  const branch = await getActiveTeamBranch(session.userId, session.cityId);
  if (!branch) redirect("/dashboard/manager/riders");
  const params = await searchParams;
  const riderId = typeof params.riderId === "string" ? params.riderId.trim() : "";
  const areaId = typeof params.areaId === "string" ? params.areaId.trim() : "";
  const branchId = typeof params.branchId === "string" ? params.branchId.trim() : "";
  if (!riderId || !areaId || branchId !== branch.branchId) redirect("/dashboard/manager/riders");
  const [areas, routes] = await Promise.all([
    listBranchAdminRouteAreas(session.cityId, branch.branchId),
    listInquiryPlannedRoutes(session.userId, session.cityId),
  ]);

  return <div className="space-y-6">
    <PageHeading eyebrow={`Branch Admin · ${branch.branchName}`} title="Route Planner" description="Choose active stops, arrange their order, preview directions, and assign route-linked tasks to Riders in your branch." />
    <InquiryRoutePlanner areas={areas} initialRoutes={routes} allowDemoPreview={false} teamPath="/dashboard/manager/team" initialRiderId={riderId} initialAreaId={areaId} initialBranchId={branchId} hideRiderSelector />
  </div>;
}
