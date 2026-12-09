import { connection } from "next/server";
import { Suspense } from "react";
import PageHeading from "@/components/dashboard/page-heading";
import TeamAccountManagement from "@/components/dashboard/team-account-management";
import { getCityOptions } from "@/lib/dashboard-data";
import { listActiveTeamAreas, listActiveTeamBranches, listTeamAccounts } from "@/lib/admin-accounts";
import { getAdminSession } from "../admin-data";
import { getDatabasePool } from "@/lib/db";

export default function AdminTeamPage() {
  return <Suspense fallback={<TeamAccountsLoading />}><AdminTeamContent /></Suspense>;
}

async function AdminTeamContent() {
  await connection();
  const session = await getAdminSession();
  if (!session.cityId) return <><PageHeading eyebrow="Team management" title="Team Accounts" description="Assign a city to your account before creating city-scoped accounts."/><section className="rounded-2xl border border-[#e3ebe0] bg-white p-6"><h2 className="text-lg font-bold text-[#203526]">City assignment required</h2><p className="mt-2 text-sm leading-6 text-[#657568]">Ask a Super Admin to assign a city, then sign in again.</p></section></>;
  const [accounts, cities, branches, areas, referenceAreas] = await Promise.all([
    listTeamAccounts(session), getCityOptions(), listActiveTeamBranches(session.cityId), listActiveTeamAreas(session.cityId),
    getReferenceAreaOptions(session.cityId),
  ]);
  const cityName = cities.find((city) => city.city_id === session.cityId)?.city_name ?? "City assignment required";
  return <><PageHeading eyebrow="Team management" title="Team Accounts" description={`Create City Manager, Inquiry Officer, and Rider logins for your assigned city.`}/><div className="mb-6 rounded-xl border border-[#dce8dc] bg-[#f5faf2] px-4 py-3 text-sm leading-6 text-[#536455]">New accounts stay within your assigned city. Create each Rider with one active branch and an area served by that branch.</div><TeamAccountManagement actorRole="admin" initialAccounts={accounts} cities={cities} branches={branches} areas={areas} referenceAreas={referenceAreas} assignedCity={{ cityId: session.cityId, cityName }}/></>;
}

function TeamAccountsLoading() {
  return <><PageHeading eyebrow="Team management" title="Team Accounts" description="Loading city team accounts."/><section className="rounded-2xl border border-[#e3ebe0] bg-white p-6 text-sm text-[#657568]" role="status" aria-busy="true">Loading team accounts...</section></>;
}

async function getReferenceAreaOptions(cityId: string) {
  const { rows } = await getDatabasePool().query<{ area_slug: string; area_name: string }>(`
    SELECT DISTINCT ON (LOWER(reference.area_name)) reference.area_slug, reference.area_name
    FROM location_reference_areas reference
    WHERE reference.city_id = $1 AND NOT EXISTS (
      SELECT 1 FROM managed_areas managed
      WHERE managed.city_id = reference.city_id
        AND (managed.reference_area_slug = reference.area_slug OR LOWER(managed.area_name) = LOWER(reference.area_name))
    )
    ORDER BY LOWER(reference.area_name), reference.area_name, reference.area_slug
  `, [cityId]);
  return rows;
}
