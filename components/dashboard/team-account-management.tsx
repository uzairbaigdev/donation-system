"use client";

import { fetchResponse } from '@/lib/client-request';

import { useState, type FormEvent } from "react";
import type { CityOption } from "@/lib/dashboard-types";
import type { TeamAccount, TeamAreaOption, TeamBranchOption, TeamRole } from "@/lib/admin-accounts";
import { creatableRoles, deletableRoles as roleDeletionPolicy } from '@/lib/permissions';
import EditTeamAccount from './edit-team-account';

<<<<<<< HEAD
const roleTitles: Record<TeamRole, string> = { admin: "City Admin", city_manager: "Branch Admin", inquiry_officer: "Inquiry Officer", rider: "Rider" };
=======
const roleTitles: Record<TeamRole, string> = { admin: "City Admin", city_manager: "Branch Admin", inquiry_officer: "Inquiry Officer", rider: "Rider", collection_officer: "Collection Officer", installation_officer: "Installation Officer" };
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
const allowedRoles: Record<string, TeamRole[]> = {
  super_admin: [...creatableRoles.super_admin],
  admin: ["city_manager", "inquiry_officer", "rider"],
  city_manager: ["rider"],
  inquiry_officer: ["city_manager", "rider"],
};
const deletableRoles: Record<string, TeamRole[]> = {
  super_admin: [...roleDeletionPolicy.super_admin],
  admin: ["city_manager", "inquiry_officer", "rider"],
  city_manager: ["rider"],
  inquiry_officer: [],
};
<<<<<<< HEAD
const roleKeyByTitle: Record<TeamAccount["role"], TeamRole> = { "City Admin": "admin", "Branch Admin": "city_manager", "Inquiry Officer": "inquiry_officer", Rider: "rider" };
=======
const roleKeyByTitle: Record<TeamAccount["role"], TeamRole> = { "City Admin": "admin", "Branch Admin": "city_manager", "Inquiry Officer": "inquiry_officer", "Collection Officer": "rider", "Installation Officer": "rider" };
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd

export default function TeamAccountManagement({ actorRole, initialAccounts, cities, branches = [], areas = [], referenceAreas = [], assignedCity }: {
  actorRole: "super_admin" | "admin" | "city_manager" | "inquiry_officer";
  initialAccounts: TeamAccount[];
  cities: CityOption[];
  branches?: TeamBranchOption[];
  areas?: TeamAreaOption[];
  referenceAreas?: { area_slug: string; area_name: string }[];
  assignedCity: { cityId: string; cityName: string } | null;
}) {
  const [accounts, setAccounts] = useState(initialAccounts);
  const [role, setRole] = useState<TeamRole>(actorRole === "super_admin" ? "admin" : actorRole === "admin" ? "city_manager" : "rider");
<<<<<<< HEAD
=======
  const [officerType, setOfficerType] = useState<"collection_officer" | "installation_officer">("collection_officer");
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
  const [cityId, setCityId] = useState(assignedCity?.cityId ?? cities[0]?.city_id ?? "");
  const [assignedBranchIds, setAssignedBranchIds] = useState<string[]>([]);
  const [assignedAreaIds, setAssignedAreaIds] = useState<string[]>([]);
  const [assignedAreaSlugs, setAssignedAreaSlugs] = useState<string[]>([]);
  const [areaSearch, setAreaSearch] = useState("");
  const [message, setMessage] = useState("");
  const [isCreateExpanded, setIsCreateExpanded] = useState(false);
  const [isError, setIsError] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState<TeamAccount | null>(null);
  const [deleteStep, setDeleteStep] = useState<1 | 2>(1);
  const [typedEmail, setTypedEmail] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [editingAccount,setEditingAccount]=useState<TeamAccount|null>(null);
  const [roleFilter,setRoleFilter]=useState('all');
  const [search,setSearch]=useState('');
  const visibleAccounts=accounts.filter(account=>(roleFilter==='all'||account.role===roleFilter)&&`${account.name} ${account.email} ${account.phone} ${account.cityName||''} ${account.branchName||''} ${account.zone||''} ${(account.assignedAreas ?? []).join(' ')}`.toLowerCase().includes(search.trim().toLowerCase()));
  const availableBranches = branches.filter(branch => branch.city_id === (assignedCity?.cityId ?? cityId));

  function canDelete(account: TeamAccount) {
    return deletableRoles[actorRole].includes(roleKeyByTitle[account.role]);
  }

  async function deleteAccount() {
    if (!deletingAccount || typedEmail.trim().toLowerCase() !== deletingAccount.email.toLowerCase() || isDeleting) return;
    setIsDeleting(true);
    setDeleteError("");
    try {
      const response = await fetchResponse("/api/team-accounts", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: deletingAccount.id, confirmedEmail: typedEmail }),
      });
      const result: { error?: string } = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not delete this account.");
      setAccounts((current) => current.filter((account) => account.id !== deletingAccount.id));
      setMessage(`${deletingAccount.name}'s access was removed. Historical records are preserved.`);
      setIsError(false);
      setDeletingAccount(null);
      setTypedEmail("");
      setDeleteStep(1);
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : "Could not delete this account.");
    } finally {
      setIsDeleting(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;
    const form = event.currentTarget;
    const formData = new FormData(form);
    const password = String(formData.get("password") ?? "");
    if (password !== formData.get("confirmPassword")) {
      setIsError(true);
      setMessage("The passwords do not match.");
      return;
    }
    setIsSaving(true);
    setMessage("");
    try {
      const response = await fetchResponse("/api/team-accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: formData.get("name"), phone: formData.get("phone"), email: formData.get("email"), password, role,
<<<<<<< HEAD
=======
          officerType: role === "rider" ? officerType : undefined,
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
          accountStatus: formData.get("accountStatus"),
          cityId: actorRole !== "super_admin" ? assignedCity?.cityId : cityId,
          branchIds: (actorRole === "admin" || actorRole === "inquiry_officer") && role === "city_manager" ? assignedBranchIds : undefined,
          assignedZone: role === "rider" ? "Citywide" : undefined,
          employmentStatus: formData.get("employmentStatus"), assignedAreaIds: role === "inquiry_officer" ? assignedAreaIds : [],
          assignedAreaSlugs,
        }),
      });
      const result: { account?: TeamAccount; error?: string } = await response.json();
      if (!response.ok || !result.account) throw new Error(result.error || "Could not create this account.");
      setAccounts((current) => [result.account!, ...current]);
      form.reset();
      setRole(actorRole === "super_admin" ? "admin" : actorRole === "admin" || actorRole === "inquiry_officer" ? "city_manager" : "rider");
<<<<<<< HEAD
=======
      setOfficerType("collection_officer");
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
      setAssignedAreaIds([]);
      setAssignedAreaSlugs([]);
      setAssignedBranchIds([]);
      setIsError(false);
      setMessage(`${result.account.role} account created and assigned to ${result.account.cityName || "the selected city"}.`);
    } catch (error) {
      setIsError(true);
      setMessage(error instanceof Error ? error.message : "Could not create this account.");
    } finally {
      setIsSaving(false);
    }
  }

  return <div className="flex min-w-0 flex-col gap-6">
    {message&&<p role="status" aria-live="polite" className={`rounded-xl p-3 text-sm ${isError?'bg-[#fbeceb] text-[#913a34]':'bg-[#edf6e9] text-[#276431]'}`}>{message}</p>}
    <section className="rounded-2xl border border-[#e3ebe0] bg-white p-5 shadow-[0_3px_14px_rgba(28,52,33,.035)] sm:p-6">
      <button type="button" aria-expanded={isCreateExpanded} aria-controls="team-account-create-form" onClick={() => setIsCreateExpanded(expanded => !expanded)} className="cursor-pointer text-left text-lg font-bold text-[#203526] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#61bb46]">
        <span aria-hidden="true" className="mr-2 text-[#276431]">{isCreateExpanded ? "−" : "+"}</span>{isCreateExpanded ? "Close account form" : "Create a team account"}
      </button>
      <div id="team-account-create-form" hidden={!isCreateExpanded}>
      <form onSubmit={handleSubmit} className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1.5 text-sm font-semibold text-[#344639]">Full name<input name="name" type="text" autoComplete="name" minLength={2} maxLength={120} required className="h-11 rounded-xl border border-[#dce8dc] px-3 text-sm font-normal outline-none focus:border-[#276431] focus:ring-4 focus:ring-[#61bb46]/15"/></label>
        <label className="grid gap-1.5 text-sm font-semibold text-[#344639]">Phone number<input name="phone" type="tel" autoComplete="tel" inputMode="tel" maxLength={32} minLength={7} required placeholder="+92 300 1234567" className="h-11 rounded-xl border border-[#dce8dc] px-3 text-sm font-normal outline-none focus:border-[#276431] focus:ring-4 focus:ring-[#61bb46]/15"/></label>
        <label className="grid gap-1.5 text-sm font-semibold text-[#344639]">Email address<input name="email" type="email" autoComplete="email" maxLength={254} required className="h-11 rounded-xl border border-[#dce8dc] px-3 text-sm font-normal outline-none focus:border-[#276431] focus:ring-4 focus:ring-[#61bb46]/15"/></label>
        <label className="grid gap-1.5 text-sm font-semibold text-[#344639]">Role<select value={role} onChange={(event) => {const nextRole=event.target.value as TeamRole;setRole(nextRole);if(nextRole!=="inquiry_officer"){setAssignedAreaIds([]);setAssignedAreaSlugs([]);}setAssignedBranchIds([]);}} aria-describedby="role-fields-help" className="h-11 rounded-xl border border-[#dce8dc] bg-white px-3 text-sm font-normal outline-none focus:border-[#276431] focus:ring-4 focus:ring-[#61bb46]/15">{allowedRoles[actorRole].map((item) => <option key={item} value={item}>{roleTitles[item]}</option>)}</select><span id="role-fields-help" className="text-xs font-normal text-[#718073]">{role === "inquiry_officer" ? "Assign one or more areas in your city to this Inquiry Officer." : role === "rider" ? "This Rider can receive work from any area or branch in the assigned city." : role === "city_manager" ? "Assign one or more eligible branches. This manager retains access across the assigned city." : ""}</span></label>
        {actorRole === "super_admin" ? <label className="grid gap-1.5 text-sm font-semibold text-[#344639]">Assigned city<select value={cityId} onChange={(event) => setCityId(event.target.value)} required className="h-11 rounded-xl border border-[#dce8dc] bg-white px-3 text-sm font-normal outline-none focus:border-[#276431] focus:ring-4 focus:ring-[#61bb46]/15"><option value="">Choose a city</option>{cities.map((city) => <option key={city.city_id} value={city.city_id}>{city.city_name} ({city.province})</option>)}</select></label> : ((actorRole === "admin" || actorRole === "city_manager") && role === "rider" || actorRole === "inquiry_officer") && <label className="grid gap-1.5 text-sm font-semibold text-[#344639]">Assigned city<select defaultValue={assignedCity?.cityId ?? ""} disabled required aria-describedby="assigned-city-help" className="h-11 rounded-xl border border-[#dce8dc] bg-[#f8faf7] px-3 text-sm font-normal text-[#344639] outline-none disabled:cursor-not-allowed"><option value={assignedCity?.cityId ?? ""}>{assignedCity?.cityName ?? "City assignment required"}</option></select><span id="assigned-city-help" className="text-xs font-normal text-[#718073]">Accounts are created in your assigned city.</span></label>}
        {actorRole === "admin" && role === "inquiry_officer" && <fieldset className="grid gap-3 rounded-xl border border-[#e3ebe0] p-4 text-sm sm:col-span-2"><legend className="px-1 font-semibold text-[#344639]">Assigned areas</legend><p className="text-xs font-normal text-[#718073]">Choose areas in {assignedCity?.cityName ?? "your city"}. Selecting a directory area activates it for this city and assigns it to this Inquiry Officer.</p>{areas.filter(area => area.city_id === assignedCity?.cityId).length > 0 && <div className="grid gap-2 sm:grid-cols-2">{areas.filter(area => area.city_id === assignedCity?.cityId).map(area => <label key={area.area_id} className="flex items-center gap-2 font-normal"><input type="checkbox" checked={assignedAreaIds.includes(area.area_id)} onChange={event => setAssignedAreaIds(current => event.target.checked ? [...current, area.area_id] : current.filter(id => id !== area.area_id))}/>{area.area_name}</label>)}</div>}{referenceAreas.length > 0 && <><label className="grid gap-1 text-xs font-semibold text-[#536455]">Search all city directory areas<input type="search" value={areaSearch} onChange={event => setAreaSearch(event.target.value)} placeholder="Type an area name" className="h-10 rounded-lg border border-[#dce8dc] px-3 text-sm font-normal"/></label><div className="grid max-h-64 gap-1 overflow-y-auto rounded-lg border border-[#edf1eb] p-2 sm:grid-cols-2">{referenceAreas.filter(area => area.area_name.toLowerCase().includes(areaSearch.trim().toLowerCase())).slice(0, 150).map(area => <label key={area.area_slug} className="flex items-center gap-2 rounded px-2 py-1.5 text-xs font-normal hover:bg-[#f5faf2]"><input type="checkbox" checked={assignedAreaSlugs.includes(area.area_slug)} onChange={event => setAssignedAreaSlugs(current => event.target.checked ? [...current, area.area_slug] : current.filter(slug => slug !== area.area_slug))}/>{area.area_name}</label>)}{referenceAreas.filter(area => area.area_name.toLowerCase().includes(areaSearch.trim().toLowerCase())).length > 150 && <p className="col-span-full p-2 text-xs text-[#718073]">Showing the first 150 matches. Refine your search to find a specific area.</p>}{referenceAreas.filter(area => area.area_name.toLowerCase().includes(areaSearch.trim().toLowerCase())).length === 0 && <p className="p-2 text-xs text-[#718073]">No matching directory areas.</p>}</div></>}{areas.length === 0 && referenceAreas.length === 0 && <p className="text-xs text-[#718073]">No areas are available for this city yet.</p>}{(assignedAreaIds.length + assignedAreaSlugs.length) > 0 && <p className="text-xs font-medium text-[#276431]">{assignedAreaIds.length + assignedAreaSlugs.length} area{assignedAreaIds.length + assignedAreaSlugs.length === 1 ? "" : "s"} selected</p>}</fieldset>}
        {(actorRole === "admin" || actorRole === "inquiry_officer") && role === "city_manager" && <fieldset className="grid gap-2 rounded-xl border border-[#e3ebe0] p-4 text-sm sm:col-span-2"><legend className="px-1 font-semibold text-[#344639]">Assigned branch</legend><p className="text-xs font-normal text-[#718073]">Select one branch or several active branches {actorRole === "inquiry_officer" ? "within your managed areas" : `in ${assignedCity?.cityName ?? "your city"}`}.</p>{availableBranches.length ? <div className="grid gap-2 sm:grid-cols-2">{availableBranches.map(branch => <label key={branch.branch_id} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-[#e3ebe0] px-3 py-2 font-normal hover:bg-[#f5faf2]"><input type="checkbox" checked={assignedBranchIds.includes(branch.branch_id)} onChange={event => setAssignedBranchIds(current => event.target.checked ? [...current, branch.branch_id] : current.filter(id => id !== branch.branch_id))}/><span>{branch.branch_name}{branch.area_names?.length ? <small className="mt-0.5 block text-xs font-normal text-[#819176]">Area: {branch.area_names.join(", ")}</small> : null}</span></label>)}</div> : <div className="rounded-lg bg-[#f8faf7] p-3 text-xs text-[#718073]"><p>No active branches are available within your managed areas.</p></div>}{assignedBranchIds.length > 0 && <p className="text-xs font-medium text-[#276431]">{assignedBranchIds.length} branch{assignedBranchIds.length === 1 ? "" : "es"} selected</p>}</fieldset>}
<<<<<<< HEAD
=======
        {role === "rider" && <label className="grid gap-1.5 text-sm font-semibold text-[#344639]">Rider type<select value={officerType} onChange={event=>setOfficerType(event.target.value as "collection_officer"|"installation_officer")} className="h-11 rounded-xl border border-[#dce8dc] bg-white px-3 text-sm font-normal outline-none focus:border-[#276431] focus:ring-4 focus:ring-[#61bb46]/15"><option value="collection_officer">Collection Officer</option><option value="installation_officer">Installation Officer</option></select></label>}
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
        {role === "rider" && <p className="rounded-xl bg-[#f2f8ef] p-3 text-sm text-[#536455] sm:col-span-2">City-wide Rider: eligible for assigned work at any area or branch in {assignedCity?.cityName ?? "the selected city"}.</p>}
        {role === "rider" && <label className="grid gap-1.5 text-sm font-semibold text-[#344639]">Employment status<select name="employmentStatus" defaultValue="Active" required className="h-11 rounded-xl border border-[#dce8dc] bg-white px-3 text-sm font-normal outline-none focus:border-[#276431] focus:ring-4 focus:ring-[#61bb46]/15"><option value="Active">Active</option><option value="Inactive">Inactive</option></select></label>}

        <label className="grid gap-1.5 text-sm font-semibold text-[#344639]">Login account status<select name="accountStatus" defaultValue="active" required className="h-11 rounded-xl border border-[#dce8dc] bg-white px-3 text-sm font-normal outline-none focus:border-[#276431] focus:ring-4 focus:ring-[#61bb46]/15"><option value="active">Active</option><option value="inactive">Inactive</option><option value="suspended">Suspended</option></select></label>
        <label className="grid gap-1.5 text-sm font-semibold text-[#344639]">Initial password<input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={1024} required className="h-11 rounded-xl border border-[#dce8dc] px-3 text-sm font-normal outline-none focus:border-[#276431] focus:ring-4 focus:ring-[#61bb46]/15"/><span className="text-xs font-normal text-[#718073]">At least 12 characters.</span></label>
        <label className="grid gap-1.5 text-sm font-semibold text-[#344639]">Confirm password<input name="confirmPassword" type="password" autoComplete="new-password" minLength={12} maxLength={1024} required className="h-11 rounded-xl border border-[#dce8dc] px-3 text-sm font-normal outline-none focus:border-[#276431] focus:ring-4 focus:ring-[#61bb46]/15"/></label>
        <button type="submit" disabled={isSaving || (actorRole === "super_admin" && !cityId) || ((actorRole === "admin" || actorRole === "inquiry_officer") && role === "city_manager" && assignedBranchIds.length === 0) || (actorRole === "admin" && role === "inquiry_officer" && assignedAreaIds.length + assignedAreaSlugs.length === 0)} className="mt-1 h-11 rounded-xl bg-[#276431] px-4 text-sm font-semibold text-white transition hover:bg-[#1e5228] disabled:cursor-wait disabled:opacity-60">{isSaving ? "Saving account..." : `Create ${roleTitles[role]}`}</button>
      </form>
      </div>
    </section>
    <section className="overflow-hidden rounded-2xl border border-[#e3ebe0] bg-white shadow-[0_3px_14px_rgba(28,52,33,.035)]">
<<<<<<< HEAD
      <div className="border-b border-[#e9efe7] bg-gradient-to-r from-[#f2f8ee] to-white p-5 sm:p-6"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-bold text-[#203526]">Team directory</h2><p className="mt-1 text-xs text-[#718073]">{accounts.length} members · {accounts.filter(account=>account.accountStatus==='active').length} active logins</p></div><span className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-[#276431]">{visibleAccounts.length} shown</span></div><div className="mt-5 flex flex-wrap gap-3"><label className="min-w-48 flex-1"><span className="sr-only">Search team</span><input type="search" value={search} onChange={event=>setSearch(event.target.value)} placeholder="Search name, email, city or zone…" className="h-11 w-full rounded-xl border border-[#dce8dc] bg-white px-4 text-sm outline-none focus:border-[#276431]"/></label><label><span className="sr-only">Filter team role</span><select value={roleFilter} onChange={event=>setRoleFilter(event.target.value)} className="h-11 rounded-xl border border-[#dce8dc] bg-white px-3 text-sm text-[#344639]">      <option value="all">All roles</option>{(['City Admin','Branch Admin','Inquiry Officer','Rider'] as const).filter(title=>actorRole==='super_admin'||(actorRole==='admin'?title!=='City Admin':actorRole==='inquiry_officer'?title==='Branch Admin'||title==='Rider':title==='Rider')).map(title=><option key={title}>{title}</option>)}</select></label></div></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-[#f8faf7] text-[10px] font-bold uppercase tracking-wider text-[#657568]"><tr>{['Member','Role','City / Assignment','Phone','Login status','Actions'].map(title=><th key={title} scope="col" className="px-5 py-3.5">{title}</th>)}</tr></thead><tbody className="divide-y divide-[#edf1eb]">{visibleAccounts.map(account=><tr key={account.id} className="transition hover:bg-[#f8fbf6]"><td className="px-5 py-4"><div className="flex items-center gap-3"><span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-2xl bg-[#edf5e7] text-xs font-bold text-[#276431]">{account.name.split(' ').filter(Boolean).map(word=>word[0]).slice(0,2).join('')}</span><div><b className="block text-[#203526]">{account.name}</b><span className="mt-1 block text-xs text-[#718073]">{account.email}</span></div></div></td><td className="px-5 py-4"><span className={`whitespace-nowrap rounded-full px-2.5 py-1.5 text-xs font-semibold ${account.role==='Rider'?'bg-[#edf4ff] text-[#3263a5]':account.role==='City Admin'?'bg-[#edf5e7] text-[#276431]':'bg-[#f2edfa] text-[#74579d]'}`}>{account.role}</span></td><td className="px-5 py-4 text-[#536455]">{account.cityName||'—'}{actorRole!=='super_admin'&&account.branchName&&<small className="mt-1 block text-[#74579d]">Branch: {account.branchName}</small>}{account.zone&&<small className="mt-1 block text-[#819176]">Zone: {account.zone}</small>}{(account.assignedAreas ?? []).length>0&&<small className="mt-1 block text-[#276431]">Areas: {(account.assignedAreas ?? []).join(", ")}</small>}</td><td className="px-5 py-4 text-xs text-[#657568]">{account.phone||'—'}</td><td className="px-5 py-4"><span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${account.accountStatus==='active'?'bg-[#e9f4e4] text-[#32723a]':'bg-[#fff1e4] text-[#a46b2c]'}`}><i className="size-1.5 rounded-full bg-current"/>{account.accountStatus[0].toUpperCase()+account.accountStatus.slice(1)}</span>{account.employmentStatus&&account.employmentStatus.toLowerCase()!==account.accountStatus&&<small className="mt-1.5 block text-xs text-[#718073]">Employment: {account.employmentStatus}</small>}</td><td className="px-5 py-4">{canDelete(account)?<div className="flex gap-2"><button type="button" onClick={()=>setEditingAccount(account)} aria-label={`Edit ${account.name}`} className="rounded-lg border border-[#dce8dc] px-3 py-2 text-xs font-semibold text-[#276431] hover:bg-[#edf5e7]">Edit</button><button type="button" onClick={()=>{setDeletingAccount(account);setDeleteStep(1);setTypedEmail('');setDeleteError('');}} aria-label={`Delete ${account.name}`} className="rounded-lg border border-[#efd4d1] px-3 py-2 text-xs font-semibold text-[#a9483f] hover:bg-[#fbeceb]">Delete</button></div>:<span className="text-xs text-[#819176]">View only</span>}</td></tr>)}{visibleAccounts.length===0&&<tr><td colSpan={6} className="px-5 py-14 text-center text-[#718073]">No team accounts match your filters.</td></tr>}</tbody></table></div>
=======
      <div className="border-b border-[#e9efe7] bg-gradient-to-r from-[#f2f8ee] to-white p-5 sm:p-6"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-bold text-[#203526]">Team directory</h2><p className="mt-1 text-xs text-[#718073]">{accounts.length} members · {accounts.filter(account=>account.accountStatus==='active').length} active logins</p></div><span className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-[#276431]">{visibleAccounts.length} shown</span></div><div className="mt-5 flex flex-wrap gap-3"><label className="min-w-48 flex-1"><span className="sr-only">Search team</span><input type="search" value={search} onChange={event=>setSearch(event.target.value)} placeholder="Search name, email, city or zone…" className="h-11 w-full rounded-xl border border-[#dce8dc] bg-white px-4 text-sm outline-none focus:border-[#276431]"/></label><label><span className="sr-only">Filter team role</span><select value={roleFilter} onChange={event=>setRoleFilter(event.target.value)} className="h-11 rounded-xl border border-[#dce8dc] bg-white px-3 text-sm text-[#344639]">      <option value="all">All roles</option>{(['City Admin','Branch Admin','Inquiry Officer','Collection Officer','Installation Officer'] as const).filter(title=>actorRole==='super_admin'||(actorRole==='admin'?title!=='City Admin':actorRole==='inquiry_officer'?title==='Branch Admin'||title==='Collection Officer'||title==='Installation Officer':title==='Collection Officer'||title==='Installation Officer')).map(title=><option key={title}>{title}</option>)}</select></label></div></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-[#f8faf7] text-[10px] font-bold uppercase tracking-wider text-[#657568]"><tr>{['Member','Role','City / Assignment','Phone','Login status','Actions'].map(title=><th key={title} scope="col" className="px-5 py-3.5">{title}</th>)}</tr></thead><tbody className="divide-y divide-[#edf1eb]">{visibleAccounts.map(account=><tr key={account.id} className="transition hover:bg-[#f8fbf6]"><td className="px-5 py-4"><div className="flex items-center gap-3"><span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-2xl bg-[#edf5e7] text-xs font-bold text-[#276431]">{account.name.split(' ').filter(Boolean).map(word=>word[0]).slice(0,2).join('')}</span><div><b className="block text-[#203526]">{account.name}</b><span className="mt-1 block text-xs text-[#718073]">{account.email}</span></div></div></td><td className="px-5 py-4"><span className={`whitespace-nowrap rounded-full px-2.5 py-1.5 text-xs font-semibold ${account.role==='Collection Officer'||account.role==='Installation Officer'?'bg-[#edf4ff] text-[#3263a5]':account.role==='City Admin'?'bg-[#edf5e7] text-[#276431]':'bg-[#f2edfa] text-[#74579d]'}`}>{account.role}</span></td><td className="px-5 py-4 text-[#536455]">{account.cityName||'—'}{actorRole!=='super_admin'&&account.branchName&&<small className="mt-1 block text-[#74579d]">Branch: {account.branchName}</small>}{account.zone&&<small className="mt-1 block text-[#819176]">Zone: {account.zone}</small>}{(account.assignedAreas ?? []).length>0&&<small className="mt-1 block text-[#276431]">Areas: {(account.assignedAreas ?? []).join(", ")}</small>}</td><td className="px-5 py-4 text-xs text-[#657568]">{account.phone||'—'}</td><td className="px-5 py-4"><span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${account.accountStatus==='active'?'bg-[#e9f4e4] text-[#32723a]':'bg-[#fff1e4] text-[#a46b2c]'}`}><i className="size-1.5 rounded-full bg-current"/>{account.accountStatus[0].toUpperCase()+account.accountStatus.slice(1)}</span>{account.employmentStatus&&account.employmentStatus.toLowerCase()!==account.accountStatus&&<small className="mt-1.5 block text-xs text-[#718073]">Employment: {account.employmentStatus}</small>}</td><td className="px-5 py-4">{canDelete(account)?<div className="flex gap-2"><button type="button" onClick={()=>setEditingAccount(account)} aria-label={`Edit ${account.name}`} className="rounded-lg border border-[#dce8dc] px-3 py-2 text-xs font-semibold text-[#276431] hover:bg-[#edf5e7]">Edit</button><button type="button" onClick={()=>{setDeletingAccount(account);setDeleteStep(1);setTypedEmail('');setDeleteError('');}} aria-label={`Delete ${account.name}`} className="rounded-lg border border-[#efd4d1] px-3 py-2 text-xs font-semibold text-[#a9483f] hover:bg-[#fbeceb]">Delete</button></div>:<span className="text-xs text-[#819176]">View only</span>}</td></tr>)}{visibleAccounts.length===0&&<tr><td colSpan={6} className="px-5 py-14 text-center text-[#718073]">No team accounts match your filters.</td></tr>}</tbody></table></div>
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
    </section>
    {editingAccount&&<EditTeamAccount key={editingAccount.id} account={editingAccount} onClose={()=>setEditingAccount(null)} onSaved={updated=>{setAccounts(current=>current.map(account=>account.id===updated.id?updated:account));setEditingAccount(null);setMessage(`${updated.name}'s account was updated.`);setIsError(false);}}/>}
    {deletingAccount && <div className="fixed inset-0 z-50 grid place-items-center bg-[#142019]/55 p-4" role="presentation"><section role="dialog" aria-modal="true" aria-labelledby="delete-account-title" className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"><p className="text-xs font-bold uppercase tracking-[.12em] text-[#a9483f]">Confirmation {deleteStep} of 2</p><h2 id="delete-account-title" className="mt-2 text-xl font-bold text-[#203526]">Remove {deletingAccount.name}?</h2>{deleteStep === 1 ? <><p className="mt-3 text-sm leading-6 text-[#657568]">This disables sign-in and removes the account from active team access. Its historical collections and audit references will be preserved.</p><div className="mt-4 rounded-xl bg-[#f8faf7] p-4 text-sm"><b className="text-[#203526]">{deletingAccount.role}</b><p className="mt-1 text-[#657568]">{deletingAccount.email} · {deletingAccount.cityName || "No city"}</p></div><div className="mt-6 flex justify-end gap-3"><button type="button" onClick={() => setDeletingAccount(null)} className="rounded-lg border border-[#dce8dc] px-4 py-2.5 text-sm font-semibold text-[#536455]">Cancel</button><button type="button" onClick={() => setDeleteStep(2)} className="rounded-lg bg-[#a9483f] px-4 py-2.5 text-sm font-semibold text-white">Continue</button></div></> : <><p className="mt-3 text-sm leading-6 text-[#657568]">To confirm, type this account&apos;s email address: <b className="text-[#203526]">{deletingAccount.email}</b></p><input autoFocus type="email" value={typedEmail} onChange={(event) => setTypedEmail(event.target.value)} aria-label="Type the account email to confirm" className="mt-4 h-11 w-full rounded-xl border border-[#dce8dc] px-3 text-sm outline-none focus:border-[#a9483f] focus:ring-4 focus:ring-[#a9483f]/10"/><p role="alert" className="mt-2 min-h-5 text-sm text-[#a9483f]">{deleteError}</p><div className="mt-4 flex justify-end gap-3"><button type="button" disabled={isDeleting} onClick={() => { setDeleteStep(1); setTypedEmail(""); setDeleteError(""); }} className="rounded-lg border border-[#dce8dc] px-4 py-2.5 text-sm font-semibold text-[#536455]">Back</button><button type="button" disabled={isDeleting} onClick={() => setDeletingAccount(null)} className="rounded-lg border border-[#dce8dc] px-4 py-2.5 text-sm font-semibold text-[#536455]">Cancel</button><button type="button" disabled={isDeleting || typedEmail.trim().toLowerCase() !== deletingAccount.email.toLowerCase()} onClick={deleteAccount} className="rounded-lg bg-[#a9483f] px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">{isDeleting ? "Removing…" : "Delete account"}</button></div></>}</section></div>}
  </div>;
}
