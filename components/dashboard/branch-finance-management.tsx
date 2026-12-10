"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { fetchResponse } from "@/lib/client-request";
import { formatCompactNumber } from "@/lib/number-format";
import type { BranchFinanceDetails, BranchFinanceOption } from "@/lib/branch-finance";

function formatMoney(value: string | number | null) {
  if (value === null) return "Not reported";
  return formatCompactNumber(Number(value), { prefix: "PKR" });
}

export default function BranchFinanceManagement({ branches, branch, detail, months, month, entryMonth }: {
  branches: BranchFinanceOption[];
  branch: BranchFinanceOption | null;
  detail: BranchFinanceDetails | null;
  months: string[];
  month: string;
  entryMonth: string;
}) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [formKey, setFormKey] = useState(0);

  async function addCost(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setSaving(true);
    setMessage("");
    setError("");
    try {
      const response = await fetchResponse("/api/dashboard/branch-finances/costs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId: data.get("branchId"), month: data.get("month"),
          category: data.get("category"), amount: data.get("amount"), notes: data.get("notes"),
        }),
      });
      const result = await response.json() as { error?: string; costRecordId?: string };
      if (!response.ok || !result.costRecordId) throw new Error(result.error || "Could not save this branch cost.");
      form.reset();
      setFormKey(current => current + 1);
      setMessage(`Branch cost recorded (${result.costRecordId}).`);
      router.refresh();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Could not save this branch cost.");
    } finally {
      setSaving(false);
    }
  }

  return <div className="space-y-6">
    <section className="rounded-2xl border border-[#e3ebe0] bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><h2 className="text-lg font-bold text-[#203526]">Select a branch</h2><p className="mt-1 text-sm text-[#718073]">Choose one branch to view its donation, cost, and operational details.</p></div>
        <form method="get" action="/dashboard/branch-finances" className="grid w-full gap-3 sm:w-auto sm:grid-cols-[minmax(220px,1fr)_180px_auto]">
          <label className="grid gap-1.5 text-xs font-semibold text-[#536455]">Branch<select name="branchId" required defaultValue={branch?.branch_id ?? ""} className="h-10 rounded-lg border border-[#dce8dc] bg-white px-3 text-sm font-normal text-[#203526]">{branches.map(item => <option key={item.branch_id} value={item.branch_id}>{item.city_name} · {item.branch_name}{item.branch_status === "inactive" ? " · Inactive" : ""}</option>)}</select></label>
          <label className="grid gap-1.5 text-xs font-semibold text-[#536455]">Period<select name="month" defaultValue={month} className="h-10 rounded-lg border border-[#dce8dc] bg-white px-3 text-sm font-normal text-[#203526]"><option value="all">All periods</option>{months.map(item => <option key={item} value={item}>{item}</option>)}</select></label>
          <button disabled={!branches.length} className="h-10 self-end rounded-lg bg-[#276431] px-4 text-sm font-semibold text-white disabled:opacity-50">View branch</button>
        </form>
      </div>
    </section>

    {!branches.length ? <section className="rounded-2xl border border-[#e3ebe0] bg-white p-8 text-center"><h2 className="text-lg font-bold text-[#203526]">No branches in the database</h2><p className="mt-2 text-sm text-[#718073]">Branch finance details will appear after branches are added.</p></section> : detail ? <>
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#dce8dc] bg-[#f5faf2] px-5 py-4">
        <div><p className="text-xs font-bold uppercase tracking-wide text-[#718073]">Selected branch</p><h2 className="mt-1 text-xl font-extrabold text-[#203526]">{detail.branch_name}</h2><p className="mt-1 text-sm text-[#536455]">{detail.city_name} · {detail.branch_id}</p></div>
        <span className={`rounded-full px-3 py-1.5 text-xs font-bold uppercase ${detail.branch_status === "active" ? "bg-[#e5f2df] text-[#276431]" : "bg-slate-100 text-slate-600"}`}>{detail.branch_status}</span>
      </section>

      {detail.box_count === 0 && <p role="status" className="rounded-xl border border-[#f0d7a5] bg-[#fff9eb] px-4 py-3 text-sm leading-6 text-[#76561a]">No non-demo donation boxes are currently assigned to this branch. Collection totals include linked boxes only, so zero totals may mean branch assignments need review.</p>}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Selected branch financial summary">
        {[
          { label: "Verified donations", value: formatMoney(detail.verified_collection_pkr), note: `${formatCompactNumber(detail.verified_collection_count)} verified collection records` },
          { label: "Unverified collections", value: formatMoney(detail.unverified_collection_pkr), note: `${formatCompactNumber(detail.unverified_collection_count)} pending or flagged records` },
          { label: "Operating costs", value: formatMoney(detail.operating_cost_pkr), note: detail.operating_cost_count ? `${formatCompactNumber(detail.operating_cost_count)} database cost entries` : "No cost entries recorded for this branch" },
          { label: "Net contribution", value: formatMoney(detail.net_contribution_pkr), note: "Verified donations minus recorded branch costs" },
        ].map(metric => <article key={metric.label} className="rounded-2xl border border-[#e3ebe0] bg-white p-5 shadow-[0_3px_14px_rgba(28,52,33,.035)]">
          <p className="text-xs font-bold uppercase tracking-wide text-[#718073]">{metric.label}</p>
          <p className="mt-3 text-xl font-extrabold tracking-tight text-[#203526]">{metric.value}</p>
          <p className="mt-1 text-xs leading-5 text-[#819176]">{metric.note}</p>
        </article>)}
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Selected branch operational details">
        {[
          { label: "Registered donation boxes", value: formatCompactNumber(detail.box_count), note: `${formatCompactNumber(detail.active_box_count)} currently active` },
          { label: "Active city Riders", value: formatCompactNumber(detail.active_city_rider_count), note: "Eligible for work at any branch in this city" },
          { label: "Latest collection", value: detail.latest_collection_date ?? "No collection date", note: "Non-demo operational collection record" },
          { label: "Selected period", value: month === "all" ? "All periods" : month, note: "Applied to financial totals" },
        ].map(metric => <article key={metric.label} className="rounded-2xl border border-[#e3ebe0] bg-white p-5">
          <p className="text-xs font-bold uppercase tracking-wide text-[#718073]">{metric.label}</p>
          <p className="mt-3 text-lg font-bold text-[#203526]">{metric.value}</p>
          <p className="mt-1 text-xs leading-5 text-[#819176]">{metric.note}</p>
        </article>)}
      </section>

      <section className="rounded-2xl border border-[#e3ebe0] bg-white p-5 sm:p-6">
        <h2 className="text-lg font-bold text-[#203526]">Operating cost breakdown</h2>
        <p className="mt-1 text-sm text-[#718073]">Branch cost entries from the database for {month === "all" ? "all periods" : month}.</p>
        {detail.cost_categories.length ? <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[460px] text-left text-sm"><thead className="bg-[#f8faf7] text-[10px] font-bold uppercase tracking-wide text-[#718073]"><tr><th scope="col" className="px-4 py-3">Cost category</th><th scope="col" className="px-4 py-3">Entries</th><th scope="col" className="px-4 py-3">Total</th></tr></thead><tbody className="divide-y divide-[#edf1eb]">{detail.cost_categories.map(category => <tr key={category.category}><th scope="row" className="px-4 py-3 font-semibold text-[#203526]">{category.category}</th><td className="px-4 py-3 tabular-nums">{formatCompactNumber(category.records)}</td><td className="px-4 py-3 font-semibold tabular-nums">{formatMoney(category.amount_pkr)}</td></tr>)}</tbody></table></div> : <p className="mt-4 rounded-xl bg-[#f8faf7] p-4 text-sm text-[#718073]">No operating cost entries have been recorded for this branch and period.</p>}
        <p className="mt-4 rounded-xl bg-[#f8faf7] p-3 text-xs leading-5 text-[#657568]">All displayed financial totals are read from the database. Donation totals use verified, non-demo collection records and the box’s current branch assignment. Branch costs are not inferred from city expenses. Net contribution is unavailable until branch costs are recorded.</p>
      </section>

      {detail.branch_status === "active" && <section className="rounded-2xl border border-[#e3ebe0] bg-white p-5 sm:p-6">
        <h2 className="text-lg font-bold text-[#203526]">Record a branch operating cost</h2>
        <p className="mt-1 text-sm text-[#718073]">This cost will be saved against {detail.branch_name} and included in the selected financial period.</p>
        {message && <p role="status" className="mt-4 rounded-lg bg-[#edf6e9] p-3 text-sm text-[#276431]">{message}</p>}
        {error && <p role="alert" className="mt-4 rounded-lg bg-[#fbeceb] p-3 text-sm text-[#913a34]">{error}</p>}
        <form key={formKey} onSubmit={addCost} className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <input type="hidden" name="branchId" value={detail.branch_id}/>
          <label className="grid gap-1.5 text-xs font-semibold text-[#536455]">Cost month<input name="month" type="month" required defaultValue={entryMonth} className="h-11 rounded-xl border border-[#dce8dc] bg-white px-3 text-sm font-normal text-[#203526]"/></label>
          <label className="grid gap-1.5 text-xs font-semibold text-[#536455]">Category<input name="category" required minLength={2} maxLength={80} placeholder="Fuel, rent, repairs…" className="h-11 rounded-xl border border-[#dce8dc] px-3 text-sm font-normal text-[#203526]"/></label>
          <label className="grid gap-1.5 text-xs font-semibold text-[#536455]">Amount (PKR)<input name="amount" type="number" required min="0.01" max="999999999999.99" step="0.01" inputMode="decimal" className="h-11 rounded-xl border border-[#dce8dc] px-3 text-sm font-normal text-[#203526]"/></label>
          <label className="grid gap-1.5 text-xs font-semibold text-[#536455]">Notes<input name="notes" maxLength={2000} placeholder="Optional reference or detail" className="h-11 rounded-xl border border-[#dce8dc] px-3 text-sm font-normal text-[#203526]"/></label>
          <button type="submit" disabled={saving} className="h-11 self-end rounded-xl bg-[#276431] px-4 text-sm font-bold text-white disabled:opacity-50 xl:col-span-4">{saving ? "Saving cost…" : "Record branch cost"}</button>
        </form>
      </section>}
    </> : <section className="rounded-2xl border border-[#e3ebe0] bg-white p-8 text-center"><h2 className="text-lg font-bold text-[#203526]">Branch details unavailable</h2><p className="mt-2 text-sm text-[#718073]">Choose a branch from the database list to view its financial and operating details.</p></section>}
  </div>;
}
