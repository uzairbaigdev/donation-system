"use client";

import { fetchResponse } from "@/lib/client-request";
import { getInquiryRouteMapCoordinates } from "@/lib/inquiry-route-map-data";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { DataRecord } from "@/lib/dashboard-types";

type Rider = DataRecord & {
  rider_id: string;
  rider_name: string;
  city_id: string;
  employment_status: string;
  branch_id: string | null;
  branch_name?: string | null;
  assigned_area_id: string | null;
  assigned_area_name: string | null;
};

type Box = DataRecord & {
  box_id: string;
  city_id: string;
  city_name: string;
  area: string;
  box_status: string;
  branch_ids: string[] | null;
  latitude: number | string | null;
  longitude: number | string | null;
  location_description?: string | null;
};

const taskTypes = ["Scheduled Collection", "Box Verification", "Follow-up Visit"] as const;
const fieldClass = "h-10 w-full rounded-lg border border-[#dce8dc] bg-white px-3 text-sm font-normal text-[#203526] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#61bb46]";
const MAPS_STOPS_PER_LINK = 5;

function makeDirectionsLinks(boxes: Box[]) {
  const links: Array<{ start: number; end: number; url: string }> = [];
  if (boxes.length === 1) {
    const point = getInquiryRouteMapCoordinates(boxes[0].latitude, boxes[0].longitude);
    if (!point) return links;
    const params = new URLSearchParams({ api: "1", destination: `${point[1]},${point[0]}`, travelmode: "driving" });
    return [{ start: 1, end: 1, url: `https://www.google.com/maps/dir/?${params}` }];
  }
  for (let offset = 0; offset < boxes.length - 1; offset += MAPS_STOPS_PER_LINK - 1) {
    const leg = boxes.slice(offset, offset + MAPS_STOPS_PER_LINK);
    const first = leg[0];
    const last = leg.at(-1);
    if (!first || !last) continue;
    const origin = getInquiryRouteMapCoordinates(first.latitude, first.longitude);
    const destination = getInquiryRouteMapCoordinates(last.latitude, last.longitude);
    if (!origin || !destination) continue;
    const params = new URLSearchParams({ api: "1", origin: `${origin[1]},${origin[0]}`, destination: `${destination[1]},${destination[0]}`, travelmode: "driving" });
    const waypoints = leg.slice(1, -1).flatMap(box => {
      const point = getInquiryRouteMapCoordinates(box.latitude, box.longitude);
      return point ? [`${point[1]},${point[0]}`] : [];
    });
    if (waypoints.length) params.set("waypoints", waypoints.join("|"));
    links.push({ start: offset + 1, end: offset + leg.length, url: `https://www.google.com/maps/dir/?${params}` });
  }
  return links;
}

export default function RiderAssignmentForm({ riders, boxes }: { riders: DataRecord[]; boxes: DataRecord[] }) {
  const router = useRouter();
  const activeRiders = (riders as Rider[]).filter(rider => rider.employment_status === "Active");
  const activeBoxes = (boxes as Box[]).filter(box => box.box_status === "Active");
  const [riderId, setRiderId] = useState("");
  const [taskType, setTaskType] = useState<(typeof taskTypes)[number]>(taskTypes[0]);
  const [routeNotes, setRouteNotes] = useState("");
  const [selectedBoxIds, setSelectedBoxIds] = useState<string[]>([]);
  const [directionsReady, setDirectionsReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [assignmentOpen, setAssignmentOpen] = useState(false);
  const rider = activeRiders.find(item => item.rider_id === riderId);
  const availableBoxes = activeBoxes.filter(box => box.city_id === rider?.city_id
    && Boolean(rider?.branch_id && box.branch_ids?.includes(rider.branch_id))
    && Boolean(rider?.assigned_area_name && box.area.trim().toLowerCase() === rider.assigned_area_name.trim().toLowerCase())
    && Boolean(getInquiryRouteMapCoordinates(box.latitude, box.longitude)));
  const selectedBoxes = selectedBoxIds.map(id => availableBoxes.find(box => box.box_id === id)).filter((box): box is Box => Boolean(box));
  const directionsLinks = directionsReady ? makeDirectionsLinks(selectedBoxes) : [];

  function chooseRider(nextRiderId: string) {
    setRiderId(nextRiderId);
    setSelectedBoxIds([]);
    setDirectionsReady(false);
    setError("");
    setSuccess("");
  }

  function toggleBox(boxId: string) {
    setSelectedBoxIds(current => current.includes(boxId) ? current.filter(id => id !== boxId) : [...current, boxId]);
    setDirectionsReady(false);
  }

  function moveBox(index: number, direction: -1 | 1) {
    setSelectedBoxIds(current => {
      const nextIndex = index + direction;
      if (nextIndex < 0 || nextIndex >= current.length) return current;
      const next = [...current];
      [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
      return next;
    });
    setDirectionsReady(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!rider?.branch_id || !rider.assigned_area_id || selectedBoxes.length === 0 || !directionsReady || directionsLinks.length === 0) {
      setError("Choose a Rider with an assigned area and branch, select and order at least one located stop, then generate directions.");
      return;
    }
    setBusy(true);
    setError("");
    setSuccess("");
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form).entries());
    try {
      const response = await fetchResponse("/api/dashboard/inquiry/routes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          riderId,
          areaId: rider.assigned_area_id,
          branchId: rider.branch_id,
          routeDate: values.taskDate,
          taskType,
          notes: routeNotes.trim(),
          boxIds: selectedBoxIds,
        }),
      });
      const result = await response.json() as { routeId?: string; assignedStops?: number; error?: string; diagnostic?: string };
      if (!response.ok || !result.routeId) throw new Error([result.error || "Could not assign the route and rider tasks.", result.diagnostic].filter(Boolean).join(" "));
      setSuccess(`Route ${result.routeId} and ${result.assignedStops ?? selectedBoxes.length} ordered Rider task${(result.assignedStops ?? selectedBoxes.length) === 1 ? "" : "s"} assigned together.`);
      setRiderId("");
      setTaskType(taskTypes[0]);
      setRouteNotes("");
      setSelectedBoxIds([]);
      setDirectionsReady(false);
      form.reset();
      router.refresh();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Could not assign the route and rider tasks.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mb-6 rounded-2xl border border-[#dce8dc] bg-white shadow-[0_3px_14px_rgba(28,52,33,.035)]">
      <button
        type="button"
        aria-expanded={assignmentOpen}
        aria-controls="rider-assignment-form"
        onClick={() => setAssignmentOpen(open => !open)}
        className="block w-full cursor-pointer px-5 py-4 text-left font-bold text-[#203526] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#61bb46]"
      >
        Assign a Rider and plan route <span className="ml-2 text-sm font-normal text-[#718073]">Select ordered stops and assign the route with its tasks in one step.</span>
      </button>
      <form id="rider-assignment-form" onSubmit={submit} className={`${assignmentOpen ? "grid" : "hidden"} gap-4 border-t border-[#e9efe7] p-5 sm:grid-cols-2 xl:grid-cols-4`}>
        <label className="grid gap-1.5 text-xs font-semibold text-[#536455]">
          Rider
          <select value={riderId} onChange={event => chooseRider(event.target.value)} required className={fieldClass}>
            <option value="">Choose an active Rider</option>
            {activeRiders.map(item => <option key={item.rider_id} value={item.rider_id}>{item.rider_name} · {item.assigned_area_name || "Unassigned"} · {item.branch_id || "No branch"}</option>)}
          </select>
        </label>
        <label className="grid gap-1.5 text-xs font-semibold text-[#536455]">
          Task and route date
          <input name="taskDate" type="date" required className={fieldClass}/>
        </label>
        <label className="grid gap-1.5 text-xs font-semibold text-[#536455]">
          Task type
          <select value={taskType} onChange={event => setTaskType(event.target.value as (typeof taskTypes)[number])} className={fieldClass}>
            {taskTypes.map(item => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
        <label className="grid gap-1.5 text-xs font-semibold text-[#536455]">
          Assigned area
          <input value={rider?.assigned_area_name ?? ""} readOnly placeholder="Choose a Rider first" className={`${fieldClass} read-only:bg-[#f5f7f3]`}/>
        </label>
        <label className="grid gap-1.5 text-xs font-semibold text-[#536455]">
          Assigned branch
          <input value={rider?.branch_name ?? rider?.branch_id ?? ""} readOnly placeholder="Choose a Rider first" className={`${fieldClass} read-only:bg-[#f5f7f3]`}/>
        </label>
        <div className="grid gap-2 sm:col-span-2 xl:col-span-4">
          <div><h3 className="text-sm font-bold text-[#203526]">Route stops · {selectedBoxes.length} selected</h3><p className="mt-1 text-xs text-[#718073]">Stops are limited to this Rider’s assigned area and branch. Coordinates come from each saved donation box location.</p></div>
          <div className="max-h-56 space-y-1 overflow-y-auto rounded-xl border border-[#e3ebe0] bg-[#fbfcf9] p-2">
            {availableBoxes.map(box => <label key={box.box_id} className="flex cursor-pointer items-start gap-2 rounded-lg px-2 py-2 text-xs hover:bg-white">
              <input type="checkbox" checked={selectedBoxIds.includes(box.box_id)} onChange={() => toggleBox(box.box_id)} disabled={!riderId} className="mt-0.5 accent-[#276431]"/>
              <span><b className="text-[#203526]">{box.box_id}</b><small className="block text-[#718073]">{box.location_description || `${box.area} · ${box.city_name}`}</small><small className="block text-[#718073]">Latitude {box.latitude} · Longitude {box.longitude}</small></span>
            </label>)}
            {!riderId && <p className="p-3 text-xs text-[#718073]">Choose a Rider to load boxes assigned to their area and branch.</p>}
            {riderId && availableBoxes.length === 0 && <p className="p-3 text-xs text-[#718073]">No active boxes with coordinates are mapped to this Rider’s area and branch.</p>}
          </div>
          <div className="rounded-xl border border-[#e3ebe0] p-3">
            <p className="text-xs font-bold text-[#203526]">Visit order</p>
            {selectedBoxes.length === 0 ? <p className="mt-2 text-xs text-[#718073]">Select one or more stops above.</p> : <ol className="mt-2 space-y-1">
              {selectedBoxes.map((box, index) => <li key={box.box_id} className="flex items-center gap-2 rounded-lg bg-[#f8faf6] px-2 py-1.5 text-xs">
                <span className="font-bold text-[#276431]">{index + 1}.</span><span className="flex-1 font-semibold text-[#203526]">{box.box_id}<small className="block font-normal text-[#718073]">Latitude {box.latitude} · Longitude {box.longitude}</small></span>
                <button type="button" aria-label={`Move ${box.box_id} earlier`} disabled={index === 0} onClick={() => moveBox(index, -1)} className="px-2 font-bold text-[#276431] disabled:opacity-30">↑</button>
                <button type="button" aria-label={`Move ${box.box_id} later`} disabled={index === selectedBoxes.length - 1} onClick={() => moveBox(index, 1)} className="px-2 font-bold text-[#276431] disabled:opacity-30">↓</button>
                <button type="button" onClick={() => toggleBox(box.box_id)} className="px-2 font-semibold text-[#913a34]">Remove</button>
              </li>)}
            </ol>}
            <button type="button" disabled={selectedBoxes.length === 0} onClick={() => { setDirectionsReady(true); setError(""); }} className="mt-3 h-9 rounded-lg border border-[#cddfc7] bg-white px-3 text-xs font-bold text-[#276431] disabled:opacity-50">Generate route directions</button>
            {directionsReady && directionsLinks.length > 0 && <div className="mt-3 flex flex-wrap gap-2">
              {directionsLinks.map((link, index) => <a key={`${link.start}-${link.end}`} href={link.url} target="_blank" rel="noreferrer" className="rounded-lg bg-[#276431] px-3 py-2 text-xs font-bold text-white">{directionsLinks.length > 1 ? `Open route leg ${index + 1} (stops ${link.start}–${link.end})` : "Preview route in Google Maps"} ↗</a>)}
            </div>}
          </div>
          <label className="grid gap-1.5 text-xs font-semibold text-[#536455]">Route notes <span className="font-normal text-[#718073]">Optional route instructions for the Rider, up to 500 characters.</span>
            <textarea value={routeNotes} onChange={event => setRouteNotes(event.target.value.slice(0, 500))} rows={3} maxLength={500} placeholder="Add route instructions or collection notes" className="w-full resize-y rounded-lg border border-[#dce8dc] bg-white px-3 py-2 text-sm font-normal text-[#203526] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#61bb46]"/>
          </label>
        </div>
        {activeRiders.length === 0 && <p className="text-sm text-[#76561a] sm:col-span-2 xl:col-span-4">There are no active Riders available to assign.</p>}
        {error && <p role="alert" className="text-sm text-[#913a34] sm:col-span-2 xl:col-span-4">{error}</p>}
        {success && <p role="status" className="text-sm text-[#276431] sm:col-span-2 xl:col-span-4">{success}</p>}
        <div className="sm:col-span-2 xl:col-span-4">
          <button disabled={busy || !riderId || selectedBoxes.length === 0 || !directionsReady || directionsLinks.length === 0} className="h-10 rounded-lg bg-[#276431] px-4 text-sm font-semibold text-white hover:bg-[#1f5129] disabled:opacity-50">
            {busy ? "Assigning route and tasks…" : "Assign route and Rider tasks"}
          </button>
        </div>
      </form>
    </section>
  );
}
