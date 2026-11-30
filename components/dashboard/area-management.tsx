"use client";

import { useState, type FormEvent } from "react";
import PageHeading from "./page-heading";

type Area = { areaId: string; areaName: string; status: string; branchId: string | null; branchNames: string[]; officerIds: string[]; officers: string[] };
type Branch = { branchId: string; branchName: string };
type Officer = { teamId: string; name: string };
type ReferenceArea = { areaSlug: string; areaName: string };
function AreaRow({ area, branches, officers, onSaved }: {
  area: Area;
  branches: Branch[];
  officers: Officer[];
  onSaved: (area: { area_name: string; branch_id: string | null; status: string }, officerIds: string[], officerNames: string[]) => void;
}) {
  const [areaName, setAreaName] = useState(area.areaName);
  const [branchId, setBranchId] = useState(area.branchId ?? "");
  const [status, setStatus] = useState(area.status);
  const [officerIds, setOfficerIds] = useState<string[]>(area.officerIds);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function saveArea() {
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/dashboard/areas", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          areaId: area.areaId,
          areaName,
          branchId,
          status,
          officerIds,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not update this area.");
      const names = officers.filter(officer => officerIds.includes(officer.teamId)).map(officer => officer.name);
      onSaved(result.area, officerIds, names);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not update this area.");
    } finally {
      setSaving(false);
    }
  }

  return <article className="p-5">
    <div className="grid gap-3 sm:grid-cols-[1fr_220px]">
      <div><b className="text-[#203526]">{area.areaName}</b><p className="mt-1 text-xs text-[#718073]">{area.officers.length ? `Assigned to ${area.officers.join(", ")}` : "No Inquiry Officer assigned"}</p></div>
      <div className="text-xs text-[#718073]">{area.status}<br/><span>{area.branchNames.length ? `Branches: ${area.branchNames.join(", ")}` : area.branchId ? `Branch: ${branches.find(branch => branch.branchId === area.branchId)?.branchName ?? area.branchId}` : "City-wide area"}</span></div>
    </div>
    <details className="mt-4 rounded-xl border border-[#e3ebe0] bg-[#fbfcf9] p-4">
      <summary className="cursor-pointer text-sm font-bold text-[#276431]">Manage area assignment</summary>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="grid gap-2 text-xs font-bold text-[#536455]">Area name<input value={areaName} onChange={event => setAreaName(event.target.value)} minLength={2} maxLength={120} className="h-10 rounded-lg border border-[#dce8dc] px-3 text-sm font-normal"/></label>
        <label className="grid gap-2 text-xs font-bold text-[#536455]">Branch<select value={branchId} onChange={event => setBranchId(event.target.value)} className="h-10 rounded-lg border border-[#dce8dc] bg-white px-3 text-sm font-normal"><option value="">City-wide / no branch</option>{branches.map(branch => <option key={branch.branchId} value={branch.branchId}>{branch.branchName}</option>)}</select></label>
        <label className="grid gap-2 text-xs font-bold text-[#536455]">Area status<select value={status} onChange={event => setStatus(event.target.value)} className="h-10 rounded-lg border border-[#dce8dc] bg-white px-3 text-sm font-normal"><option value="active">Active</option><option value="inactive">Inactive</option></select></label>
        <fieldset className="grid gap-2 text-xs font-bold text-[#536455]"><legend>Assigned Inquiry Officers</legend>{officers.length ? officers.map(officer => <label key={officer.teamId} className="flex items-center gap-2 font-normal"><input type="checkbox" checked={officerIds.includes(officer.teamId)} onChange={event => setOfficerIds(current => event.target.checked ? [...current, officer.teamId] : current.filter(id => id !== officer.teamId))}/>{officer.name}</label>) : <p className="font-normal text-[#718073]">No active Inquiry Officers in this city. Create one from Team Accounts first.</p>}</fieldset>
      </div>
      {error && <p role="alert" className="mt-3 rounded-lg bg-[#fbeceb] p-3 text-xs text-[#913a34]">{error}</p>}
      <button type="button" onClick={saveArea} disabled={saving || areaName.trim().length < 2} className="mt-4 rounded-lg bg-[#276431] px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50">{saving ? "Saving..." : "Save area management"}</button>
    </details>
  </article>;
}
export default function AreaManagement({ initialAreas, branches, officers, referenceAreas }: { initialAreas: Area[]; branches: Branch[]; officers: Officer[]; referenceAreas: ReferenceArea[] }) {
  const [areas, setAreas] = useState(initialAreas);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [referenceAreaSlug, setReferenceAreaSlug] = useState("");
  const [customAreaName, setCustomAreaName] = useState("");
  const selectedReferenceArea = referenceAreas.find(area => area.areaSlug === referenceAreaSlug);

  async function createArea(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/dashboard/areas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          areaName: formData.get("areaName"),
          referenceAreaSlug: formData.get("referenceAreaSlug") || null,
          branchId: formData.get("branchId") || null,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not create area.");
      setAreas(current => [...current, { areaId: result.area.area_id, areaName: result.area.area_name, status: result.area.status, branchId: result.area.branch_id, branchNames: result.area.branch_id ? [branches.find(branch => branch.branchId === result.area.branch_id)?.branchName ?? result.area.branch_id] : [], officerIds: [], officers: [] }].sort((a,b)=>a.areaName.localeCompare(b.areaName)));
      form.reset();
      setReferenceAreaSlug("");
      setCustomAreaName("");
      setMessage("Area created successfully.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not create area.");
    } finally {
      setSaving(false);
    }
  }

  return <>
    <PageHeading eyebrow="City administration" title="Area Management" description="Create areas, link branches, and assign authorized Inquiry Officers." />
    {message && <p role="status" className="mb-5 rounded-xl bg-[#edf6e9] p-3 text-sm font-semibold text-[#276431]">{message}</p>}
    <p className="mb-4 rounded-xl border border-[#dce8dc] bg-[#f5faf2] p-3 text-sm leading-6 text-[#536455]">Choose a named city area from the reference directory or create a custom operational area. A directory entry becomes assignable only after you create it here. The curated directory covers 79 urban cities; it is not a complete census list of every rural locality. Data: <a className="font-semibold text-[#276431] underline" href="https://github.com/sohaibbinmohsin/pak-geodata">pak-geodata</a>.</p>
    <form onSubmit={createArea} className="mb-6 grid gap-4 rounded-2xl border border-[#e3ebe0] bg-white p-5 sm:grid-cols-2 xl:grid-cols-4">
      <label className="grid gap-2 text-sm font-bold text-[#344639]">Pakistan city area<select name="referenceAreaSlug" value={referenceAreaSlug} onChange={event => setReferenceAreaSlug(event.target.value)} className="h-11 rounded-xl border border-[#dce8dc] bg-white px-3 text-sm font-normal"><option value="">Create a custom area</option>{referenceAreas.map(area=><option key={area.areaSlug} value={area.areaSlug}>{area.areaName}</option>)}</select><span className="text-xs font-normal text-[#718073]">{referenceAreas.length.toLocaleString()} unique options for this city</span></label>
      <label className="grid gap-2 text-sm font-bold text-[#344639]">Area name<input name="areaName" required minLength={2} maxLength={120} readOnly={Boolean(selectedReferenceArea)} value={selectedReferenceArea?.areaName ?? customAreaName} onChange={event => setCustomAreaName(event.target.value)} placeholder="For example, North Faisalabad" className="h-11 rounded-xl border border-[#dce8dc] px-3 text-sm font-normal read-only:bg-[#f8faf7]"/></label>
      <label className="grid gap-2 text-sm font-bold text-[#344639]">Branch<select name="branchId" className="h-11 rounded-xl border border-[#dce8dc] bg-white px-3 text-sm font-normal"><option value="">No branch link</option>{branches.map(branch=><option key={branch.branchId} value={branch.branchId}>{branch.branchName}</option>)}</select></label>
      <button type="submit" disabled={saving} className="mt-6 h-11 rounded-xl bg-[#276431] px-4 text-sm font-bold text-white disabled:opacity-60">{saving ? "Creating..." : "+ Create area"}</button>
    </form>
    <section className="overflow-hidden rounded-2xl border border-[#e3ebe0] bg-white">
      <div className="border-b border-[#e9efe7] p-5"><h2 className="text-lg font-bold">City areas ({areas.length})</h2></div>
      <div className="divide-y divide-[#edf1eb]">
        {areas.map(area => <AreaRow key={area.areaId} area={area} branches={branches} officers={officers} onSaved={(updated, officerIds, officerNames) => {
          setAreas(current => current.map(item => item.areaId === area.areaId
            ? { ...item, areaName: updated.area_name, branchId: updated.branch_id, status: updated.status, officerIds, officers: officerNames }
            : item).sort((a,b)=>a.areaName.localeCompare(b.areaName)));
          setMessage(`${updated.area_name} area assignments were updated.`);
        }} />)}
        {!areas.length && <p className="p-8 text-center text-sm text-[#718073]">No areas have been created yet.</p>}
      </div>
    </section>
  </>;
}
