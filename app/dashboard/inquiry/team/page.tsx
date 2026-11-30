import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import PageHeading from "@/components/dashboard/page-heading";
import TeamAccountManagement from "@/components/dashboard/team-account-management";
import InquiryBranchCreation from "@/components/dashboard/inquiry-branch-creation";
import { getDatabasePool } from "@/lib/db";
import { isCurrentLoginSession, listTeamAccounts } from "@/lib/admin-accounts";
import { listInquiryManagedAreas, listInquiryManagedBranches } from "@/lib/inquiry-dashboard";
import { SESSION_COOKIE_NAME, verifyUserSession } from "@/lib/session";

export default async function InquiryTeamPage() {
  await connection();
  const cookieStore = await cookies();
  const session = verifyUserSession(cookieStore.get(SESSION_COOKIE_NAME)?.value);
  if (!session || session.role !== "inquiry_officer" || !await isCurrentLoginSession(session)) redirect("/sign-in");
  if (!session.cityId) redirect("/sign-in");

  const [accounts, branches, areas, city] = await Promise.all([
    listTeamAccounts(session),
    listInquiryManagedBranches(session.userId, session.cityId),
    listInquiryManagedAreas(session.userId, session.cityId),
    getDatabasePool().query<{ city_name: string }>("SELECT city_name FROM cities WHERE city_id = $1", [session.cityId]),
  ]);
  const cityName = city.rows[0]?.city_name ?? "Assigned city";

  return <div className="space-y-6">
    <PageHeading eyebrow="Inquiry Officer · Team" title="Branch and Rider Accounts" description="Create team accounts for branches within your assigned areas." />
    <div className="rounded-xl border border-[#dce8dc] bg-[#f5faf2] px-4 py-3 text-sm leading-6 text-[#536455]">
      You can create branches under your active assigned areas and assign those branches to new Branch Admin or Rider accounts. Branch Admin accounts retain the project’s full assigned-city access; City Admins retain control over area assignments.
    </div>
    <InquiryBranchCreation areas={areas}/>
    <TeamAccountManagement
      actorRole="inquiry_officer"
      initialAccounts={accounts}
      cities={[]}
      branches={branches}
      assignedCity={{ cityId: session.cityId, cityName }}
    />
  </div>;
}
