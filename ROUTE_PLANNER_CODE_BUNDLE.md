> Archived snapshot: this bundle describes the former embedded-map planner. The current route planner is in `components/dashboard/inquiry-route-planner.tsx` and generates ordered Google Maps directions links.

app/dashboard/inquiry/routes/page.tsx => code
````
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import DashboardSkeleton from "@/components/dashboard/dashboard-skeleton";
import PageHeading from "@/components/dashboard/page-heading";
import InquiryRoutePlanner from "@/components/dashboard/inquiry-route-planner";
import { isCurrentLoginSession } from "@/lib/admin-accounts";
import { listInquiryPlannedRoutes, listInquiryRouteAreas } from "@/lib/inquiry-routes";
import { SESSION_COOKIE_NAME, verifyUserSession } from "@/lib/session";

export default function InquiryRoutePlannerPage() {
  return <Suspense fallback={<DashboardSkeleton />}><InquiryRoutePlannerContent /></Suspense>;
}

async function InquiryRoutePlannerContent() {
  await connection();
  const cookieStore = await cookies();
  const session = verifyUserSession(cookieStore.get(SESSION_COOKIE_NAME)?.value);
  if (!session || session.role !== "inquiry_officer" || !await isCurrentLoginSession(session)) redirect("/sign-in");
  if (!session.cityId) redirect("/sign-in");

  const [areas, routes] = await Promise.all([
    listInquiryRouteAreas(session.userId, session.cityId),
    listInquiryPlannedRoutes(session.userId, session.cityId),
  ]);

  return <div className="space-y-6">
    <PageHeading eyebrow="Inquiry Officer · Map operations" title="Route Planner" description="Plan ordered Rider stops on the map and assign collection or field activities within your active assigned areas." />
    <InquiryRoutePlanner areas={areas} initialRoutes={routes}/>
  </div>;
}

````

components/dashboard/inquiry-route-planner.tsx => code
````
"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { InquiryPlannedRoute, InquiryRouteArea, InquiryRouteBox, InquiryRouteBranch, InquiryRouteDemoAnchor, InquiryRouteRider } from "@/lib/inquiry-routes";

const RouteMap = dynamic(() => import("./inquiry-route-map-canvas"), {
  ssr: false,
  loading: () => <div className="grid h-[420px] place-items-center rounded-2xl bg-[#06241e] text-sm text-[#b0cebd] sm:h-[560px]">Loading route map…</div>,
});

type DemoRouteBranch = { branch: InquiryRouteBranch; rider: InquiryRouteRider; boxes: InquiryRouteBox[] };
type RouteOptions = { area: InquiryRouteArea; branches: InquiryRouteBranch[]; riders: InquiryRouteRider[]; boxes: InquiryRouteBox[]; demoAnchors?: InquiryRouteDemoAnchor[]; demoBranches?: DemoRouteBranch[] };
const field = "h-11 w-full rounded-xl border border-[#dce8dc] bg-white px-3 text-sm font-normal text-[#203526] outline-none focus:border-[#276431] focus:ring-4 focus:ring-[#61bb46]/15 disabled:bg-[#f5f7f3]";
const taskTypes = ["Scheduled Collection", "Box Verification", "Follow-up Visit"] as const;

function buildDemoBranches(area: InquiryRouteArea, anchors: InquiryRouteDemoAnchor[]): DemoRouteBranch[] {
<<<<<<< HEAD
  const demoRider = { rider_id: "DEMO-RIDER", rider_name: "Demo Rider" };
=======
  const demoRider = { rider_id: "DEMO-RIDER", rider_name: "Demo Rider", officer_type: "collection_officer" };
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
  return Array.from({ length: 3 }, (_, branchIndex) => {
    const branch = { branch_id: `DMB-${String(branchIndex + 1).padStart(2, "0")}`, branch_name: `Demo Branch ${branchIndex + 1} · ${area.area_name}` };
    const boxes = anchors.length ? Array.from({ length: 12 }, (_, boxIndex): InquiryRouteBox => {
      const anchor = anchors[(branchIndex * 12 + boxIndex) % anchors.length];
      const angle = (boxIndex * 2.399963 + branchIndex * 1.37) % (Math.PI * 2);
      const distance = 0.0005 + (((boxIndex * 7 + branchIndex * 11) % 12) / 12) * 0.004;
      return {
        box_id: `DMBX-${branchIndex + 1}-${String(boxIndex + 1).padStart(2, "0")}`,
        area_id: area.area_id,
        area_name: area.area_name,
        branch_id: branch.branch_id,
        branch_name: branch.branch_name,
        latitude: Number((anchor.latitude + Math.cos(angle) * distance).toFixed(6)),
        longitude: Number((anchor.longitude + Math.sin(angle) * distance).toFixed(6)),
        location_description: anchor.is_approximate
          ? `${branch.branch_name} · active demo box near ${anchor.location_description || area.area_name} (approximate)`
          : `${branch.branch_name} · active demo box near ${anchor.location_description || area.area_name}`,
      };
    }) : [];
    return { branch, rider: demoRider, boxes };
  });
}

export default function InquiryRoutePlanner({ areas, initialRoutes }: { areas: InquiryRouteArea[]; initialRoutes: InquiryPlannedRoute[] }) {
  const router = useRouter();
  const optionsRequest = useRef(0);
  const [areaId, setAreaId] = useState("");
  const [branchId, setBranchId] = useState("");
  const [riderId, setRiderId] = useState("");
  const [routeDate, setRouteDate] = useState("");
  const [taskType, setTaskType] = useState<(typeof taskTypes)[number]>(taskTypes[0]);
  const [notes, setNotes] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [routeShown, setRouteShown] = useState(false);
  const [options, setOptions] = useState<RouteOptions | null>(null);
  const selectedDemoBranch = options?.demoBranches?.find(item => item.branch.branch_id === branchId) ?? null;
  const isDemoBranch = selectedDemoBranch !== null;
  const [routes, setRoutes] = useState(initialRoutes);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [mapStatus, setMapStatus] = useState("Waiting for an assigned area.");
  const [roadRouteStatus, setRoadRouteStatus] = useState("");
  const locatedBoxes = useMemo(() => options?.boxes.filter(box => box.latitude !== null && box.longitude !== null) ?? [], [options]);
  const mapBoxes = useMemo(() => {
    if (selectedDemoBranch) return selectedDemoBranch.boxes.filter(box => box.latitude !== null && box.longitude !== null);
    if (areaId && !branchId) return options?.demoBranches?.flatMap(item => item.boxes)
      .filter(box => box.latitude !== null && box.longitude !== null) ?? [];
    return locatedBoxes;
  }, [areaId, branchId, locatedBoxes, options, selectedDemoBranch]);
  const unlocatedCount = (options?.boxes.length ?? 0) - locatedBoxes.length;
  const activeSelectedIds = selectedIds;
  const routeBoxes = activeSelectedIds.map(id => locatedBoxes.find(box => box.box_id === id)).filter((box): box is InquiryRouteBox => Boolean(box));
  const availableBoxes = branchId ? locatedBoxes : mapBoxes;
  const eligibleRiders = options?.riders ?? [];

  async function loadOptions(nextAreaId: string, nextBranchId: string | null) {
    const requestId = ++optionsRequest.current;
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ areaId: nextAreaId });
      if (nextBranchId) params.set("branchId", nextBranchId);
      const response = await fetch(`/api/dashboard/inquiry/routes/options?${params}`, { cache: "no-store" });
      const result = await response.json() as RouteOptions & { error?: string };
      if (!response.ok) throw new Error(result.error || "Could not load route options.");
      if (requestId !== optionsRequest.current) return;
      setOptions(current => ({
        ...result,
        demoBranches: nextBranchId ? current?.demoBranches : buildDemoBranches(result.area, result.demoAnchors ?? []),
      }));
      if (nextBranchId) setMapStatus(`${result.boxes.length} active stops loaded for the selected branch.`);
      else {
        const demoBranches = buildDemoBranches(result.area, result.demoAnchors ?? []);
        const demoCount = demoBranches.reduce((count, item) => count + item.boxes.length, 0);
        setMapStatus(demoCount ? `${demoCount} demo locations loaded across three branches.` : "No demo coordinates are available for this assigned area.");
      }
    } catch (loadError) {
      if (requestId !== optionsRequest.current) return;
      setOptions(null);
      setError(loadError instanceof Error ? loadError.message : "Could not load route options.");
      setMapStatus("Could not load map locations.");
    } finally {
      if (requestId === optionsRequest.current) setLoading(false);
    }
  }

  function chooseArea(nextAreaId: string) {
    setAreaId(nextAreaId);
    setBranchId("");
    setRiderId("");
    setSelectedIds([]);
    setRouteShown(false);
    setOptions(null);
    setError("");
    setMessage("");
    setRoadRouteStatus("");
    if (nextAreaId) {
      setMapStatus("Loading assigned area and demo locations…");
      void loadOptions(nextAreaId, null);
    } else { optionsRequest.current += 1; setLoading(false); setMapStatus("Waiting for an assigned area."); }
  }

  function chooseBranch(nextBranchId: string) {
    setBranchId(nextBranchId);
    setRiderId("");
    setSelectedIds([]);
    setRouteShown(false);
    setError("");
    setMessage("");
    setRoadRouteStatus("");
    const demo = options?.demoBranches?.find(item => item.branch.branch_id === nextBranchId);
    if (demo) {
      optionsRequest.current += 1;
      setLoading(false);
      setSelectedIds([]);
      setRiderId(demo.rider.rider_id);
      setOptions(current => current ? { ...current, riders: [demo.rider], boxes: demo.boxes } : current);
      setMapStatus(`${demo.boxes.length} demo stops available. Select stops to plan the route.`);
      setRoadRouteStatus("");
      return;
    }
    if (areaId && nextBranchId) {
      setMapStatus("Loading active branch stops…");
      setOptions(current => current ? { ...current, boxes: [], riders: [] } : current);
      void loadOptions(areaId, nextBranchId);
    }
    else { optionsRequest.current += 1; setLoading(false); setMapStatus("Choose an area and branch to load stops."); setOptions(current => current ? { ...current, boxes: [], riders: [] } : current); }
  }

  function toggleStop(boxId: string) {
    if (!branchId) {
      setMessage("Choose a demo branch first to select its stops.");
      return;
    }
    setMessage("");
    setRouteShown(false);
    setSelectedIds(current => current.includes(boxId) ? current.filter(id => id !== boxId) : [...current, boxId]);
    if (isDemoBranch) setRoadRouteStatus("Stops updated. Choose Show route to display the route.");
  }

  function moveStop(index: number, offset: -1 | 1) {
    setRouteShown(false);
    setSelectedIds(current => {
      const nextIndex = index + offset;
      if (nextIndex < 0 || nextIndex >= current.length) return current;
      const next = [...current];
      [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
      return next;
    });
    if (isDemoBranch) setRoadRouteStatus("Stop order updated. Choose Show route to display the route.");
  }

  function showRoute() {
    if (!options || !areaId || !branchId || !riderId || activeSelectedIds.length < 2 || (!isDemoBranch && !routeDate)) return;
    setRouteShown(true);
    setMessage(isDemoBranch ? `Demo route shown with ${activeSelectedIds.length} stops. Nothing was saved or assigned.` : "Route preview shown on the map. Assign it when you are ready.");
    setRoadRouteStatus(isDemoBranch ? "Preparing the selected demo stop sequence…" : "Selected route displayed on the map.");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!options || !routeShown || !areaId || !branchId || !riderId || (!isDemoBranch && !routeDate) || activeSelectedIds.length < 2) return;
    if (isDemoBranch) {
      setMessage(`Demo route preview is visible with ${activeSelectedIds.length} stops. Nothing was saved or assigned.`);
      return;
    }
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/dashboard/inquiry/routes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ areaId, branchId, riderId, routeDate, taskType, notes, boxIds: activeSelectedIds }),
      });
      const result = await response.json() as { routeId?: string; assignedStops?: number; error?: string };
      if (!response.ok || !result.routeId) throw new Error(result.error || "Could not assign this route.");
      const selectedRider = eligibleRiders.find(rider => rider.rider_id === riderId);
      const selectedBranch = options.branches.find(branch => branch.branch_id === branchId);
      setRoutes(current => [{
        route_id: result.routeId!,
        area_name: options.area.area_name,
        branch_name: selectedBranch?.branch_name ?? "Selected branch",
        rider_name: selectedRider?.rider_name ?? "Selected Rider",
        route_date: routeDate,
        route_notes: notes.trim() || null,
        box_ids: activeSelectedIds,
        stop_count: result.assignedStops ?? activeSelectedIds.length,
        completed_count: 0,
      }, ...current].slice(0, 50));
      setMessage(`Route ${result.routeId} assigned to ${selectedRider?.rider_name ?? "the Rider"} with ${result.assignedStops ?? activeSelectedIds.length} ordered stops.`);
      setSelectedIds([]);
      setRouteShown(false);
      setNotes("");
      router.refresh();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Could not assign this route.");
    } finally {
      setSaving(false);
    }
  }

  return <div className="space-y-6">
    <form onSubmit={submit} className="space-y-5 rounded-2xl border border-[#e3ebe0] bg-white p-5 shadow-[0_3px_14px_rgba(28,52,33,.035)] sm:p-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <h2 className="text-sm font-bold text-[#203526] sm:col-span-2 xl:col-span-4">1. Choose the area, branch, and Rider</h2>
        <label className="grid gap-1.5 text-sm font-semibold text-[#344639]">Assigned area
          <select value={areaId} onChange={event => chooseArea(event.target.value)} required className={field}>
            <option value="">Choose one of your active areas</option>
            {areas.map(area => <option key={area.area_id} value={area.area_id}>{area.area_name}</option>)}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm font-semibold text-[#344639]">Branch
          <select value={branchId} onChange={event => chooseBranch(event.target.value)} required disabled={!areaId || loading || !options} className={field}>
            <option value="">{areaId ? "Choose an eligible branch" : "Choose an area first"}</option>
            {options?.branches.map(branch => <option key={branch.branch_id} value={branch.branch_id}>{branch.branch_name}</option>)}
            {options?.demoBranches?.map(item => <option key={item.branch.branch_id} value={item.branch.branch_id}>{item.branch.branch_name} · Demo only</option>)}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm font-semibold text-[#344639]">Assigned Rider
          <select value={riderId} onChange={event => { setRiderId(event.target.value); setRouteShown(false); }} required disabled={!branchId || loading || !eligibleRiders.length} className={field}>
            <option value="">{branchId ? "Choose a Rider assigned to this branch" : "Choose a branch first"}</option>
<<<<<<< HEAD
            {eligibleRiders.map(rider => <option key={rider.rider_id} value={rider.rider_id}>{rider.rider_name}{isDemoBranch ? " · Demo only" : ""}</option>)}
=======
            {eligibleRiders.map(rider => <option key={rider.rider_id} value={rider.rider_id}>{rider.rider_name} · {rider.officer_type.replaceAll("_", " ")}{isDemoBranch ? " · Demo only" : ""}</option>)}
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
          </select>
        </label>
        {!isDemoBranch && <>
          <h2 className="text-sm font-bold text-[#203526] sm:col-span-2 xl:col-span-4">2. Add the route details</h2>
          <label className="grid gap-1.5 text-sm font-semibold text-[#344639]">Route date
          <input type="date" value={routeDate} onChange={event => { setRouteDate(event.target.value); setRouteShown(false); }} required={!isDemoBranch} className={field}/>
          </label>
        </>}
        {isDemoBranch && <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 sm:col-span-2 xl:col-span-4">2. Route details: demo routes are previews, so a date and activity are not saved.</p>}
        {!isDemoBranch && <details className="rounded-xl border border-[#e3ebe0] p-3 text-sm sm:col-span-2 xl:col-span-4">
          <summary className="cursor-pointer font-semibold text-[#344639]">Optional activity and notes</summary>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1.5 font-semibold text-[#344639]">Activity
              <select value={taskType} onChange={event => setTaskType(event.target.value as (typeof taskTypes)[number])} className={field}>
                {taskTypes.map(type => <option key={type} value={type}>{type}</option>)}
              </select>
            </label>
            <label className="grid gap-1.5 font-semibold text-[#344639]">Route notes
              <input value={notes} onChange={event => setNotes(event.target.value)} maxLength={500} placeholder="Optional instructions for the Rider" className={field}/>
            </label>
          </div>
        </details>}
      </div>

      {areas.length === 0 && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">No active database areas are assigned to your account. Ask your City Admin to assign a real area to plan routes.</p>}
      {isDemoBranch && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Demo preview for your real assigned area, {options?.area.area_name}. Active demo boxes and locations are generated in memory and are never saved or assigned. Locations use mapped boxes when available, otherwise an approximate area or city reference point.</p>}
      {areaId && options && !branchId && mapBoxes.length > 0 && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Map preview: {mapBoxes.length} active demo boxes across the three demo branches in {options.area.area_name}. Choose a demo branch to plan a route from its stops. This data is not saved.</p>}
      {isDemoBranch && !locatedBoxes.length && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">No map coordinates are available for this area or its city reference, so demo locations cannot be placed on the map yet.</p>}
      {areaId && options && options.branches.length === 0 && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">No active database branches are assigned to this area. Demo branches are available for route previews.</p>}
      {branchId && options && eligibleRiders.length === 0 && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">No active Riders are assigned to this branch. <Link href="/dashboard/inquiry/team" className="font-bold underline">Create or assign a Rider</Link>.</p>}
      {loading && <p role="status" className="text-sm text-[#718073]">Loading the assigned area, branches, Riders, and mapped stops…</p>}
      {error && <p role="alert" className="rounded-xl bg-[#fbeceb] p-3 text-sm text-[#913a34]">{error}</p>}
      {message && <p role="status" className="rounded-xl bg-[#edf6e9] p-3 text-sm text-[#276431]">{message}</p>}
      <div className="grid gap-2 rounded-xl border border-[#e3ebe0] bg-[#f8faf6] p-3 text-xs text-[#536455] sm:grid-cols-2" aria-live="polite">
        <p><span className="font-bold text-[#203526]">Planner:</span> {saving ? "Assigning route…" : loading ? "Loading assigned route data…" : error ? "Needs attention; see the message above." : !areaId ? "Choose an assigned area." : !branchId ? "Choose a branch to load route stops." : !riderId ? "Choose a Rider for this branch." : activeSelectedIds.length < 2 ? "Select at least two mapped stops." : !isDemoBranch && !routeDate ? "Choose a route date." : routeShown ? "Route shown on the map." : "Select stops, then choose Show route."}</p>
        <p><span className="font-bold text-[#203526]">Map:</span> {roadRouteStatus || mapStatus}</p>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(300px,.8fr)]">
        <section aria-label="Route map" className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div><h2 className="font-bold text-[#203526]">Rider route map</h2><p className="mt-1 text-xs text-[#718073]">Select stops from the list, then choose Show route to draw the visit order.</p></div>
            <span className="rounded-full bg-[#edf5e7] px-3 py-1 text-xs font-bold text-[#276431]">{routeShown ? `${activeSelectedIds.length} stops on route` : "Route not shown"}</span>
          </div>
          <RouteMap
            key={`${areaId || "unselected"}:${branchId || "all"}`}
            boxes={mapBoxes}
            selectedIds={routeShown ? activeSelectedIds : []}
            onToggle={toggleStop}
            roadRouting={routeShown && isDemoBranch}
            onMapStatusChange={setMapStatus}
            onRoadRouteStatusChange={setRoadRouteStatus}
            instruction={!branchId && mapBoxes.length
              ? "Area preview: sample boxes from all demo branches. Choose a demo branch to preview its route."
              : isDemoBranch
                ? routeShown
                  ? "Demo route shown in stop order. Change stops on the right and show it again."
                  : "Choose stops on the right, then press Show route."
                : activeSelectedIds.length === 1
                  ? "Add another stop to draw a route line."
                  : routeShown ? "Route shown in the selected visit order." : "Select stops on the right, then press Show route."}
            emptyMessage={isDemoBranch && !locatedBoxes.length
              ? "This assigned area has no mapped box locations to anchor demo stops."
              : !areaId
              ? "Choose an assigned area and branch to load mapped stops."
              : !branchId
                ? "Demo locations are not available for this assigned area."
              : options?.boxes.length
                ? "Active stops need map coordinates before they can be routed."
                : "No active stops are linked to this area and branch yet."}
          />
          <p className="mt-3 rounded-xl border border-[#e3ebe0] bg-white p-3 text-xs text-[#718073]">{isDemoBranch ? "Demo locations are temporary and are not saved." : "Select the ordered stops from the list to preview and assign this route."}</p>
          {branchId && options && options.boxes.length === 0 && !isDemoBranch && <p className="mt-2 text-xs text-amber-800">No active donation boxes are linked to this area and branch. Ask your City Admin to check area, branch, and box assignments.</p>}
          {branchId && unlocatedCount > 0 && <p className="mt-2 text-xs text-amber-800">{unlocatedCount} active box{unlocatedCount === 1 ? " is" : "es are"} missing map coordinates and cannot be added to a route until located.</p>}
        </section>
        <aside className="min-w-0 space-y-4">
          <section className="rounded-xl border border-[#e3ebe0] bg-white p-4">
            <h2 className="font-bold text-[#203526]">3. Select stops ({availableBoxes.length} available)</h2>
            <p className="mt-1 text-xs text-[#718073]">Choose the mapped boxes this Rider should visit.</p>
            <div className="mt-3 max-h-64 space-y-1 overflow-y-auto">
              {availableBoxes.map(box => <label key={box.box_id} className={`flex items-start gap-2 rounded-lg px-2 py-2 text-xs ${branchId ? "cursor-pointer hover:bg-[#f5faf2]" : "opacity-75"}`}>
                <input type="checkbox" checked={activeSelectedIds.includes(box.box_id)} disabled={!branchId} onChange={() => toggleStop(box.box_id)} className="mt-0.5 accent-[#276431]"/>
                <span><b className="text-[#203526]">{box.box_id}</b><small className="block text-[#718073]">{box.location_description}</small></span>
              </label>)}
              {!branchId && availableBoxes.length > 0 && <p className="p-3 text-xs text-[#718073]">Choose a demo branch to enable its stops.</p>}
              {branchId && locatedBoxes.length === 0 && <p className="p-3 text-xs text-[#718073]">No active boxes in this branch have map coordinates yet.</p>}
            </div>
          </section>
          <section className={`rounded-xl border p-4 ${isDemoBranch ? "border-amber-200 bg-amber-50" : "border-[#e3ebe0] bg-[#fbfcf9]"}`}>
            <h2 className="font-bold text-[#203526]">4. Review the stop order</h2>
            <p className="mt-1 text-xs text-[#536455]">Use the arrows to set visit order. The Show route button is below this list.</p>
            <ol className="mt-3 max-h-72 space-y-2 overflow-y-auto">
              {routeBoxes.map((box, index) => <li key={box.box_id} className="flex items-center gap-2 rounded-lg border border-[#e3ebe0] bg-white p-2.5">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#276431] text-xs font-bold text-white">{index + 1}</span>
                <span className="min-w-0 flex-1"><b className="block text-xs text-[#203526]">{box.box_id}</b><small className="block truncate text-[10px] text-[#718073]">{box.location_description}</small></span>
                <button type="button" aria-label={`Move ${box.box_id} earlier`} disabled={index === 0} onClick={() => moveStop(index, -1)} className="rounded px-2 py-1 text-sm font-bold text-[#276431] disabled:opacity-30">↑</button>
                <button type="button" aria-label={`Move ${box.box_id} later`} disabled={index === routeBoxes.length - 1} onClick={() => moveStop(index, 1)} className="rounded px-2 py-1 text-sm font-bold text-[#276431] disabled:opacity-30">↓</button>
                <button type="button" aria-label={`Remove ${box.box_id} from route`} onClick={() => toggleStop(box.box_id)} className="rounded-lg border border-[#e4b9b3] px-2 py-1 text-xs font-bold text-[#913a34]">Remove</button>
              </li>)}
              {!routeBoxes.length && <li className="rounded-lg bg-white p-3 text-xs text-[#718073]">No stops selected yet. Select at least two mapped stops above.</li>}
            </ol>
            <button type="button" onClick={showRoute} disabled={loading || !areaId || !branchId || !riderId || activeSelectedIds.length < 2 || (!isDemoBranch && !routeDate)} className="mt-4 h-11 w-full rounded-xl bg-[#276431] px-5 text-sm font-bold text-white hover:bg-[#1e5228] disabled:cursor-not-allowed disabled:opacity-50">{routeShown ? "Show route again" : "Show route"}</button>
            {routeShown && !isDemoBranch && <button type="submit" disabled={saving || loading} className="mt-2 h-11 w-full rounded-xl border border-[#276431] bg-white px-5 text-sm font-bold text-[#276431] hover:bg-[#f5faf2] disabled:cursor-not-allowed disabled:opacity-50">{saving ? "Assigning route…" : "Assign route to Rider"}</button>}
            {isDemoBranch && <p className="mt-2 text-xs text-[#718073]">Demo routes are shown only; they are never saved or assigned.</p>}
          </section>
        </aside>
      </div>
    </form>

    <section className="overflow-hidden rounded-2xl border border-[#e3ebe0] bg-white">
      <div className="border-b border-[#e9efe7] p-5"><h2 className="text-lg font-bold text-[#203526]">Routes you planned</h2><p className="mt-1 text-sm text-[#718073]">Route stops and completion status for your assigned areas.</p></div>
      <div className="divide-y divide-[#edf1eb]">
        {routes.map(route => <article key={route.route_id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div><p className="font-bold text-[#203526]">{route.route_id} · {route.area_name} · {route.branch_name}</p><p className="mt-1 text-xs text-[#718073]">{route.route_date} · {route.rider_name} · {route.stop_count} stops{route.route_notes ? ` · ${route.route_notes}` : ""}</p><p className="mt-1 text-xs text-[#718073]">Stop order: {route.box_ids.join(" → ")}</p></div>
          <span className="rounded-full bg-[#edf5e7] px-3 py-1.5 text-xs font-bold text-[#276431]">{route.completed_count}/{route.stop_count} completed</span>
        </article>)}
        {!routes.length && <p className="p-8 text-center text-sm text-[#718073]">No routes have been assigned by you yet.</p>}
      </div>
    </section>
  </div>;
}

````

components/dashboard/inquiry-route-map-canvas.tsx => code
````
"use client";

import { useEffect, useRef, useState } from "react";
import type { Feature, FeatureCollection, LineString, Point } from "geojson";
import type { GeoJSONSource, Map as LibreMap } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { InquiryRouteBox } from "@/lib/inquiry-routes";
import { getDemoRoadRoute } from "@/lib/demo-road-route";
import InquiryRouteMapFallback from "./inquiry-route-map-fallback";

type BoxPoint = { boxId: string; stopOrder: number };
type Props = { boxes: InquiryRouteBox[]; selectedIds: string[]; onToggle: (boxId: string) => void; emptyMessage: string; instruction?: string; roadRouting?: boolean; onMapStatusChange?: (status: string) => void; onRoadRouteStatusChange?: (status: string) => void };

function makePoints(boxes: InquiryRouteBox[], selectedIds: string[]): FeatureCollection<Point, BoxPoint> {
  return {
    type: "FeatureCollection",
    features: boxes.flatMap(box => {
      if (box.latitude === null || box.longitude === null) return [];
      const stop = selectedIds.indexOf(box.box_id);
      return [{
        type: "Feature" as const,
        id: box.box_id,
        geometry: { type: "Point" as const, coordinates: [box.longitude, box.latitude] as [number, number] },
        properties: { boxId: box.box_id, stopOrder: stop < 0 ? 0 : stop + 1 },
      }];
    }),
  };
}

function makeRoute(boxes: InquiryRouteBox[], selectedIds: string[]): FeatureCollection<LineString> {
  const byId = new Map(boxes.map(box => [box.box_id, box]));
  const coordinates = selectedIds.flatMap(id => {
    const box = byId.get(id);
    return box?.latitude !== null && box?.latitude !== undefined && box.longitude !== null && box.longitude !== undefined
      ? [[box.longitude, box.latitude] as [number, number]]
      : [];
  });
  const features: Feature<LineString>[] = coordinates.length > 1
    ? [{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates } }]
    : [];
  return { type: "FeatureCollection", features };
}

export default function InquiryRouteMapCanvas(props: Props) {
  return <OpenRouteMapCanvas {...props}/>;
}

function OpenRouteMapCanvas({ boxes, selectedIds, onToggle, emptyMessage, instruction, roadRouting = false, onMapStatusChange, onRoadRouteStatusChange }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LibreMap | null>(null);
  const latest = useRef({ boxes, selectedIds, onToggle, roadRouting });
  const callbacks = useRef({ onMapStatusChange, onRoadRouteStatusChange });
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { latest.current = { boxes, selectedIds, onToggle, roadRouting }; }, [boxes, selectedIds, onToggle, roadRouting]);
  useEffect(() => { callbacks.current = { onMapStatusChange, onRoadRouteStatusChange }; }, [onMapStatusChange, onRoadRouteStatusChange]);

  useEffect(() => {
    let disposed = false;
    let map: LibreMap | null = null;
    let observer: ResizeObserver | null = null;
    void import("maplibre-gl").then(lib => {
      if (disposed || !container.current) return;
      lib.setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString());
      map = new lib.Map({
        container: container.current,
        style: {
          version: 8,
          sources: {
            openstreetmap: {
              type: "raster",
              tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
              tileSize: 256,
              attribution: "© OpenStreetMap contributors",
            },
          },
          layers: [{ id: "openstreetmap-raster", type: "raster", source: "openstreetmap" }],
        },
        center: [0, 0],
        zoom: 0,
        minZoom: 0,
        maxZoom: 19,
        renderWorldCopies: true,
        attributionControl: { compact: true },
      });
      mapRef.current = map;
      map.addControl(new lib.NavigationControl({ showCompass: true }), "top-right");
      map.on("load", () => {
        if (!map || disposed) return;
        map.addSource("planned-route", { type: "geojson", data: makeRoute(latest.current.boxes, latest.current.selectedIds) });
        map.addSource("route-boxes", { type: "geojson", data: makePoints(latest.current.boxes, latest.current.selectedIds) });
        map.addLayer({ id: "planned-route-casing", type: "line", source: "planned-route", paint: { "line-color": "#ffffff", "line-width": 11, "line-opacity": 0.95 } });
        map.addLayer({ id: "planned-route-line", type: "line", source: "planned-route", paint: { "line-color": "#d9271c", "line-width": 7, "line-opacity": 1 } });
        map.addLayer({ id: "route-box-dots", type: "circle", source: "route-boxes", paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 0, 7, 14, 12, 19, 16],
          "circle-color": ["case", [">", ["get", "stopOrder"], 0], "#f2cf55", "#5dbc68"],
          "circle-stroke-color": "#f8fff4",
          "circle-stroke-width": 2,
        } });
        // Keep the selected route visible even when many stop pins overlap it.
        map.moveLayer("planned-route-casing");
        map.moveLayer("planned-route-line");
        map.on("click", "route-box-dots", event => {
          const boxId = event.features?.[0]?.properties?.boxId;
          if (boxId) latest.current.onToggle(String(boxId));
        });
        map.on("mouseenter", "route-box-dots", () => { if (map) map.getCanvas().style.cursor = "pointer"; });
        map.on("mouseleave", "route-box-dots", () => { if (map) map.getCanvas().style.cursor = ""; });
        setReady(true);
        callbacks.current.onMapStatusChange?.("Map ready; world map and stop pins are visible.");
      });
      map.on("error", () => { if (!disposed) { setError("Map tiles could not load. You can still choose stops from the list below."); callbacks.current.onMapStatusChange?.("Map tiles failed to load; use the stop list below."); } });
      observer = new ResizeObserver(() => map?.resize());
      observer.observe(container.current);
    }).catch(() => { if (!disposed) { setError("The map could not start. Enable WebGL or choose stops from the list below."); callbacks.current.onMapStatusChange?.("Map could not start; use the stop list below."); } });
    return () => {
      disposed = true;
      observer?.disconnect();
      map?.remove();
      mapRef.current = null;
      setReady(false);
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    const map = mapRef.current;
    if (!map) return;
    const routeSource = map.getSource("planned-route") as GeoJSONSource | undefined;
    (map.getSource("route-boxes") as GeoJSONSource | undefined)?.setData(makePoints(boxes, selectedIds));
    routeSource?.setData(makeRoute(boxes, selectedIds));
    const byId = new Map(boxes.map(box => [box.box_id, box]));
    const points = selectedIds.map(id => byId.get(id))
      .filter((box): box is InquiryRouteBox & { latitude: number; longitude: number } => box?.latitude !== null && box?.latitude !== undefined && box.longitude !== null && box.longitude !== undefined);
    if (!roadRouting || points.length < 2 || !routeSource) {
      if (roadRouting) callbacks.current.onRoadRouteStatusChange?.(points.length < 2 ? "Select at least two mapped demo stops to draw a route." : "Preparing demo road route…");
      return;
    }
    const controller = new AbortController();
    callbacks.current.onRoadRouteStatusChange?.("Calculating demo road route…");
    void getDemoRoadRoute(points, controller.signal).then(coordinates => {
      if (controller.signal.aborted) return;
      routeSource.setData({
        type: "FeatureCollection",
        features: [{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates } }],
      });
      callbacks.current.onRoadRouteStatusChange?.("Road route ready; the line follows the selected stop order.");
    }).catch(() => { if (!controller.signal.aborted) callbacks.current.onRoadRouteStatusChange?.("Road routing is unavailable; showing a direct line through stops in order."); });
    return () => controller.abort();
  }, [boxes, selectedIds, ready, roadRouting]);

  const fittedPoints = useRef("");
  useEffect(() => {
    if (!ready) return;
    const map = mapRef.current;
    if (!map) return;
    const allPoints = makePoints(boxes, []).features;
    const selected = makePoints(boxes, selectedIds).features.filter(feature => feature.properties.stopOrder > 0);
    const located = selected.length > 1 ? selected : allPoints;
    const signature = `${selectedIds.join(",")}|${located.map(feature => `${feature.id}:${feature.geometry.coordinates.join(",")}`).join("|")}`;
    if (!located.length || signature === fittedPoints.current) return;
    fittedPoints.current = signature;
    if (located.length === 1) {
      map.easeTo({ center: located[0].geometry.coordinates as [number, number], zoom: 13 });
    } else {
      const coordinates = located.map(feature => feature.geometry.coordinates as [number, number]);
      const west = Math.min(...coordinates.map(point => point[0]));
      const east = Math.max(...coordinates.map(point => point[0]));
      const south = Math.min(...coordinates.map(point => point[1]));
      const north = Math.max(...coordinates.map(point => point[1]));
      map.fitBounds([[west, south], [east, north]], { padding: 72, maxZoom: 16 });
    }
  }, [boxes, selectedIds, ready]);

  return <div className="relative h-[420px] overflow-hidden rounded-2xl bg-[#06241e] sm:h-[560px]">
    <div ref={container} className="absolute inset-0" aria-label="Route planning map" />
    {!ready && <InquiryRouteMapFallback boxes={boxes} selectedIds={selectedIds} onToggle={onToggle} instruction={instruction} status={error || "Interactive map loading; temporary route preview shown."}/>}
    {error && <div role="status" className="absolute bottom-4 left-4 right-4 rounded-lg bg-[#09241e]/95 p-3 text-xs text-amber-100">{error}</div>}
    <div className="absolute left-4 top-4 max-w-[80%] rounded-lg bg-[#09241e]/95 px-3 py-2 text-xs font-semibold text-white">{boxes.length ? instruction ?? "Click stops in the order the Rider should visit them" : emptyMessage}</div>
  </div>;
}

````

components/dashboard/inquiry-route-map-fallback.tsx => code
````
import type { KeyboardEvent } from "react";
import type { InquiryRouteBox } from "@/lib/inquiry-routes";

type Props = {
  boxes: InquiryRouteBox[];
  selectedIds: string[];
  onToggle: (boxId: string) => void;
  instruction?: string;
  status: string;
};

function makePoint(box: InquiryRouteBox, bounds: InquiryRouteBox[]) {
  const latitudes = bounds.map(point => point.latitude).filter((value): value is number => value !== null);
  const longitudes = bounds.map(point => point.longitude).filter((value): value is number => value !== null);
  const minLat = Math.min(...latitudes);
  const maxLat = Math.max(...latitudes);
  const minLng = Math.min(...longitudes);
  const maxLng = Math.max(...longitudes);
  const latSpan = Math.max(maxLat - minLat, 0.005);
  const lngSpan = Math.max(maxLng - minLng, 0.005);
  const x = 70 + ((box.longitude! - minLng) / lngSpan) * 860;
  const y = 50 + ((maxLat - box.latitude!) / latSpan) * 460;
  return { x: Math.max(70, Math.min(930, x)), y: Math.max(50, Math.min(510, y)) };
}

export default function InquiryRouteMapFallback({ boxes, selectedIds, onToggle, instruction, status }: Props) {
  const located = boxes.filter((box): box is InquiryRouteBox & { latitude: number; longitude: number } => box.latitude !== null && box.longitude !== null);
  const routeBoxes = selectedIds.map(id => located.find(box => box.box_id === id)).filter((box): box is InquiryRouteBox & { latitude: number; longitude: number } => Boolean(box));
  const bounds = routeBoxes.length > 1 ? routeBoxes : located;
  const positions = new Map(located.map(box => [box.box_id, makePoint(box, bounds)]));
  const routePath = routeBoxes.map(box => positions.get(box.box_id)).filter((point): point is { x: number; y: number } => Boolean(point));
  const routePoints = routePath.map(point => `${point.x},${point.y}`).join(" ");

  function handleKeyDown(event: KeyboardEvent<SVGGElement>, boxId: string) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onToggle(boxId);
    }
  }

  return <div className="absolute inset-0 overflow-hidden bg-[#e8f0e7]">
    <svg className="absolute inset-0 h-full w-full" viewBox="0 0 1000 560" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Route preview map while map tiles load">
      <rect width="1000" height="560" fill="#e8f0e7"/>
      <path d="M-30 105 C180 45 245 195 435 140 S735 52 1040 118 M-30 430 C150 360 320 505 505 420 S810 335 1040 398 M120 -30 C205 115 80 280 200 590 M530 -30 C430 130 620 275 520 590 M850 -30 C760 140 940 320 820 590" fill="none" stroke="#d0dfcd" strokeWidth="18"/>
      <path d="M-30 105 C180 45 245 195 435 140 S735 52 1040 118 M-30 430 C150 360 320 505 505 420 S810 335 1040 398 M120 -30 C205 115 80 280 200 590 M530 -30 C430 130 620 275 520 590 M850 -30 C760 140 940 320 820 590" fill="none" stroke="#fbfdf9" strokeWidth="8"/>
      {routePath.length > 1 && <>
        <polyline points={routePoints} fill="none" stroke="#ffffff" strokeWidth="18" strokeLinejoin="round" strokeLinecap="round"/>
        <polyline points={routePoints} fill="none" stroke="#d9271c" strokeWidth="10" strokeLinejoin="round" strokeLinecap="round"/>
      </>}
      {located.map(box => {
        const point = positions.get(box.box_id);
        if (!point) return null;
        const stopOrder = selectedIds.indexOf(box.box_id);
        return <g key={box.box_id} role="button" tabIndex={0} aria-label={`${stopOrder >= 0 ? `Stop ${stopOrder + 1}, ` : "Select "}${box.box_id}`} onClick={() => onToggle(box.box_id)} onKeyDown={event => handleKeyDown(event, box.box_id)} className="cursor-pointer">
          <circle cx={point.x} cy={point.y} r="19" fill={stopOrder >= 0 ? "#f4cf52" : "#2f8a45"} stroke="#ffffff" strokeWidth="5"/>
          {stopOrder >= 0 && <text x={point.x} y={point.y + 5} textAnchor="middle" fontSize="15" fontWeight="700" fill="#203526">{stopOrder + 1}</text>}
        </g>;
      })}
    </svg>
    {located.length === 0 && <div className="absolute inset-0 grid place-items-center px-8 text-center text-sm font-medium text-[#536455]">No mapped stop coordinates are available to draw yet.</div>}
    <div className="absolute bottom-4 left-4 max-w-[85%] rounded-lg bg-white/95 px-3 py-2 text-xs font-semibold text-[#344639] shadow">{status} {instruction ? `· ${instruction}` : ""}</div>
  </div>;
}

````

lib/inquiry-routes.ts => code
````
import "server-only";

import { getDatabasePool } from "@/lib/db";
import { findPakistanCityDemoLocation } from "@/lib/pakistan-city-demo-locations";

export type InquiryRouteArea = { area_id: string; area_name: string; city_name?: string };
export type InquiryRouteBranch = { branch_id: string; branch_name: string };
<<<<<<< HEAD
export type InquiryRouteRider = { rider_id: string; rider_name: string };
=======
export type InquiryRouteRider = { rider_id: string; rider_name: string; officer_type: string };
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
export type InquiryRouteBox = {
  box_id: string;
  area_id: string;
  area_name: string;
  branch_id: string;
  branch_name: string;
  latitude: number | null;
  longitude: number | null;
  location_description: string;
};
export type InquiryRouteDemoAnchor = { latitude: number; longitude: number; location_description: string; is_approximate?: boolean };
export type InquiryPlannedRoute = {
  route_id: string;
  area_name: string;
  branch_name: string;
  rider_name: string;
  route_date: string;
  route_notes: string | null;
  box_ids: string[];
  stop_count: number;
  completed_count: number;
};

export async function listInquiryRouteAreas(teamId: string, cityId: string) {
  const result = await getDatabasePool().query<InquiryRouteArea>(`
    SELECT area.area_id, area.area_name, city.city_name
    FROM inquiry_area_assignments assignment
    JOIN managed_areas area ON area.area_id = assignment.area_id AND area.city_id = assignment.city_id
    JOIN cities city ON city.city_id = area.city_id
    WHERE assignment.team_id = $1 AND assignment.city_id = $2 AND area.status = 'active'
    ORDER BY area.area_name
  `, [teamId, cityId]);
  return result.rows;
}

export async function getInquiryRouteOptions(teamId: string, cityId: string, areaId: string, branchId: string | null) {
  const pool = getDatabasePool();
  const areaResult = await pool.query<InquiryRouteArea>(`
    SELECT area.area_id, area.area_name, city.city_name
    FROM inquiry_area_assignments assignment
    JOIN managed_areas area ON area.area_id = assignment.area_id AND area.city_id = assignment.city_id
    JOIN cities city ON city.city_id = area.city_id
    WHERE assignment.team_id = $1 AND assignment.city_id = $2
      AND assignment.area_id = $3 AND area.status = 'active'
  `, [teamId, cityId, areaId]);
  const area = areaResult.rows[0];
  if (!area) return null;

  const [branchesResult, anchorsResult] = await Promise.all([pool.query<InquiryRouteBranch>(`
    SELECT branch.branch_id, branch.branch_name
    FROM branches branch
    WHERE branch.city_id = $2 AND branch.status = 'active'
      AND EXISTS (
        SELECT 1 FROM inquiry_area_assignments assignment
        JOIN managed_areas assigned_area ON assigned_area.area_id = assignment.area_id
          AND assigned_area.city_id = assignment.city_id
        WHERE assignment.team_id = $1 AND assignment.city_id = $2
          AND assignment.area_id = $3 AND assigned_area.status = 'active'
          AND (assigned_area.branch_id IS NULL OR assigned_area.branch_id = branch.branch_id OR EXISTS (
            SELECT 1 FROM area_branch_assignments area_branch
            WHERE area_branch.area_id = assigned_area.area_id
              AND area_branch.city_id = assigned_area.city_id
              AND area_branch.branch_id = branch.branch_id
          ))
      )
    ORDER BY branch.branch_name
  `, [teamId, cityId, areaId]), pool.query<InquiryRouteDemoAnchor>(`
    SELECT DISTINCT box.latitude::float8 AS latitude, box.longitude::float8 AS longitude,
      box.location_description
    FROM inquiry_area_assignments assignment
    JOIN managed_areas assigned_area ON assigned_area.area_id = assignment.area_id
      AND assigned_area.city_id = assignment.city_id AND assigned_area.status = 'active'
    JOIN donation_boxes box ON box.city_id = assigned_area.city_id
      AND LOWER(TRIM(box.area)) = LOWER(TRIM(assigned_area.area_name))
      AND box.box_status = 'Active' AND box.latitude IS NOT NULL AND box.longitude IS NOT NULL
    WHERE assignment.team_id = $1 AND assignment.city_id = $2 AND assignment.area_id = $3
    ORDER BY box.location_description
    LIMIT 100
  `, [teamId, cityId, areaId])]);
  const branches = branchesResult.rows;
  let demoAnchors = anchorsResult.rows;
  if (!demoAnchors.length) {
    const referenceAnchor = await pool.query<InquiryRouteDemoAnchor>(`
      SELECT COALESCE(area_reference.coordinates->>'lat', city_reference.coordinates->>'lat')::float8 AS latitude,
        COALESCE(area_reference.coordinates->>'lng', city_reference.coordinates->>'lng')::float8 AS longitude,
        CASE WHEN area_reference.area_slug IS NOT NULL THEN area.area_name || ' reference location'
          ELSE city.city_name || ' approximate center' END AS location_description,
        area_reference.area_slug IS NULL AS is_approximate
      FROM inquiry_area_assignments assignment
      JOIN managed_areas area ON area.area_id = assignment.area_id AND area.city_id = assignment.city_id
        AND area.status = 'active'
      JOIN cities city ON city.city_id = area.city_id
      LEFT JOIN location_reference_areas area_reference ON area_reference.area_slug = area.reference_area_slug
        AND area_reference.city_id = area.city_id
      LEFT JOIN location_reference_cities city_reference ON city_reference.city_id = area.city_id
      WHERE assignment.team_id = $1 AND assignment.city_id = $2 AND assignment.area_id = $3
        AND COALESCE(area_reference.coordinates->>'lat', city_reference.coordinates->>'lat') IS NOT NULL
        AND COALESCE(area_reference.coordinates->>'lng', city_reference.coordinates->>'lng') IS NOT NULL
      LIMIT 1
    `, [teamId, cityId, areaId]);
    demoAnchors = referenceAnchor.rows;
  }
  if (!demoAnchors.length && area.city_name) {
    const cityLocation = findPakistanCityDemoLocation(area.city_name);
    if (cityLocation) {
      demoAnchors = [{
        ...cityLocation,
        location_description: `${area.city_name} approximate center`,
        is_approximate: true,
      }];
    }
  }
  if (!branchId) return { area, branches, riders: [] as InquiryRouteRider[], boxes: [] as InquiryRouteBox[], demoAnchors };
  if (!branches.some(branch => branch.branch_id === branchId)) return null;

  const [ridersResult, boxesResult] = await Promise.all([
    pool.query<InquiryRouteRider>(`
<<<<<<< HEAD
      SELECT DISTINCT rider.rider_id, account.full_name AS rider_name
=======
      SELECT DISTINCT rider.rider_id, account.full_name AS rider_name, rider.officer_type
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
      FROM branches branch
      JOIN team_members account ON account.city_id = branch.city_id
        AND account.account_status = 'active' AND account.deleted_at IS NULL
      JOIN roles role ON role.role_id = account.role_id AND role.role_key = 'rider'
      JOIN riders rider ON rider.team_id = account.team_id AND rider.employment_status = 'Active'
      WHERE branch.branch_id = $3 AND branch.city_id = $2 AND branch.status = 'active'
        AND (account.branch_id = branch.branch_id OR EXISTS (
          SELECT 1 FROM team_member_branch_assignments member_branch
          WHERE member_branch.team_id = account.team_id AND member_branch.city_id = branch.city_id
            AND member_branch.branch_id = branch.branch_id
        ))
        AND EXISTS (
          SELECT 1 FROM inquiry_area_assignments assignment
          JOIN managed_areas assigned_area ON assigned_area.area_id = assignment.area_id
            AND assigned_area.city_id = assignment.city_id
          WHERE assignment.team_id = $1 AND assignment.city_id = $2
            AND assignment.area_id = $4 AND assigned_area.status = 'active'
            AND (assigned_area.branch_id IS NULL OR assigned_area.branch_id = branch.branch_id OR EXISTS (
              SELECT 1 FROM area_branch_assignments area_branch
              WHERE area_branch.area_id = assigned_area.area_id
                AND area_branch.city_id = assigned_area.city_id
                AND area_branch.branch_id = branch.branch_id
            ))
        )
      ORDER BY account.full_name
    `, [teamId, cityId, branchId, areaId]),
    pool.query<InquiryRouteBox>(`
      SELECT box.box_id, area.area_id, area.area_name, branch.branch_id, branch.branch_name,
        box.latitude::float8 AS latitude, box.longitude::float8 AS longitude,
        box.location_description
      FROM inquiry_area_assignments assignment
      JOIN managed_areas area ON area.area_id = assignment.area_id AND area.city_id = assignment.city_id
        AND area.status = 'active'
      JOIN donation_boxes box ON box.city_id = area.city_id
        AND LOWER(TRIM(box.area)) = LOWER(TRIM(area.area_name)) AND box.box_status = 'Active'
      JOIN branch_box_assignments box_branch ON box_branch.box_id = box.box_id
        AND box_branch.city_id = box.city_id AND box_branch.branch_id = $4
      JOIN branches branch ON branch.branch_id = box_branch.branch_id
        AND branch.city_id = box_branch.city_id AND branch.status = 'active'
      WHERE assignment.team_id = $1 AND assignment.city_id = $2
        AND assignment.area_id = $3 AND branch.branch_id = $4
        AND (area.branch_id IS NULL OR area.branch_id = branch.branch_id OR EXISTS (
          SELECT 1 FROM area_branch_assignments area_branch
          WHERE area_branch.area_id = area.area_id AND area_branch.city_id = area.city_id
            AND area_branch.branch_id = branch.branch_id
        ))
      ORDER BY box.box_id
    `, [teamId, cityId, areaId, branchId]),
  ]);
  return { area, branches, riders: ridersResult.rows, boxes: boxesResult.rows, demoAnchors };
}

export async function listInquiryPlannedRoutes(teamId: string, cityId: string) {
  const result = await getDatabasePool().query<InquiryPlannedRoute>(`
    SELECT route.route_id, area.area_name, COALESCE(branch.branch_name, 'Branch unavailable') AS branch_name,
      account.full_name AS rider_name,
      TO_CHAR(route.route_date, 'YYYY-MM-DD') AS route_date, route.route_notes,
      route.box_ids, jsonb_array_length(route.box_ids)::int AS stop_count,
      COUNT(task.task_id) FILTER (WHERE task.task_status = 'Completed')::int AS completed_count
    FROM rider_routes route
    JOIN managed_areas area ON area.area_id = route.area_id AND area.city_id = route.city_id
    JOIN riders rider ON rider.rider_id = route.rider_id
    JOIN team_members account ON account.team_id = rider.team_id
    LEFT JOIN branches branch ON branch.city_id = route.city_id AND branch.branch_id = route.branch_id
    LEFT JOIN rider_tasks task ON task.route_id = route.route_id
    WHERE route.planned_by_team_id = $1 AND route.city_id = $2
    GROUP BY route.route_id, area.area_name, branch.branch_name, account.full_name
    ORDER BY route.route_date DESC, route.created_at DESC
    LIMIT 50
  `, [teamId, cityId]);
  return result.rows;
}

````

app/api/dashboard/inquiry/routes/route.ts => code
````
import { randomBytes } from "node:crypto";
import { revalidateTag } from "next/cache";
import { withApiErrors } from "@/lib/api-errors";
import { getDatabasePool } from "@/lib/db";
import { getOperationsSession, hasValidRequestOrigin } from "@/lib/operations-auth";

const taskTypes = ["Scheduled Collection", "Box Verification", "Follow-up Visit"] as const;

async function handlePOST(request: Request) {
  const session = await getOperationsSession();
  if (!session) return Response.json({ error: "Sign in to assign a route." }, { status: 401 });
  if (session.role !== "inquiry_officer" || !session.cityId) {
    return Response.json({ error: "Only Inquiry Officers can assign routes." }, { status: 403 });
  }
  if (!hasValidRequestOrigin(request)) return Response.json({ error: "Invalid request origin." }, { status: 403 });

  let input: unknown;
  try { input = await request.json(); } catch { return Response.json({ error: "Enter route details." }, { status: 400 }); }
  if (typeof input !== "object" || input === null) return Response.json({ error: "Enter route details." }, { status: 400 });
  const body = input as Record<string, unknown>;
  const areaId = typeof body.areaId === "string" ? body.areaId.trim() : "";
  const branchId = typeof body.branchId === "string" ? body.branchId.trim() : "";
  const riderId = typeof body.riderId === "string" ? body.riderId.trim() : "";
  const routeDate = typeof body.routeDate === "string" ? body.routeDate.trim() : "";
  const taskType = typeof body.taskType === "string" ? body.taskType : "";
  const notes = typeof body.notes === "string" ? body.notes.trim() : "";
  const boxIds = Array.isArray(body.boxIds) && body.boxIds.every((id): id is string => typeof id === "string")
    ? body.boxIds.map(id => id.trim())
    : [];

  if (!areaId || areaId.length > 20 || !branchId || branchId.length > 16 || !riderId || riderId.length > 16) {
    return Response.json({ error: "Choose an assigned area, branch, and active rider." }, { status: 400 });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(routeDate) || Number.isNaN(Date.parse(`${routeDate}T00:00:00.000Z`)) || new Date(`${routeDate}T00:00:00.000Z`).toISOString().slice(0, 10) !== routeDate) {
    return Response.json({ error: "Choose a valid route date." }, { status: 400 });
  }
  if (!taskTypes.includes(taskType as typeof taskTypes[number])) {
    return Response.json({ error: "Choose a valid route activity." }, { status: 400 });
  }
  if (notes.length > 500) return Response.json({ error: "Route notes must be 500 characters or fewer." }, { status: 400 });
  if (!boxIds.length || boxIds.length > 100 || boxIds.some(id => !id || id.length > 16) || new Set(boxIds).size !== boxIds.length) {
    return Response.json({ error: "Select between 1 and 100 unique mapped stops." }, { status: 400 });
  }

  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");
    const areaBranch = await client.query(`
      SELECT area.area_id
      FROM inquiry_area_assignments assignment
      JOIN managed_areas area ON area.area_id = assignment.area_id AND area.city_id = assignment.city_id
      JOIN branches branch ON branch.branch_id = $4 AND branch.city_id = assignment.city_id
        AND branch.status = 'active'
      WHERE assignment.team_id = $1 AND assignment.city_id = $2
        AND assignment.area_id = $3 AND area.status = 'active'
        AND (area.branch_id IS NULL OR area.branch_id = branch.branch_id OR EXISTS (
          SELECT 1 FROM area_branch_assignments area_branch
          WHERE area_branch.area_id = area.area_id AND area_branch.city_id = area.city_id
            AND area_branch.branch_id = branch.branch_id
        ))
      FOR SHARE OF area, branch
    `, [session.userId, session.cityId, areaId, branchId]);
    if (!areaBranch.rowCount) {
      await client.query("ROLLBACK");
      return Response.json({ error: "This branch is not under an active area assigned to you." }, { status: 403 });
    }

    const riderResult = await client.query(`
      SELECT rider.rider_id
      FROM riders rider
      JOIN team_members account ON account.team_id = rider.team_id
      JOIN roles role ON role.role_id = account.role_id AND role.role_key = 'rider'
      WHERE rider.rider_id = $1 AND rider.employment_status = 'Active'
        AND account.city_id = $2 AND account.account_status = 'active'
        AND account.deleted_at IS NULL AND account.identity_type = 'login_account'
        AND (account.branch_id = $3 OR EXISTS (
          SELECT 1 FROM team_member_branch_assignments member_branch
          WHERE member_branch.team_id = account.team_id AND member_branch.city_id = $2
            AND member_branch.branch_id = $3
        ))
      FOR UPDATE OF rider
    `, [riderId, session.cityId, branchId]);
    if (!riderResult.rowCount) {
      await client.query("ROLLBACK");
      return Response.json({ error: "Choose an active Rider assigned to this branch." }, { status: 400 });
    }

    const boxResult = await client.query<{ box_id: string }>(`
      SELECT box.box_id
      FROM donation_boxes box
      JOIN branch_box_assignments box_branch ON box_branch.box_id = box.box_id
        AND box_branch.city_id = box.city_id AND box_branch.branch_id = $4
      JOIN managed_areas area ON area.area_id = $3 AND area.city_id = box.city_id
        AND area.status = 'active' AND LOWER(TRIM(area.area_name)) = LOWER(TRIM(box.area))
      JOIN inquiry_area_assignments assignment ON assignment.area_id = area.area_id
        AND assignment.city_id = area.city_id AND assignment.team_id = $1
      WHERE box.box_id = ANY($5::varchar[]) AND box.city_id = $2 AND box.box_status = 'Active'
        AND box.latitude IS NOT NULL AND box.longitude IS NOT NULL
        AND (area.branch_id IS NULL OR area.branch_id = box_branch.branch_id OR EXISTS (
          SELECT 1 FROM area_branch_assignments area_branch
          WHERE area_branch.area_id = area.area_id AND area_branch.city_id = area.city_id
            AND area_branch.branch_id = box_branch.branch_id
        ))
      FOR UPDATE OF box
    `, [session.userId, session.cityId, areaId, branchId, boxIds]);
    if (boxResult.rowCount !== boxIds.length || boxResult.rows.some(box => !boxIds.includes(box.box_id))) {
      await client.query("ROLLBACK");
      return Response.json({ error: "Every stop must be a mapped active box in your assigned area and selected branch." }, { status: 403 });
    }

    const conflicts = await client.query(`
      SELECT 1 FROM rider_tasks
      WHERE rider_id = $1 AND task_date = $2 AND box_id = ANY($3::varchar[])
        AND task_status IN ('Assigned', 'In Progress')
      LIMIT 1
    `, [riderId, routeDate, boxIds]);
    if (conflicts.rowCount) {
      await client.query("ROLLBACK");
      return Response.json({ error: "This rider already has an open task for one or more selected stops on that date." }, { status: 409 });
    }

    const routeResult = await client.query<{ route_id: string }>(`
      INSERT INTO rider_routes (city_id, area_id, branch_id, rider_id, route_date, route_notes, box_ids, planned_by_team_id)
      VALUES ($1, $2, $3, $4, $5, NULLIF($6, ''), $7::jsonb, $8)
      RETURNING route_id
    `, [session.cityId, areaId, branchId, riderId, routeDate, notes, JSON.stringify(boxIds), session.userId]);
    const routeId = routeResult.rows[0]?.route_id;
    if (!routeId) throw new Error("Route creation returned no route identifier.");

    await client.query(`
      INSERT INTO rider_tasks (
        rider_id, box_id, task_date, task_type, task_status, workflow_stage,
        workflow_events, route_id, route_stop_order
      )
      SELECT $1, stop.box_id, $3, $4, 'Assigned', 'assigned',
        jsonb_build_array(jsonb_build_object(
          'event', 'route_assigned', 'status', 'Assigned', 'actor_team_id', $5::text,
          'at', CURRENT_TIMESTAMP, 'route_id', $6::text, 'stop_order', stop.stop_order::int
        )), $6, stop.stop_order::smallint
      FROM unnest($2::varchar[]) WITH ORDINALITY AS stop(box_id, stop_order)
      ORDER BY stop.stop_order
    `, [riderId, boxIds, routeDate, taskType, session.userId, routeId]);
    await client.query(`
      INSERT INTO activity_audit_log (audit_id, entity_type, entity_id, action, actor_team_id, before_data, after_data)
      VALUES ($1, 'rider_route', $2, 'assigned', $3, NULL, $4::jsonb)
    `, [randomBytes(16).toString("hex"), routeId, session.userId, JSON.stringify({ areaId, branchId, riderId, routeDate, boxIds })]);

    await client.query("COMMIT");
    revalidateTag("dashboard-db-records", { expire: 0 });
    return Response.json({ routeId, assignedStops: boxIds.length }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error("Could not assign Inquiry Officer route.", error);
    return Response.json({ error: "The route could not be assigned." }, { status: 503 });
  } finally {
    client.release();
  }
}

export const POST = withApiErrors(handlePOST);

````

app/api/dashboard/inquiry/routes/options/route.ts => code
````
import { withApiErrors } from "@/lib/api-errors";
import { getOperationsSession } from "@/lib/operations-auth";
import { getInquiryRouteOptions } from "@/lib/inquiry-routes";

async function handleGET(request: Request) {
  const session = await getOperationsSession();
  if (!session) return Response.json({ error: "Sign in to plan a route." }, { status: 401 });
  if (session.role !== "inquiry_officer" || !session.cityId) {
    return Response.json({ error: "Only Inquiry Officers can use this route planner." }, { status: 403 });
  }

  const url = new URL(request.url);
  const areaId = url.searchParams.get("areaId")?.trim() ?? "";
  const branchId = url.searchParams.get("branchId")?.trim() || null;
  if (!areaId || areaId.length > 20 || (branchId && branchId.length > 16)) {
    return Response.json({ error: "Choose a valid assigned area and branch." }, { status: 400 });
  }

  const options = await getInquiryRouteOptions(session.userId, session.cityId, areaId, branchId);
  if (!options) return Response.json({ error: "That area or branch is not assigned to your account." }, { status: 403 });
  return Response.json(options, { headers: { "Cache-Control": "no-store" } });
}

export const GET = withApiErrors(handleGET);

````

lib/demo-road-route.ts => code
````
export async function getDemoRoadRoute(
  points: Array<{ latitude: number; longitude: number }>,
  signal: AbortSignal,
): Promise<Array<[number, number]>> {
  if (points.length < 2 || points.length > 25) return [];
  const coordinates = points.map(point => `${point.longitude},${point.latitude}`).join(";");
  const response = await fetch(
    `https://router.project-osrm.org/route/v1/driving/${coordinates}?overview=full&geometries=geojson&steps=false`,
    { signal, headers: { Accept: "application/json" } },
  );
  if (!response.ok) throw new Error("Demo road route service is unavailable.");
  const result = await response.json() as {
    code?: string;
    routes?: Array<{ geometry?: { type?: string; coordinates?: unknown } }>;
  };
  const route = result.routes?.[0]?.geometry;
  if (result.code !== "Ok" || route?.type !== "LineString" || !Array.isArray(route.coordinates)) {
    throw new Error("No road route was found for these demo stops.");
  }
  const path = route.coordinates.filter((coordinate): coordinate is [number, number] =>
    Array.isArray(coordinate) && coordinate.length >= 2
    && Number.isFinite(coordinate[0]) && Number.isFinite(coordinate[1]),
  );
  if (path.length < 2) throw new Error("The demo route did not include a usable road path.");
  return path;
}

````

lib/pakistan-city-demo-locations.ts => code
````
const cityLocations: Record<string, { latitude: number; longitude: number }> = {
  "muzaffarabad": { latitude: 34.37, longitude: 73.4711 },
  "mirpur": { latitude: 33.1478, longitude: 73.7519 },
  "rawalakot": { latitude: 33.8584, longitude: 73.7604 },
  "kotli": { latitude: 33.5156, longitude: 73.9019 },
  "bhimber": { latitude: 32.9745, longitude: 74.0789 },
  "bagh": { latitude: 33.98, longitude: 73.79 },
  "pallandri": { latitude: 33.7128, longitude: 73.6892 },
  "quetta": { latitude: 30.1798, longitude: 66.975 },
  "gwadar": { latitude: 25.1216, longitude: 62.3254 },
  "turbat": { latitude: 26.0031, longitude: 63.0544 },
  "khuzdar": { latitude: 27.8, longitude: 66.6 },
  "hub": { latitude: 25.03, longitude: 66.88 },
  "chaman": { latitude: 30.921, longitude: 66.4597 },
  "sibi": { latitude: 29.5448, longitude: 67.8764 },
  "zhob": { latitude: 31.3417, longitude: 69.4486 },
  "loralai": { latitude: 30.3705, longitude: 68.5979 },
  "dera murad jamali": { latitude: 28.5466, longitude: 68.2231 },
  "gilgit": { latitude: 35.9221, longitude: 74.3087 },
  "skardu": { latitude: 35.2971, longitude: 75.6333 },
  "karimabad": { latitude: 36.3257, longitude: 74.6631 },
  "chilas": { latitude: 35.4129, longitude: 74.0961 },
  "aliabad": { latitude: 36.3075, longitude: 74.6158 },
  "gahkuch": { latitude: 36.1736, longitude: 73.7656 },
  "khaplu": { latitude: 35.155, longitude: 76.335 },
  "islamabad": { latitude: 33.6844, longitude: 73.0479 },
  "peshawar": { latitude: 34.0151, longitude: 71.5249 },
  "abbottabad": { latitude: 34.1688, longitude: 73.2215 },
  "mardan": { latitude: 34.1989, longitude: 72.0404 },
  "mingora": { latitude: 34.7758, longitude: 72.3626 },
  "kohat": { latitude: 33.5869, longitude: 71.4414 },
  "dera ismail khan": { latitude: 31.8314, longitude: 70.9019 },
  "nowshera": { latitude: 34.0153, longitude: 71.9747 },
  "swabi": { latitude: 34.1202, longitude: 72.4698 },
  "mansehra": { latitude: 34.3333, longitude: 73.2 },
  "lahore": { latitude: 31.5204, longitude: 74.3587 },
  "rawalpindi": { latitude: 33.5651, longitude: 73.0169 },
  "faisalabad": { latitude: 31.4504, longitude: 73.135 },
  "multan": { latitude: 30.1575, longitude: 71.5249 },
  "gujranwala": { latitude: 32.1877, longitude: 74.1945 },
  "sialkot": { latitude: 32.4945, longitude: 74.5229 },
  "bahawalpur": { latitude: 29.3544, longitude: 71.6911 },
  "sargodha": { latitude: 32.0836, longitude: 72.6711 },
  "gujrat": { latitude: 32.5731, longitude: 74.075 },
  "sheikhupura": { latitude: 31.7131, longitude: 73.9783 },
  "sahiwal": { latitude: 30.6682, longitude: 73.1114 },
  "jhelum": { latitude: 32.9425, longitude: 73.7257 },
  "kasur": { latitude: 31.1179, longitude: 74.4461 },
  "rahim yar khan": { latitude: 28.4195, longitude: 70.3024 },
  "attock": { latitude: 33.766, longitude: 72.3609 },
  "bahawalnagar": { latitude: 29.9961, longitude: 73.2536 },
  "chakwal": { latitude: 32.9328, longitude: 72.863 },
  "chiniot": { latitude: 31.72, longitude: 72.9789 },
  "chishtian": { latitude: 29.7972, longitude: 72.8578 },
  "daska": { latitude: 32.3242, longitude: 74.3503 },
  "dera ghazi khan": { latitude: 30.0561, longitude: 70.6348 },
  "gojra": { latitude: 31.1492, longitude: 72.6836 },
  "hafizabad": { latitude: 32.0679, longitude: 73.6872 },
  "jhang": { latitude: 31.2781, longitude: 72.3167 },
  "jaranwala": { latitude: 31.3342, longitude: 73.4194 },
  "kamalia": { latitude: 30.7258, longitude: 72.6447 },
  "khanewal": { latitude: 30.3017, longitude: 71.9321 },
  "kot addu": { latitude: 30.47, longitude: 70.9644 },
  "mandi bahauddin": { latitude: 32.587, longitude: 73.4912 },
  "muridke": { latitude: 31.802, longitude: 74.255 },
  "muzaffargarh": { latitude: 30.075, longitude: 71.192 },
  "okara": { latitude: 30.808, longitude: 73.4458 },
  "samundri": { latitude: 31.0633, longitude: 72.9525 },
  "taxila": { latitude: 33.746, longitude: 72.8397 },
  "vehari": { latitude: 30.0419, longitude: 72.3528 },
  "wah cantt": { latitude: 33.7715, longitude: 72.7511 },
  "wazirabad": { latitude: 32.4432, longitude: 74.1197 },
  "karachi": { latitude: 24.8607, longitude: 67.0011 },
  "hyderabad": { latitude: 25.396, longitude: 68.3578 },
  "sukkur": { latitude: 27.7052, longitude: 68.8574 },
  "larkana": { latitude: 27.559, longitude: 68.212 },
  "nawabshah": { latitude: 26.2483, longitude: 68.4096 },
  "mirpur khas": { latitude: 25.5276, longitude: 69.0159 },
  "jacobabad": { latitude: 28.2835, longitude: 68.4388 },
  "shikarpur": { latitude: 27.957, longitude: 68.638 },
};

function normalizeCityName(value: string) {
  return value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}

export function findPakistanCityDemoLocation(cityName: string) {
  const normalized = normalizeCityName(cityName);
  const exact = cityLocations[normalized];
  if (exact) return exact;
  const matchingKey = Object.keys(cityLocations).find(key => normalized.startsWith(key + " ") || key.startsWith(normalized + " "));
  return matchingKey ? cityLocations[matchingKey] : null;
}

````
