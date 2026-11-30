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
