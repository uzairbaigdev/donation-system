import { connection } from "next/server";
import PageHeading from "@/components/dashboard/page-heading";
import TeamAccountManagement from "@/components/dashboard/team-account-management";
import { getDashboardRecords } from "@/lib/dashboard-data";
import { listActiveTeamAreas, listActiveTeamBranches, listTeamAccounts } from "@/lib/admin-accounts";
import { getManagerSession } from "../../admin/admin-data";

export default async function ManagerTeamPage() {
  await connection();
  const session = await getManagerSession();
  if (!session.cityId) return <><PageHeading eyebrow="City Manager · Team management" title="Team Accounts" description="Assign a city to your account to manage the city team."/><section className="rounded-2xl border border-[#e3ebe0] bg-white p-6"><h2 className="text-lg font-bold text-[#203526]">City assignment required</h2><p className="mt-2 text-sm leading-6 text-[#657568]">Ask a Super Admin to assign a city, then sign in again.</p></section></>;
  const [accounts, { cities }, areas, branches] = await Promise.all([
    listTeamAccounts(session), getDashboardRecords(["cities"] as const), listActiveTeamAreas(session.cityId), listActiveTeamBranches(session.cityId),
  ]);
  const cityName = cities.find((city) => city.city_id === session.cityId)?.city_name ?? "Assigned city";
  return <><PageHeading eyebrow={`${cityName} · Team management`} title="Team Accounts" description={`Manage branch admins and inquiry officers in ${cityName}.`}/><div className="mb-6 rounded-xl border border-[#dce8dc] bg-[#f5faf2] px-4 py-3 text-sm leading-6 text-[#536455]">Create and manage Branch Admin accounts for eligible branches and Inquiry Officer accounts for assigned areas. City Admins create Riders for their assigned city.</div><TeamAccountManagement actorRole="city_manager" initialAccounts={accounts} cities={[]} branches={branches} areas={areas} assignedCity={{ cityId: session.cityId, cityName }}/></>;
}
