"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { InquiryPlannedRoute, InquiryRouteArea, InquiryRouteBox, InquiryRouteBranch, InquiryRouteDemoAnchor, InquiryRouteRider } from "@/lib/inquiry-routes";
import { getInquiryRouteMapCoordinates } from "@/lib/inquiry-route-map-data";


type DemoRouteBranch = { branch: InquiryRouteBranch; rider: InquiryRouteRider; boxes: InquiryRouteBox[] };
type RouteOptions = { area: InquiryRouteArea; branches: InquiryRouteBranch[]; riders: InquiryRouteRider[]; boxes: InquiryRouteBox[]; demoAnchors?: InquiryRouteDemoAnchor[]; demoBranches?: DemoRouteBranch[] };
const field = "h-11 w-full rounded-xl border border-[#dce8dc] bg-white px-3 text-sm font-normal text-[#203526] outline-none focus:border-[#276431] focus:ring-4 focus:ring-[#61bb46]/15 disabled:bg-[#f5f7f3]";
const taskTypes = ["Scheduled Collection", "Box Verification", "Follow-up Visit"] as const;
const GOOGLE_MAPS_MAX_STOPS_PER_LINK = 5;

function isDatabaseDemoBranch(branch: InquiryRouteBranch) {
  return branch.branch_id.startsWith("DMB-") || branch.branch_name.trim().toLowerCase().startsWith("demo ");
}

function buildDemoBranches(area: InquiryRouteArea, anchors: InquiryRouteDemoAnchor[]): DemoRouteBranch[] {
  const demoRider = { rider_id: "DEMO-RIDER", rider_name: "Demo Rider" };
  return Array.from({ length: 3 }, (_, branchIndex) => {
    const branch = { branch_id: `DMB-${String(branchIndex + 1).padStart(2, "0")}`, branch_name: `Demo Branch ${branchIndex + 1} Â· ${area.area_name}` };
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
          ? `${branch.branch_name} Â· active demo box near ${anchor.location_description || area.area_name} (approximate)`
          : `${branch.branch_name} Â· active demo box near ${anchor.location_description || area.area_name}`,
      };
    }) : [];
    return { branch, rider: demoRider, boxes };
  });
}

function makeGoogleMapsRouteLinks(boxes: InquiryRouteBox[]) {
  const links: Array<{ start: number; end: number; url: string }> = [];
  if (boxes.length === 1) {
    const coordinates = getInquiryRouteMapCoordinates(boxes[0].latitude, boxes[0].longitude);
    if (!coordinates) return links;
    const params = new URLSearchParams({
      api: "1",
      destination: `${coordinates[1]},${coordinates[0]}`,
      travelmode: "driving",
    });
    links.push({ start: 1, end: 1, url: `https://www.google.com/maps/dir/?${params.toString()}` });
    return links;
  }
  if (boxes.length < 2) return links;

  for (let startIndex = 0; startIndex < boxes.length - 1; startIndex += GOOGLE_MAPS_MAX_STOPS_PER_LINK - 1) {
    const leg = boxes.slice(startIndex, startIndex + GOOGLE_MAPS_MAX_STOPS_PER_LINK);
    const first = leg[0];
    const last = leg.at(-1);
    if (!first || !last || leg.length < 2) continue;
    const firstCoordinates = getInquiryRouteMapCoordinates(first.latitude, first.longitude);
    const lastCoordinates = getInquiryRouteMapCoordinates(last.latitude, last.longitude);
    if (!firstCoordinates || !lastCoordinates) continue;

    const params = new URLSearchParams({
      api: "1",
      origin: `${firstCoordinates[1]},${firstCoordinates[0]}`,
      destination: `${lastCoordinates[1]},${lastCoordinates[0]}`,
      travelmode: "driving",
    });
    const waypoints = leg.slice(1, -1).flatMap(box => {
      const coordinates = getInquiryRouteMapCoordinates(box.latitude, box.longitude);
      return coordinates ? [`${coordinates[1]},${coordinates[0]}`] : [];
    });
    if (waypoints.length) params.set("waypoints", waypoints.join("|"));
    links.push({ start: startIndex + 1, end: startIndex + leg.length, url: `https://www.google.com/maps/dir/?${params.toString()}` });
  }
  return links;
}

export default function InquiryRoutePlanner({ areas, initialRoutes, allowDemoPreview = true, teamPath = "/dashboard/inquiry/team", initialRiderId = "", initialAreaId = "", initialBranchId = "", hideRiderSelector = false }: { areas: InquiryRouteArea[]; initialRoutes: InquiryPlannedRoute[]; allowDemoPreview?: boolean; teamPath?: string; initialRiderId?: string; initialAreaId?: string; initialBranchId?: string; hideRiderSelector?: boolean }) {
  const router = useRouter();
  const optionsRequest = useRef(0);
  const [areaId, setAreaId] = useState(initialAreaId);
  const [branchId, setBranchId] = useState(initialBranchId);
  const [riderId, setRiderId] = useState(initialRiderId);
  const [routeDate, setRouteDate] = useState("");
  const [taskType, setTaskType] = useState<(typeof taskTypes)[number]>(taskTypes[0]);
  const [notes, setNotes] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [routeShown, setRouteShown] = useState(false);
  const [assignedRouteId, setAssignedRouteId] = useState<string | null>(null);
  const [options, setOptions] = useState<RouteOptions | null>(null);
  const selectedDemoBranch = options?.demoBranches?.find(item => item.branch.branch_id === branchId) ?? null;
  const selectedDatabaseDemoBranch = options?.branches.find(branch => branch.branch_id === branchId && isDatabaseDemoBranch(branch)) ?? null;
  const isGeneratedDemoBranch = selectedDemoBranch !== null;
  const isDemoBranch = isGeneratedDemoBranch || selectedDatabaseDemoBranch !== null;
  const [routes, setRoutes] = useState(initialRoutes);
  const [loading, setLoading] = useState(Boolean(initialAreaId));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [plannerStatus, setPlannerStatus] = useState("Choose an assigned area to begin.");
  const locatedBoxes = useMemo(() => options?.boxes.filter(box => getInquiryRouteMapCoordinates(box.latitude, box.longitude) !== null) ?? [], [options]);
  const unlocatedCount = (options?.boxes.length ?? 0) - locatedBoxes.length;
  const activeSelectedIds = selectedIds;
  const routeBoxes = activeSelectedIds.map(id => locatedBoxes.find(box => box.box_id === id)).filter((box): box is InquiryRouteBox => Boolean(box));
  const availableBoxes = locatedBoxes;
  const eligibleRiders = options?.riders ?? [];
  const selectedRiderEligible = eligibleRiders.some(rider => rider.rider_id === riderId);
  const googleMapsLinks = useMemo(() => routeShown ? makeGoogleMapsRouteLinks(routeBoxes) : [], [routeBoxes, routeShown]);

  async function loadOptions(nextAreaId: string, nextBranchId: string | null) {
    const requestId = ++optionsRequest.current;
    try {
      const params = new URLSearchParams({ areaId: nextAreaId });
      if (nextBranchId) params.set("branchId", nextBranchId);
      const response = await fetch(`/api/dashboard/inquiry/routes/options?${params}`, { cache: "no-store" });
      const result = await response.json() as RouteOptions & { error?: string };
      if (!response.ok) throw new Error(result.error || "Could not load route options.");
      if (requestId !== optionsRequest.current) return;
      const hasDatabaseDemoBranches = result.branches.some(isDatabaseDemoBranch);
      const generatedDemoBranches = !allowDemoPreview ? [] : nextBranchId
        ? options?.demoBranches ?? []
        : hasDatabaseDemoBranches ? [] : buildDemoBranches(result.area, result.demoAnchors ?? []);
      setOptions(current => ({
        ...result,
        demoBranches: nextBranchId ? current?.demoBranches ?? [] : generatedDemoBranches,
      }));
      const selectedBranch = nextBranchId ? result.branches.find(branch => branch.branch_id === nextBranchId) : null;
      if (nextBranchId) setPlannerStatus(`${result.boxes.length} ${selectedBranch && isDatabaseDemoBranch(selectedBranch) ? "saved demo" : "active"} stops loaded for the selected branch.`);
      else {
        if (hasDatabaseDemoBranches) {
          setPlannerStatus(`${result.branches.filter(isDatabaseDemoBranch).length} saved demo branches are available. Choose one to load its database stops.`);
        } else {
          const demoCount = generatedDemoBranches.reduce((count, item) => count + item.boxes.length, 0);
          setPlannerStatus(demoCount ? `${demoCount} demo locations loaded across three preview branches.` : "No demo coordinates are available for this assigned area.");
        }
      }
    } catch (loadError) {
      if (requestId !== optionsRequest.current) return;
      setOptions(null);
      setError(loadError instanceof Error ? loadError.message : "Could not load route options.");
      setPlannerStatus("Could not load route stops.");
    } finally {
      if (requestId === optionsRequest.current) setLoading(false);
    }
  }

  useEffect(() => {
    if (!initialAreaId) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void loadOptions(initialAreaId, initialBranchId || null);
    });
    // Initial task-form scope is loaded once when the planner opens.
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialAreaId, initialBranchId]);

  function chooseArea(nextAreaId: string) {
    setAreaId(nextAreaId);
    setBranchId("");
    setRiderId(hideRiderSelector ? initialRiderId : "");
    setSelectedIds([]);
    setRouteShown(false);
    setAssignedRouteId(null);
    setOptions(null);
    setError("");
    setMessage("");
    setPlannerStatus(nextAreaId ? "Loading this area's assigned branches and stops…" : "Choose an assigned area to begin.");
    if (nextAreaId) {
      setLoading(true);
      void loadOptions(nextAreaId, null);
    } else { optionsRequest.current += 1; setLoading(false); }
  }

  function chooseBranch(nextBranchId: string) {
    setBranchId(nextBranchId);
    setRiderId(hideRiderSelector ? initialRiderId : "");
    setSelectedIds([]);
    setRouteShown(false);
    setAssignedRouteId(null);
    setError("");
    setMessage("");
    const demo = options?.demoBranches?.find(item => item.branch.branch_id === nextBranchId);
    if (demo) {
      optionsRequest.current += 1;
      setLoading(false);
      setSelectedIds([]);
      setRiderId(demo.rider.rider_id);
      setOptions(current => current ? { ...current, riders: [demo.rider], boxes: demo.boxes } : current);
      setPlannerStatus(`${demo.boxes.length} demo stops available. Select stops to plan the route.`);
      return;
    }
    if (areaId && nextBranchId) {
      setLoading(true);
      setPlannerStatus("Loading active branch stopsâ€¦");
      setOptions(current => current ? { ...current, boxes: [], riders: [] } : current);
      void loadOptions(areaId, nextBranchId);
    }
    else { optionsRequest.current += 1; setLoading(false); setPlannerStatus("Choose an area and branch to load stops."); setOptions(current => current ? { ...current, boxes: [], riders: [] } : current); }
  }

  function toggleStop(boxId: string) {
    if (!branchId) {
      setMessage("Choose a demo branch first to select its stops.");
      return;
    }
    if (!selectedIds.includes(boxId) && selectedIds.length >= 100) {
      setMessage("A route can contain no more than 100 stops.");
      return;
    }
    setMessage("");
    setRouteShown(false);
    setAssignedRouteId(null);
    setSelectedIds(current => current.includes(boxId) ? current.filter(id => id !== boxId) : [...current, boxId]);
    setPlannerStatus("Stops updated. Generate the Google Maps route when the stop order is ready.");
  }

  function moveStop(index: number, offset: -1 | 1) {
    setRouteShown(false);
    setAssignedRouteId(null);
    setSelectedIds(current => {
      const nextIndex = index + offset;
      if (nextIndex < 0 || nextIndex >= current.length) return current;
      const next = [...current];
      [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
      return next;
    });
    setPlannerStatus("Stop order updated. Generate the Google Maps route when ready.");
  }

  function showRoute() {
    if (!options || !areaId || !branchId || !riderId || !selectedRiderEligible || activeSelectedIds.length < 1 || (!isDemoBranch && !routeDate)) return;
    setError("");
    setRouteShown(true);
    setMessage(isDemoBranch ? `Demo route link created with ${activeSelectedIds.length} ${activeSelectedIds.length === 1 ? "stop" : "stops"}. It is not saved or assigned.` : `Google Maps route link created for ${activeSelectedIds.length} ordered ${activeSelectedIds.length === 1 ? "stop" : "stops"}. Assign it when ready.`);
    setPlannerStatus("Google Maps directions are ready to open.");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!options || !routeShown || assignedRouteId || !areaId || !branchId || !riderId || !selectedRiderEligible || (!isDemoBranch && !routeDate) || activeSelectedIds.length < 1) return;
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
      setAssignedRouteId(result.routeId);
      setPlannerStatus("Route assigned. Open the Google Maps links below to follow the same stop order.");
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
        <h2 className="text-sm font-bold text-[#203526] sm:col-span-2 xl:col-span-4">{hideRiderSelector ? "1. Confirm this Rider’s assigned area and branch" : "1. Choose the area, branch, and Rider"}</h2>
        <label className="grid gap-1.5 text-sm font-semibold text-[#344639]">Assigned area
          <select value={areaId} onChange={event => chooseArea(event.target.value)} required className={field}>
            <option value="">Choose one of your active areas</option>
            {areas.map(area => <option key={area.area_id} value={area.area_id}>{area.area_name}</option>)}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm font-semibold text-[#344639]">Branch
          <select value={branchId} onChange={event => chooseBranch(event.target.value)} required disabled={!areaId || loading || !options} className={field}>
            <option value="">{areaId ? "Choose an eligible branch" : "Choose an area first"}</option>
            {options?.branches.map(branch => <option key={branch.branch_id} value={branch.branch_id}>{branch.branch_name}{isDatabaseDemoBranch(branch) ? " Â· Demo only" : ""}</option>)}
            {options?.demoBranches?.map(item => <option key={item.branch.branch_id} value={item.branch.branch_id}>{item.branch.branch_name} Â· Demo only</option>)}
          </select>
        </label>
        {!hideRiderSelector && <label className="grid gap-1.5 text-sm font-semibold text-[#344639]">Assigned Rider
          <select value={riderId} onChange={event => { setRiderId(event.target.value); setRouteShown(false); setAssignedRouteId(null); }} required disabled={!branchId || loading || !eligibleRiders.length} className={field}>
            <option value="">{branchId ? "Choose a Rider in this city" : "Choose a branch first"}</option>
            {eligibleRiders.map(rider => <option key={rider.rider_id} value={rider.rider_id}>{rider.rider_name}{isDemoBranch ? " Â· Demo only" : ""}</option>)}
          </select>
        </label>}
        {!isDemoBranch && <>
          <h2 className="text-sm font-bold text-[#203526] sm:col-span-2 xl:col-span-4">2. Add the route details</h2>
          <label className="grid gap-1.5 text-sm font-semibold text-[#344639]">Route date
          <input type="date" value={routeDate} onChange={event => { setRouteDate(event.target.value); setRouteShown(false); setAssignedRouteId(null); }} required={!isDemoBranch} className={field}/>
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

      {areas.length === 0 && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{allowDemoPreview ? "No active database areas are assigned to your account. Ask your City Admin to assign a real area to plan routes." : "No active areas are assigned to your branch yet. Ask your City Admin to assign an area to this branch."}</p>}
      {isGeneratedDemoBranch && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Preview for your assigned area, {options?.area.area_name}. These sample stops are generated in memory and are not saved or assigned.</p>}
      {selectedDatabaseDemoBranch && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Database demo branch for {options?.area.area_name}. Its DEMO boxes and sample route records are stored in the database; this preview will not overwrite or assign them.</p>}
      {areaId && options && !branchId && options.demoBranches?.length ? <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Preview branches are available in {options.area.area_name}. Choose a branch to load stops and generate its directions.</p> : null}
      {areaId && options && !branchId && options.branches.some(isDatabaseDemoBranch) && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Saved DEMO branches are available in {options.area.area_name}. Choose one to load its database-backed Rider and box stops.</p>}
      {options?.boxes.some(box => box.coordinates_unverified) && <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Some box GPS points conflict with this city and were excluded from route planning. Verify and update those box locations before assigning them to a route.</p>}
      {isDemoBranch && !locatedBoxes.length && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">This branch has no valid stop coordinates, so Google Maps directions cannot be generated yet.</p>}
      {areaId && options && options.branches.length === 0 && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{allowDemoPreview ? "No active database branches are assigned to this area. Preview branches are available for route planning." : "Your branch is not assigned to this area."}</p>}
      {branchId && options && eligibleRiders.length === 0 && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">No active Riders are assigned to this branch and area. <Link href={teamPath} className="font-bold underline">Create or assign a Rider</Link>.</p>}
      {loading && <p role="status" className="text-sm text-[#718073]">Loading the assigned area, branches, Riders, and stop locations…</p>}
      {error && <p role="alert" className="rounded-xl bg-[#fbeceb] p-3 text-sm text-[#913a34]">{error}</p>}
      {message && <p role="status" className="rounded-xl bg-[#edf6e9] p-3 text-sm text-[#276431]">{message}</p>}
      <div className="grid gap-2 rounded-xl border border-[#e3ebe0] bg-[#f8faf6] p-3 text-xs text-[#536455] sm:grid-cols-2" aria-live="polite">
        <p><span className="font-bold text-[#203526]">Planner:</span> {saving ? "Assigning route…" : loading ? "Loading assigned route data…" : error ? "Needs attention; see the message above." : !areaId ? "Choose an assigned area." : !branchId ? "Choose a branch to load stops." : !riderId ? "Choose a city Rider." : activeSelectedIds.length < 1 ? "Select at least one stop." : !isDemoBranch && !routeDate ? "Choose a route date." : routeShown ? "Google Maps directions are ready." : "Order the stops, then generate directions."}</p>
        <p><span className="font-bold text-[#203526]">Status:</span> {plannerStatus}</p>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(300px,.8fr)]">
        <section aria-label="Google Maps directions" className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div><h2 className="font-bold text-[#203526]">Google Maps directions</h2><p className="mt-1 text-xs text-[#718073]">Generate links for the selected stops in the exact visit order.</p></div>
            <span className="rounded-full bg-[#edf5e7] px-3 py-1 text-xs font-bold text-[#276431]">{routeShown ? `${activeSelectedIds.length} ordered stops` : "Route link not generated"}</span>
          </div>
          {!routeShown && <div className="grid min-h-56 place-items-center rounded-2xl border border-dashed border-[#cbd9c9] bg-[#f8faf6] p-6 text-center">
            <div><p className="font-semibold text-[#344639]">Your directions links will appear here</p><p className="mt-1 max-w-md text-sm text-[#718073]">Choose an area, branch, Rider, and at least one stop. Set the visit order, then generate the Google Maps route.</p></div>
          </div>}
          {routeShown && <div className="space-y-3">
            {isDemoBranch && <p role="note" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Demo coordinates are for preview only. Do not use these links for field navigation.</p>}
            {googleMapsLinks.map((leg, index) => <article key={`${leg.start}-${leg.end}`} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e3ebe0] bg-white p-4">
              <div><p className="font-bold text-[#203526]">{googleMapsLinks.length > 1 ? `Route leg ${index + 1}` : "Full route"}</p><p className="mt-1 text-xs text-[#718073]">Stops {leg.start}–{leg.end}{index > 0 ? ` · continues from stop ${leg.start}` : ""}</p></div>
              <a href={leg.url} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center rounded-lg bg-[#276431] px-4 text-sm font-bold text-white hover:bg-[#1e5228]">Open in Google Maps<span className="ml-2" aria-hidden="true">↗</span></a>
            </article>)}
            {googleMapsLinks.length > 1 && <p className="text-xs leading-5 text-[#718073]">This route is split into mobile-compatible links. Consecutive legs share their end and start stop, preserving the planned sequence.</p>}
            {assignedRouteId && <p role="status" className="rounded-xl bg-[#edf6e9] p-3 text-sm text-[#276431]">Route {assignedRouteId} is assigned to the selected Rider. Share the links above with them.</p>}
          </div>}
          <p className="mt-3 rounded-xl border border-[#e3ebe0] bg-white p-3 text-xs text-[#718073]">Google Maps calculates the road directions when opened. This planner does not embed a map or request a Google Maps API key.</p>
          {branchId && options && options.boxes.length === 0 && !isDemoBranch && <p className="mt-2 text-xs text-amber-800">No active donation boxes are linked to this area and branch. Ask your City Admin to check area, branch, and box assignments.</p>}
          {branchId && unlocatedCount > 0 && <p className="mt-2 text-xs text-amber-800">{unlocatedCount} active box{unlocatedCount === 1 ? " is" : "es are"} missing valid coordinates and cannot be linked to a Google Maps route until located.</p>}
        </section>
        <aside className="min-w-0 space-y-4">
          <section className="rounded-xl border border-[#e3ebe0] bg-white p-4">
            <h2 className="font-bold text-[#203526]">3. Select stops ({availableBoxes.length} available)</h2>
            <p className="mt-1 text-xs text-[#718073]">Choose the stops this Rider should visit. Stops need coordinates for Google Maps.</p>
            <div className="mt-3 max-h-64 space-y-1 overflow-y-auto">
              {availableBoxes.map(box => <label key={box.box_id} className={`flex items-start gap-2 rounded-lg px-2 py-2 text-xs ${branchId ? "cursor-pointer hover:bg-[#f5faf2]" : "opacity-75"}`}>
                <input type="checkbox" checked={activeSelectedIds.includes(box.box_id)} disabled={!branchId} onChange={() => toggleStop(box.box_id)} className="mt-0.5 accent-[#276431]"/>
                <span><b className="text-[#203526]">{box.box_id}</b><small className="block text-[#718073]">{box.location_description}</small></span>
              </label>)}
              {!branchId && options?.demoBranches?.length ? <p className="p-3 text-xs text-[#718073]">Choose a branch to load and select its stops.</p> : null}
              {branchId && locatedBoxes.length === 0 && <p className="p-3 text-xs text-[#718073]">No active boxes in this branch have valid coordinates yet.</p>}
            </div>
          </section>
          <section className={`rounded-xl border p-4 ${isDemoBranch ? "border-amber-200 bg-amber-50" : "border-[#e3ebe0] bg-[#fbfcf9]"}`}>
            <h2 className="font-bold text-[#203526]">4. Review the stop order</h2>
            <p className="mt-1 text-xs text-[#536455]">Use the arrows to set the visit order before generating directions.</p>
            <ol className="mt-3 max-h-72 space-y-2 overflow-y-auto">
              {routeBoxes.map((box, index) => <li key={box.box_id} className="flex items-center gap-2 rounded-lg border border-[#e3ebe0] bg-white p-2.5">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#276431] text-xs font-bold text-white">{index + 1}</span>
                <span className="min-w-0 flex-1"><b className="block text-xs text-[#203526]">{box.box_id}</b><small className="block truncate text-[10px] text-[#718073]">{box.location_description}</small></span>
                <button type="button" aria-label={`Move ${box.box_id} earlier`} disabled={index === 0} onClick={() => moveStop(index, -1)} className="rounded px-2 py-1 text-sm font-bold text-[#276431] disabled:opacity-30">â†‘</button>
                <button type="button" aria-label={`Move ${box.box_id} later`} disabled={index === routeBoxes.length - 1} onClick={() => moveStop(index, 1)} className="rounded px-2 py-1 text-sm font-bold text-[#276431] disabled:opacity-30">â†“</button>
                <button type="button" aria-label={`Remove ${box.box_id} from route`} onClick={() => toggleStop(box.box_id)} className="rounded-lg border border-[#e4b9b3] px-2 py-1 text-xs font-bold text-[#913a34]">Remove</button>
              </li>)}
              {!routeBoxes.length && <li className="rounded-lg bg-white p-3 text-xs text-[#718073]">No stops selected yet. Select at least one stop above.</li>}
            </ol>
            <button type="button" onClick={showRoute} disabled={loading || !areaId || !branchId || !riderId || !selectedRiderEligible || activeSelectedIds.length < 1 || (!isDemoBranch && !routeDate)} className="mt-4 h-11 w-full rounded-xl bg-[#276431] px-5 text-sm font-bold text-white hover:bg-[#1e5228] disabled:cursor-not-allowed disabled:opacity-50">{routeShown ? "Refresh Google Maps links" : "Generate Google Maps route"}</button>
            {routeShown && !isDemoBranch && <button type="submit" disabled={saving || loading || Boolean(assignedRouteId)} className="mt-2 h-11 w-full rounded-xl border border-[#276431] bg-white px-5 text-sm font-bold text-[#276431] hover:bg-[#f5faf2] disabled:cursor-not-allowed disabled:opacity-50">{saving ? "Assigning route…" : assignedRouteId ? "Route assigned to Rider" : "Assign route to Rider"}</button>}
            {isDemoBranch && <p className="mt-2 text-xs text-[#718073]">Demo directions are preview only; the route is never saved or assigned.</p>}
          </section>
        </aside>
      </div>
    </form>

    <section className="overflow-hidden rounded-2xl border border-[#e3ebe0] bg-white">
      <div className="border-b border-[#e9efe7] p-5"><h2 className="text-lg font-bold text-[#203526]">Routes you planned</h2><p className="mt-1 text-sm text-[#718073]">Route stops and completion status for your assigned areas.</p></div>
      <div className="divide-y divide-[#edf1eb]">
        {routes.map(route => <article key={route.route_id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div><p className="font-bold text-[#203526]">{route.route_id} Â· {route.area_name} Â· {route.branch_name}</p><p className="mt-1 text-xs text-[#718073]">{route.route_date} Â· {route.rider_name} Â· {route.stop_count} stops{route.route_notes ? ` Â· ${route.route_notes}` : ""}</p><p className="mt-1 text-xs text-[#718073]">Stop order: {route.box_ids.join(" â†’ ")}</p></div>
          <span className="rounded-full bg-[#edf5e7] px-3 py-1.5 text-xs font-bold text-[#276431]">{route.completed_count}/{route.stop_count} completed</span>
        </article>)}
        {!routes.length && <p className="p-8 text-center text-sm text-[#718073]">No routes have been assigned by you yet.</p>}
      </div>
    </section>
  </div>;
}



