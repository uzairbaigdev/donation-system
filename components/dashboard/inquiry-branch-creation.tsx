"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { fetchResponse } from "@/lib/client-request";

type ManagedArea = { area_id: string; area_name: string };

const fieldClass = "h-11 w-full rounded-xl border border-[#dce8dc] bg-white px-3 text-sm font-normal outline-none focus:border-[#276431] focus:ring-4 focus:ring-[#61bb46]/15";

export default function InquiryBranchCreation({ areas }: { areas: ManagedArea[] }) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  async function createBranch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setSaving(true);
    setMessage("");
    try {
      const response = await fetchResponse("/api/dashboard/admin/branches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(data)),
      });
      const result = await response.json();
      if (!response.ok || !result.branch) throw new Error(result.error || "Could not create this branch.");
      setMessage(`${result.branch.name} was created and linked to the selected area. You can now assign it to a Branch Admin or Rider.`);
      setIsError(false);
      form.reset();
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not create this branch.");
      setIsError(true);
    } finally {
      setSaving(false);
    }
  }

  return <section className="rounded-2xl border border-[#e3ebe0] bg-white p-5 shadow-[0_3px_14px_rgba(28,52,33,.035)] sm:p-6">
    <div className="mb-5"><p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#72915f]">Managed locations</p><h2 className="mt-1 text-xl font-bold text-[#203526]">Create a branch under your area</h2><p className="mt-1 text-sm leading-6 text-[#718073]">The new branch will be linked to one of your assigned active areas and will become available for team assignments.</p></div>
    {message && <p role={isError ? "alert" : "status"} className={`mb-4 rounded-xl p-3 text-sm ${isError ? "bg-[#fbeceb] text-[#913a34]" : "bg-[#edf6e9] text-[#276431]"}`}>{message}</p>}
    {areas.length ? <form onSubmit={createBranch} className="grid gap-4 sm:grid-cols-2">
      <label className="grid gap-1.5 text-sm font-semibold text-[#344639]">Assigned area<select name="areaId" required defaultValue="" className={fieldClass}><option value="" disabled>Choose an area</option>{areas.map(area => <option key={area.area_id} value={area.area_id}>{area.area_name}</option>)}</select></label>
      <label className="grid gap-1.5 text-sm font-semibold text-[#344639]">Branch name<input name="name" required minLength={2} maxLength={120} autoComplete="organization" placeholder="For example, North Branch" className={fieldClass}/></label>
      <label className="grid gap-1.5 text-sm font-semibold text-[#344639]">Branch code <span className="font-normal text-[#819176]">Optional</span><input name="code" maxLength={40} placeholder="For example, CITY-NORTH" className={fieldClass}/></label>
      <label className="grid gap-1.5 text-sm font-semibold text-[#344639]">Contact phone <span className="font-normal text-[#819176]">Optional</span><input name="contactPhone" type="tel" inputMode="tel" maxLength={32} placeholder="+92 300 1234567" className={fieldClass}/></label>
      <label className="grid gap-1.5 text-sm font-semibold text-[#344639] sm:col-span-2">Address <span className="font-normal text-[#819176]">Optional</span><textarea name="address" maxLength={2000} rows={2} placeholder="Branch location or postal address" className="w-full resize-y rounded-xl border border-[#dce8dc] px-3 py-2.5 text-sm font-normal outline-none focus:border-[#276431] focus:ring-4 focus:ring-[#61bb46]/15"/></label>
      <input type="hidden" name="status" value="active"/>
      <button type="submit" disabled={saving} className="mt-auto h-11 rounded-xl bg-[#276431] px-4 text-sm font-semibold text-white transition hover:bg-[#1e5228] disabled:cursor-wait disabled:opacity-60">{saving ? "Creating branch…" : "Create branch"}</button>
    </form> : <p className="rounded-xl bg-[#f8faf7] p-4 text-sm text-[#718073]">No active areas are assigned to your account, so branch creation is unavailable. Ask your City Admin to assign an area.</p>}
  </section>;
}
