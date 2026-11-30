import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import PageHeading from "@/components/dashboard/page-heading";
import { isCurrentLoginSession } from "@/lib/admin-accounts";
import { getInquiryAreaReports } from "@/lib/inquiry-dashboard";
import { getCollectionCompetition } from "@/lib/collection-competition";
import CollectionCompetition from "@/components/dashboard/collection-competition";
import { SESSION_COOKIE_NAME, verifyUserSession } from "@/lib/session";

function formatPkr(amount: string | number) {
  return `PKR ${Number(amount).toLocaleString("en-PK", { maximumFractionDigits: 0 })}`;
}

export default async function InquiryDashboardPage() {
  await connection();
  const cookieStore = await cookies();
  const session = verifyUserSession(cookieStore.get(SESSION_COOKIE_NAME)?.value);
  if (!session || session.role !== "inquiry_officer" || !await isCurrentLoginSession(session)) redirect("/sign-in");
  if (!session.cityId) redirect("/sign-in");

  const [reports, competition] = await Promise.all([
    getInquiryAreaReports(session.userId, session.cityId),
    getCollectionCompetition(session),
  ]);
  const [areas, boxes, collections, verified, pending] = reports.areas.reduce((totals, area) => {
    totals[0] += 1;
    totals[1] += area.box_count;
    totals[2] += area.collection_count;
    totals[3] += Number(area.verified_amount);
    totals[4] += area.pending_count;
    return totals;
  }, [0, 0, 0, 0, 0]);
  const maxMonthlyAmount = Math.max(1, ...reports.monthly.map(row => Number(row.verified_amount)));

  return <div className="space-y-6">
    <PageHeading eyebrow="Inquiry Officer · Area intelligence" title="Assigned Area Reports" description="Live collection, donation box, and field task activity for areas assigned to your account." />
    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5" aria-label="Assigned area summary">
      {[
        { label: "Assigned areas", value: areas.toLocaleString(), note: "Active and historical assignments" },
        { label: "Donation boxes", value: boxes.toLocaleString(), note: "Registered in assigned areas" },
        { label: "Collections", value: collections.toLocaleString(), note: "Excluding voided records" },
        { label: "Verified donations", value: formatPkr(verified), note: "Verified collection value" },
        { label: "Awaiting verification", value: pending.toLocaleString(), note: "Pending collection records" },
      ].map(metric => <article key={metric.label} className="rounded-2xl border border-[#e3ebe0] bg-white p-5 shadow-[0_3px_14px_rgba(28,52,33,.035)]">
        <p className="text-xs font-bold uppercase tracking-wide text-[#718073]">{metric.label}</p>
        <p className="mt-3 text-2xl font-extrabold tracking-tight text-[#203526]">{metric.value}</p>
        <p className="mt-1 text-xs text-[#819176]">{metric.note}</p>
      </article>)}
    </section>

    <CollectionCompetition data={competition} role="inquiry_officer" />

    <section className="overflow-hidden rounded-2xl border border-[#e3ebe0] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e9efe7] p-5">
        <div><h2 className="text-lg font-bold text-[#203526]">Performance by area</h2><p className="mt-1 text-sm text-[#718073]">Reports include only records whose donation boxes match your assigned areas.</p></div>
        <Link href="/dashboard/inquiry/team" className="rounded-lg bg-[#276431] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1e5228]">Manage team and branches</Link>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-left text-sm">
          <thead className="bg-[#f7faf5] text-xs uppercase tracking-wide text-[#718073]"><tr>{["Area", "Branch", "Boxes", "Collections", "Verified", "Verified amount", "Pending", "Tasks completed"].map(title => <th key={title} scope="col" className="px-4 py-3.5">{title}</th>)}</tr></thead>
          <tbody className="divide-y divide-[#edf1eb]">
            {reports.areas.map(area => <tr key={area.area_id} className="hover:bg-[#fbfcf9]"><th scope="row" className="px-4 py-4 font-bold text-[#203526]">{area.area_name}<span className={`ml-2 rounded-full px-2 py-1 text-[10px] font-bold uppercase ${area.area_status === "active" ? "bg-[#e9f4e4] text-[#32723a]" : "bg-[#f1f2f0] text-[#68746b]"}`}>{area.area_status}</span></th><td className="px-4 py-4 text-[#536455]">{area.branch_name || "City-wide"}</td><td className="px-4 py-4 tabular-nums">{area.box_count.toLocaleString()}</td><td className="px-4 py-4 tabular-nums">{area.collection_count.toLocaleString()}</td><td className="px-4 py-4 tabular-nums">{area.verified_count.toLocaleString()}</td><td className="px-4 py-4 font-semibold tabular-nums text-[#276431]">{formatPkr(area.verified_amount)}</td><td className="px-4 py-4 tabular-nums">{area.pending_count.toLocaleString()}<span className="block text-xs text-[#819176]">{formatPkr(area.pending_amount)}</span></td><td className="px-4 py-4 tabular-nums">{area.completed_task_count.toLocaleString()} / {area.task_count.toLocaleString()}</td></tr>)}
            {!reports.areas.length && <tr><td colSpan={8} className="px-5 py-12 text-center text-sm text-[#718073]">No areas are assigned to your account yet. Ask your City Admin to assign an area.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>

    <div className="grid gap-6 xl:grid-cols-[1fr_1.2fr]">
      <section className="rounded-2xl border border-[#e3ebe0] bg-white p-5 sm:p-6">
        <h2 className="text-lg font-bold text-[#203526]">Verified collections · last 6 months</h2>
        <p className="mt-1 text-sm text-[#718073]">Monthly totals across your assigned areas.</p>
        <div className="mt-6 space-y-4">
          {reports.monthly.map(row => <div key={row.month} className="grid grid-cols-[72px_1fr_auto] items-center gap-3 text-sm"><span className="font-semibold text-[#536455]">{row.month}</span><div className="h-2.5 overflow-hidden rounded-full bg-[#edf3e9]"><div className="h-full rounded-full bg-[#61bb46]" style={{ width: `${Math.max(3, Number(row.verified_amount) / maxMonthlyAmount * 100)}%` }}/></div><span className="min-w-24 text-right font-semibold tabular-nums text-[#276431]">{formatPkr(row.verified_amount)}</span></div>)}
          {!reports.monthly.length && <p className="rounded-xl bg-[#f8faf7] p-4 text-sm text-[#718073]">No collection activity is recorded for the last six months.</p>}
        </div>
      </section>
      <section className="overflow-hidden rounded-2xl border border-[#e3ebe0] bg-white">
        <div className="border-b border-[#e9efe7] p-5"><h2 className="text-lg font-bold text-[#203526]">Recent area collections</h2><p className="mt-1 text-sm text-[#718073]">Latest non-voided records from assigned areas.</p></div>
        <div className="divide-y divide-[#edf1eb]">
          {reports.recent.map(record => <article key={record.collection_id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"><div><p className="font-semibold text-[#203526]">{record.area_name} <span className="font-normal text-[#819176]">· {record.box_id}</span></p><p className="mt-1 text-xs text-[#718073]">{record.collection_date}{record.collection_time ? ` at ${record.collection_time}` : ""} · {record.collection_id}</p></div><div className="text-right"><p className="font-bold tabular-nums text-[#276431]">{formatPkr(record.collection_amount)}</p><span className={`text-xs font-semibold ${record.collection_status === "Verified" ? "text-[#32723a]" : record.collection_status === "Flagged" ? "text-[#a9483f]" : "text-[#a46b2c]"}`}>{record.collection_status}</span></div></article>)}
          {!reports.recent.length && <p className="p-6 text-sm text-[#718073]">No collection records found in your assigned areas.</p>}
        </div>
      </section>
    </div>
  </div>;
}
