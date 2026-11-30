import { connection } from "next/server";
import PageHeading from "@/components/dashboard/page-heading";
import TeamAccountManagement from "@/components/dashboard/team-account-management";
import { getDashboardRecords } from "@/lib/dashboard-data";
import { listActiveTeamAreas, listTeamAccounts } from "@/lib/admin-accounts";
import { getManagerSession } from "../../admin/admin-data";

export default async function ManagerTeamPage() {
  await connection();
  const session = await getManagerSession();
  if (!session.cityId) return <><PageHeading eyebrow="Branch Admin · Team management" title="Team Accounts" description="Assign a city to your account to manage the city team."/><section className="rounded-2xl border border-[#e3ebe0] bg-white p-6"><h2 className="text-lg font-bold text-[#203526]">City assignment required</h2><p className="mt-2 text-sm leading-6 text-[#657568]">Ask a Super Admin to assign a city, then sign in again.</p></section></>;
  const [accounts, { cities }, areas] = await Promise.all([
    listTeamAccounts(session), getDashboardRecords(["cities"] as const), listActiveTeamAreas(session.cityId),
  ]);
  const cityName = cities.find((city) => city.city_id === session.cityId)?.city_name ?? "Assigned city";
  return <><PageHeading eyebrow={`${cityName} · Team management`} title="Team Accounts" description={`Manage riders and their assignments across ${cityName}.`}/><div className="mb-6 rounded-xl border border-[#dce8dc] bg-[#f5faf2] px-4 py-3 text-sm leading-6 text-[#536455]">Your account has access to the full assigned city, including all branches and managed areas.</div><TeamAccountManagement actorRole="city_manager" initialAccounts={accounts} cities={[]} areas={areas} assignedCity={{ cityId: session.cityId, cityName }}/></>;
}
