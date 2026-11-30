import { BreakdownBarChart, ChartLegend, StatusDonutChart } from "@/components/dashboard/charts";
import ChartPanel from "@/components/dashboard/chart-panel";
import MetricGrid from "@/components/dashboard/metric-grid";
import PageHeading from "@/components/dashboard/page-heading";
import RecordExplorer from "@/components/dashboard/record-explorer";
import { getDashboardRecords } from "@/lib/dashboard-data";
import { countBy, sum } from "@/lib/analytics";
import { formatPKR } from "@/lib/dashboard-data";
import { connection } from "next/server";
import { formatCompactNumber } from "@/lib/number-format";

export default async function PartnersPage() {
  await connection();
  const { cities, collections, partners } = await getDashboardRecords(["cities", "collections", "partners"] as const);
  const verified = collections.filter((record) => record.collection_status === "Verified");
  const records = partners.map((partner) => {
    const associated = verified.filter((record) => record.partner_id === partner.partner_id);
    return { ...partner, verified_collection_pkr: sum(associated, "collection_amount_pkr"), verified_collection_records: associated.length };
  });
  const statusData = countBy(partners, "partnership_status");
  const collectionData = records.map((record) => ({ name: record.partner_name, value: record.verified_collection_pkr })).sort((a, b) => b.value - a.value);
  return <>
    <PageHeading eyebrow="Partner network" title="Partners" description="Review partner relationships and their associated recorded collection activity."/>
    <MetricGrid items={[
      { label: "Partner records", value: formatCompactNumber(partners.length), note: "All partnership statuses", icon: "handshake", tone: "blue" },
      { label: "Active partners", value: formatCompactNumber(partners.filter((partner) => partner.partnership_status === "Active").length), note: "Marked active in source records", icon: "check", tone: "green" },
      { label: "Partner collections", value: formatPKR(sum(verified.filter((record) => record.partner_id), "collection_amount_pkr")), note: "Partner-linked recorded collection value", icon: "cash", tone: "purple" },
      { label: "Relationship stages", value: formatCompactNumber(statusData.length), note: "Distinct statuses in partner data", icon: "chart", tone: "orange" },
    ]}/>
    <div className="mb-6 grid grid-cols-1 gap-5 xl:grid-cols-2"><ChartPanel title="Recorded collections by partner" description="Only recorded collection records linked to a partner are included."><BreakdownBarChart data={collectionData} valueFormat="currency" horizontal height={300}/></ChartPanel><ChartPanel title="Partnership status" description="Partner count by current relationship stage."><div className="mx-auto max-w-[300px]"><StatusDonutChart data={statusData}/></div><ChartLegend data={statusData}/></ChartPanel></div>
    <RecordExplorer title="Partner directory" description="Search partners and compare contact, city, status, and linked recorded collections." records={records} columns={[{ key: "partner_id", label: "Partner ID" }, { key: "partner_name", label: "Partner" }, { key: "partner_type", label: "Type" }, { key: "city_id", label: "City" }, { key: "partnership_status", label: "Status" }, { key: "verified_collection_pkr", label: "Collected PKR" }]} statusKey="partnership_status" cityKey="city_id" cities={cities}/>
  </>;
}
