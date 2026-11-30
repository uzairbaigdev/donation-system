import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import DashboardSkeleton from "@/components/dashboard/dashboard-skeleton";
import PageHeading from "@/components/dashboard/page-heading";
import InquiryRoutePlanner from "@/components/dashboard/inquiry-route-planner";
import { isCurrentLoginSession } from "@/lib/admin-accounts";
import { listInquiryPlannedRoutes, listInquiryRouteAreas } from "@/lib/inquiry-routes";
import { SESSION_COOKIE_NAME, verifyUserSession } from "@/lib/session";

export default function InquiryRoutePlannerPage() {
  return <Suspense fallback={<DashboardSkeleton />}><InquiryRoutePlannerContent /></Suspense>;
}

async function InquiryRoutePlannerContent() {
  await connection();
  const cookieStore = await cookies();
  const session = verifyUserSession(cookieStore.get(SESSION_COOKIE_NAME)?.value);
  if (!session || session.role !== "inquiry_officer" || !await isCurrentLoginSession(session)) redirect("/sign-in");
  if (!session.cityId) redirect("/sign-in");

  const [areas, routes] = await Promise.all([
    listInquiryRouteAreas(session.userId, session.cityId),
    listInquiryPlannedRoutes(session.userId, session.cityId),
  ]);

  return <div className="space-y-6">
    <PageHeading eyebrow="Inquiry Officer · Route operations" title="Route Planner" description="Select a Rider and ordered stops, generate Google Maps directions, and assign route tasks within your active areas." />
    <InquiryRoutePlanner areas={areas} initialRoutes={routes}/>
  </div>;
}
