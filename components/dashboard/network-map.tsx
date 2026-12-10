'use client';
import { useEffect, useMemo, useRef, useState, useTransition, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import type { NetworkCity } from '@/lib/network-tree';
import { buildBoxPoints, cityMapBounds, getMapBoxes, type MapBox } from '@/lib/box-map';
import { hasBoxCoordinates } from '@/lib/box-coordinates';
import { useNetworkCity } from './network-city-selection';
import BoxLocationControl from './box-location-control';
import { formatCompactNumber } from '@/lib/number-format';

const Canvas = dynamic(() => import('./box-map-canvas'), { ssr: false, loading: () => <div className="grid h-[440px] place-items-center bg-[#051c18] text-sm text-[#a1c6b6] sm:h-[560px] lg:h-[640px]">Loading map…</div> });
const number = (value: number) => formatCompactNumber(value);
const located = (box: MapBox) => hasBoxCoordinates({ latitude: box.latitude ?? null, longitude: box.longitude ?? null });
const field = 'h-10 rounded-lg border border-[#dce8dc] bg-white px-3 text-xs text-[#203526]';

export default function NetworkMap({ cities, inventoryHref, canEdit = false, syncCityFilter = false, initialCity = 'all' }: { cities: NetworkCity[]; inventoryHref?: string; canEdit?: boolean; syncCityFilter?: boolean; initialCity?: string }) {
  const router = useRouter(), selection = useNetworkCity();
  const listRef = useRef<HTMLDivElement>(null), mapRef = useRef<HTMLDivElement>(null), detailsRef = useRef<HTMLDivElement>(null);
  const [gpsHelp, setGpsHelp] = useState(false);
  const [showDemoBoxes, setShowDemoBoxes] = useState(false);
  const [localCity, setLocalCity] = useState(initialCity), [pending, startTransition] = useTransition();
  const cityId = selection?.cityId ?? localCity, city = cities.find(item => item.id === cityId), label = city?.name || 'Pakistan';
  const [search, setSearch] = useState(''), [status, setStatus] = useState('all'), [gps, setGps] = useState('all');
  const [boxIdInput, setBoxIdInput] = useState(''), [boxLookupMessage, setBoxLookupMessage] = useState(''), [boxLookupError, setBoxLookupError] = useState(false);
  const [selectedId, setSelectedId] = useState(''), [page, setPage] = useState(0), [fitKey, setFitKey] = useState(0);
  const [focus, setFocus] = useState<[[number, number], [number, number]] | null>(null);
  const [picking, setPicking] = useState(false), [picked, setPicked] = useState<{ latitude: number; longitude: number } | null>(null);
  const allBoxes = useMemo(() => getMapBoxes(cities, cityId), [cities, cityId]);
  const regionDensities = useMemo(() => {
    const provinceForCity = (name: string): string | null => {
      const city = name.trim().toLowerCase();
      if ([
        'karachi','badin','dadu','hala','hyderabad','khipro','matiari','matli','mirpur khas',
        'moro','nawabshah','nawabshah (shaheed benazirabad)','sanghar','sukkur','talhar',
        'tando adam','tando allahyar','tando jam','tando muhammad khan','thatta','umerkot'
      ].includes(city)) return 'Sindh';
      if ([
        'lahore','faisalabad','multan','rawalpindi','sargodha','bahawalpur','duniyapur',
        'lodrah','kot addu','sialkot','gujranwala','gujrat','jhang','mianwali','okara',
        'rahim yar khan','sahiwal','sheikhupura','vehari','muzaffargarh','dera ghazi khan','dg khan'
      ].includes(city)) return 'Punjab';
      if (['peshawar','abbottabad','swabi','swat','mardan','mansehra','kohat','bannu','d.i. khan','dir'].includes(city)) return 'K.P.';
      if (['quetta','gwadar','turbat','khuzdar','zhob','lasbela'].includes(city)) return 'Baluchistan';
      if (city === 'islamabad') return 'F.C.T.';
      if (['gilgit','skardu','chilas','hunza','astore','ghizer'].includes(city)) return 'Northern Areas';
      if (['muzaffarabad','mirpur','bagh','rawalakot','kotli'].includes(city)) return 'Azad Kashmir';
      return null;
    };
    const counts = new Map<string, number>();
    allBoxes.forEach(box => {
      const province = provinceForCity(box.cityName);
      if (province) counts.set(province, (counts.get(province) ?? 0) + 1);
    });
    const total = allBoxes.length;
    return ['Punjab','Sindh','K.P.','Baluchistan','F.C.T.','Northern Areas','Azad Kashmir','F.A.T.A.'].map(name => {
      const count = counts.get(name) ?? 0;
      return { name, count, percentage: total ? Math.round((count / total) * 100) : 0 };
    });
  }, [allBoxes]);
  const [demoRegionDensities, setDemoRegionDensities] = useState<Array<{ name: string; count: number; percentage: number }> | null>(null);
  useEffect(() => {
    if (!showDemoBoxes) return;
    let cancelled = false;
    void fetch('/maps/pakistan-demo-regional-density.json')
      .then(response => response.ok ? response.json() : Promise.reject(new Error('Demo region density unavailable')))
      .then((rows: Array<{ name: string; count: number; percentage: number }>) => {
        if (!cancelled && Array.isArray(rows)) setDemoRegionDensities(rows);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [showDemoBoxes]);
  const visibleRegionDensities = showDemoBoxes && demoRegionDensities ? demoRegionDensities : regionDensities;
  const boxes = useMemo(() => getMapBoxes(cities, cityId, search, status), [cities, cityId, search, status]);
  const points = useMemo(() => buildBoxPoints(boxes), [boxes]);
  const list = useMemo(() => boxes.filter(box => gps === 'all' || (gps === 'located' ? located(box) : !located(box))), [boxes, gps]);
  const pages = Math.max(1, Math.ceil(list.length / 20)), currentPage = Math.min(page, pages - 1);
  const selected = boxes.find(box => box.id === selectedId);
  const bounds = useMemo(() => cityMapBounds(city, allBoxes), [city, allBoxes]);
  const locatedCount = useMemo(() => allBoxes.filter(located).length, [allBoxes]);
  const params = new URLSearchParams(inventoryHref?.split('?')[1] || ''); params.set('city', cityId);
  const inventoryLink = inventoryHref ? `${inventoryHref.split('?')[0]}?${params}` : undefined;
  useEffect(() => {
    let last = 0;
    const refresh = () => { if (document.visibilityState === 'visible' && Date.now() - last > 30000) { last = Date.now(); router.refresh(); } };
    window.addEventListener('focus', refresh); return () => window.removeEventListener('focus', refresh);
  }, [router]);
  function chooseCity(id: string) {
    if (selection) selection.setCityId(id); else setLocalCity(id);
    setSelectedId(''); setPicked(null); setPicking(false); setFocus(null); setPage(0); setFitKey(value => value + 1);
    if (syncCityFilter) {
      const url = new URL(window.location.href); url.searchParams.set('city', id);
      startTransition(() => router.replace(`${url.pathname}?${url.searchParams}`, { scroll: false }));
    }
  }
  function addGps() {
    if (selected) { setPicking(true); mapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    setGps(boxes.some(box => !located(box)) ? 'pending' : 'all'); setPage(0); setGpsHelp(true);
    listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function chooseBox(box: MapBox, fly = false) {
    setSelectedId(box.id); setPicked(null); setPicking(false); setGpsHelp(false);
    if (fly) { setFocus(located(box) ? [[box.longitude! - .005, box.latitude! - .005], [box.longitude! + .005, box.latitude! + .005]] : cityMapBounds(cities.find(city => city.id === box.cityId), getMapBoxes(cities, box.cityId))); setFitKey(value => value + 1); }
  }
  function locateDatabaseBox(rawId: string) {
    const id = rawId.trim().toLocaleUpperCase('en');
    const box = allBoxes.find(item => item.id.trim().toLocaleUpperCase('en') === id);
    if (!box) {
      setBoxLookupError(true);
      setBoxLookupMessage('No database box with that exact ID is available in the selected map area. Demo boxes cannot be searched.');
      return;
    }
    setBoxLookupError(false);
    setSearch(''); setStatus('all'); setGps('all'); setPage(0);
    chooseBox(box, true);
    setBoxLookupMessage(located(box)
      ? `Showing database box ${box.id} on the map.`
      : `Found database box ${box.id}, but it has no saved GPS location. The map is focused on its city.`);
    requestAnimationFrame(() => mapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  }
  function handleBoxLookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    locateDatabaseBox(boxIdInput);
  }
  return <section aria-label="Donation box location network" aria-busy={pending} className="mb-6 overflow-hidden rounded-3xl border border-[#dfe9d9] bg-white">
    <div ref={mapRef} className="network-map-fullscreen relative scroll-mt-6">
      <div className="absolute left-3 right-16 top-3 z-10 rounded-xl border border-[#dce8dc] bg-white/95 p-3 shadow-lg backdrop-blur-sm sm:left-4 sm:right-auto sm:w-[360px]">
        <form onSubmit={handleBoxLookup} className="flex items-end gap-2">
          <label className="grid min-w-0 flex-1 gap-1.5 text-xs font-semibold text-[#536455]">Go to a database box<input type="search" value={boxIdInput} onChange={event => { const value = event.target.value; setBoxIdInput(value); setBoxLookupMessage(''); const exactMatch = allBoxes.find(box => box.id.toLocaleUpperCase('en') === value.trim().toLocaleUpperCase('en')); if (value.trim() && exactMatch) locateDatabaseBox(value); }} maxLength={32} autoComplete="off" spellCheck={false} placeholder="Enter the exact box ID" className={field} /></label>
          <button type="submit" className="h-10 shrink-0 rounded-lg bg-[#276431] px-3 text-xs font-bold text-white">Locate</button>
        </form>
        {boxLookupMessage && <p role="status" aria-live="polite" className={`mt-2 text-xs ${boxLookupError ? 'text-[#913a34]' : 'text-[#276431]'}`}>{boxLookupMessage}</p>}
      </div>
      <Canvas
        points={points}
        densities={visibleRegionDensities}
        bounds={focus ?? bounds}
        fitKey={fitKey}
        selectedId={selected?.id || ''}
        label={label}
        showDemoBoxes={showDemoBoxes}
        fullscreenContainerRef={mapRef}
        onSelect={id => { const box = boxes.find(item => item.id === id); if (box) chooseBox(box); }}
        onPick={picking && selected && canEdit ? (latitude, longitude) => {
          setPicked({ latitude: Number(latitude.toFixed(6)), longitude: Number(longitude.toFixed(6)) });
          setPicking(false);
          requestAnimationFrame(() => detailsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
        } : undefined}
      />
    </div>
    <div className="flex flex-wrap items-start justify-between gap-5 bg-[#06241e] px-6 py-6 text-white sm:px-8">
      <div><p className="text-[10px] font-bold uppercase tracking-[.22em] text-[#86bb9f]">Live donation network</p><h2 className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">Boxes across <span className="text-[#65ff83]">{label}</span></h2><p className="mt-2 text-xs leading-5 text-[#b0cebd]">Region labels show each area’s share of the 49,000 demo boxes. Darker green means more boxes; database totals stay separate.</p></div>
      <div className="flex gap-6">{[[allBoxes.length, 'Registered boxes'], [locatedCount, 'GPS located']].map(([value, title]) => <div key={title}><p className="text-3xl font-black text-[#65ff83]">{number(Number(value))}</p><p className="mt-1 text-[10px] uppercase tracking-wider text-[#b0cebd]">{title}</p></div>)}</div>
    </div>
    <div className="flex flex-wrap items-center gap-2 border-b border-[#e8efe3] p-4" aria-label="Choose map city">
      <button type="button" onClick={() => chooseCity('all')} aria-pressed={cityId === 'all'} className={`rounded-xl border px-4 py-2 text-xs font-bold ${cityId === 'all' ? 'border-[#276431] bg-[#276431] text-white' : 'border-[#dce8dc] text-[#276431]'}`}>Pakistan</button>
      {city && <button type="button" aria-label={`Clear ${city.name} and show Pakistan`} onClick={() => chooseCity('all')} className="rounded-xl bg-[#edf5e8] px-3 py-2 text-xs font-bold text-[#276431]">{city.name} <span aria-hidden="true" className="ml-2">×</span></button>}
      <label className="ml-auto flex items-center gap-2 text-xs font-semibold text-[#536455]">City<select aria-label="Map city" value={cityId} onChange={event => chooseCity(event.target.value)} className={`${field} max-w-56`}><option value="all">Pakistan · accessible cities</option>{cities.map(item => <option key={item.id} value={item.id}>{item.name} · {number(item.registeredBoxes)}</option>)}</select></label>
      <button type="button" onClick={() => { setFocus(null); setFitKey(value => value + 1); }} className="rounded-lg border border-[#dce8dc] px-3 py-2 text-xs font-bold text-[#276431]">Fit {label}</button>
      {canEdit && <button type="button" disabled={!boxes.length} onClick={addGps} className="rounded-lg bg-[#276431] px-4 py-2 text-xs font-bold text-white disabled:opacity-50">{selected ? 'Pick GPS on map' : 'Add GPS location'}</button>}
      <button type="button" disabled={pending} onClick={() => startTransition(() => router.refresh())} className="rounded-lg border border-[#dce8dc] px-3 py-2 text-xs font-bold text-[#276431] disabled:opacity-50">{pending ? 'Refreshing…' : 'Refresh data'}</button>
    </div>
    <div className="flex flex-wrap items-center gap-3 border-b border-[#e8efe3] bg-[#f8fbf6] px-5 py-3">
      <label className="min-w-44 flex-1"><span className="sr-only">Find city, area, box, address or rider</span><input value={search} onChange={event => { setSearch(event.target.value); setPage(0); }} placeholder="Find box ID, area, QR code, address…" className={`${field} w-full`}/></label>
      <label className="flex items-center gap-2 text-xs text-[#536455]">Status<select value={status} onChange={event => { setStatus(event.target.value); setPage(0); }} className={field}><option value="all">All statuses</option>{[...new Set(allBoxes.map(box => box.status))].sort().map(value => <option key={value}>{value}</option>)}</select></label>
      <span role="status" className="text-xs text-[#536455]">{number(points.features.length)} dots · {number(boxes.length - points.features.length)} GPS pending</span>
    </div>
    <div className="flex flex-wrap items-center gap-3 border-b border-[#e8efe3] bg-[#f2f8ef] px-5 py-3">
      <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-[#276431]"><input type="checkbox" checked={showDemoBoxes} onChange={event => setShowDemoBoxes(event.target.checked)} className="size-4 accent-[#276431]"/>Show 49,000 simulated demo boxes</label>
      <span className="text-xs text-[#536455]">Dark green means denser; light green means fewer markers. Demo only; excluded from database totals and reports.</span>
    </div>
    <div className="border-b border-[#e8efe3] bg-[#fbfdf9] px-5 py-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div><p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#718073]">Pakistan box density</p><h3 className="mt-1 text-sm font-bold text-[#203526]">Registered box share by city</h3></div>
        <span className="text-[10px] text-[#718073]">Database records · darker = higher share</span>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {cities.map(item => {
          const densityTotal = getMapBoxes(cities, 'all').length;
          const share = densityTotal ? Math.round((getMapBoxes(cities, item.id).length / densityTotal) * 100) : 0;
          const intensity = Math.max(.12, Math.min(.92, share / 100));
          return <button type="button" key={item.id} onClick={() => chooseCity(item.id)} className="flex items-center justify-between gap-3 rounded-xl border border-[#dfe9d9] p-3 text-left" style={{ background: `rgba(38, 99, 49, ${intensity})` }}><span className={intensity > .55 ? "font-bold text-white" : "font-bold text-[#203526]"}>{item.name}</span><span className={intensity > .55 ? "text-sm font-black text-white" : "text-sm font-black text-[#276431]"}>{share}%</span></button>;
        })}
      </div>
    </div>
    {picking && selected && <div role="status" className="flex items-center justify-between gap-3 bg-[#fff4db] px-5 py-3 text-xs text-[#76561a]">Click the exact box location, then review and save its GPS coordinates.<button type="button" onClick={() => setPicking(false)} className="font-bold underline">Cancel</button></div>}
    <div className="flex flex-wrap items-center justify-between gap-3 bg-[#06241e] px-5 py-3 text-[11px] text-[#b0cebd]"><div className="flex flex-wrap gap-4">{[['#16a34a', 'Database boxes'], ...(showDemoBoxes ? [['#8bd17c', 'Synthetic demo boxes'] as [string, string]] : [])].map(([color, title]) => <span key={title}><i className="mr-2 inline-block size-3 rounded-full border-2 border-white" style={{ background: color, boxShadow: `0 0 8px ${color}` }}/>{title}</span>)}</div><span>Drag to explore · Zoom to inspect small demo boxes · Select a database box for details</span></div>
    {allBoxes.length - locatedCount > 0 && <p className="border-b border-[#e8efe3] bg-[#fff9eb] px-5 py-4 text-xs leading-5 text-[#76561a]"><b>{number(allBoxes.length - locatedCount)} boxes need GPS coordinates.</b> Their addresses are listed below. {canEdit ? 'Select a box to save its location.' : 'Ask your City or Branch Admin to save their locations.'} Monthly box totals do not contain individual GPS locations.</p>}
    <div className="grid gap-5 p-5 lg:grid-cols-2"><div ref={listRef} className="scroll-mt-6">{gpsHelp && <p role="status" className="mb-3 rounded-xl bg-[#e7f7e8] p-3 text-xs font-semibold text-[#276431]">Select a box below to add its GPS location. You can enter coordinates, use your current GPS, or choose the location on the map.</p>}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-bold text-[#203526]">Box locations ({number(list.length)})</h3><label><span className="sr-only">GPS status</span><select value={gps} onChange={event => { setGps(event.target.value); setPage(0); }} className={field}><option value="all">All box locations</option><option value="pending">GPS pending</option><option value="located">GPS located</option></select></label></div>
      <div className="max-h-80 overflow-y-auto rounded-xl border border-[#e3ebe0]">{list.slice(currentPage * 20, (currentPage + 1) * 20).map(box => <button type="button" key={box.id} aria-pressed={selectedId === box.id} onClick={() => chooseBox(box, true)} className={`flex w-full items-start justify-between gap-3 border-b border-[#e9efe7] p-3 text-left last:border-0 ${selectedId === box.id ? 'bg-[#edf6e9]' : 'hover:bg-[#f8fbf6]'}`}><span><b className="text-xs text-[#203526]">{box.id}</b><span className="mt-1 block text-[11px] text-[#718073]">{box.area} · {box.cityName}</span></span><span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${located(box) ? 'bg-[#e8f4e5] text-[#276431]' : 'bg-[#fff4db] text-[#91661c]'}`}>{located(box) ? 'Located' : canEdit ? 'Add GPS' : 'GPS pending'}</span></button>)}{!list.length && <p className="p-6 text-center text-xs text-[#718073]">{allBoxes.length ? 'No boxes match these filters.' : 'No registered boxes in this access scope.'}</p>}</div>
      {pages > 1 && <div className="mt-3 flex items-center justify-between text-xs text-[#536455]"><button disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)} className="rounded-lg border px-3 py-2 disabled:opacity-40">Previous</button><span>Page {number(currentPage + 1)} of {number(pages)}</span><button disabled={currentPage >= pages - 1} onClick={() => setPage(currentPage + 1)} className="rounded-lg border px-3 py-2 disabled:opacity-40">Next</button></div>}
    </div><div ref={detailsRef} aria-live="polite" aria-label="Selected box details" className="rounded-2xl border border-[#e3ebe0] bg-[#f8fbf6] p-4">
      {selected ? <><div className="flex items-start justify-between"><div><p className="text-[10px] font-bold uppercase tracking-widest text-[#718073]">Donation box</p><h3 className="mt-1 text-lg font-bold text-[#203526]">{selected.id}</h3></div><button type="button" aria-label="Close box details" onClick={() => { setSelectedId(''); setPicking(false); setPicked(null); }} className="rounded-lg px-3 py-1 text-[#536455]">×</button></div><dl className="mt-4 grid grid-cols-2 gap-4 text-xs">{[['City', selected.cityName], ['Area', selected.area], ['Status', selected.status], ['Rider', selected.rider || 'Not assigned'], ['Address', selected.location || 'Not supplied'], ['QR code', selected.qr], ['Latitude', selected.latitude ?? 'Not saved'], ['Longitude', selected.longitude ?? 'Not saved']].map(([title, value]) => <div key={title}><dt className="text-[#718073]">{title}</dt><dd className="mt-1 break-words font-semibold text-[#344639]">{value}</dd></div>)}</dl>{located(selected) && <a target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/?mlat=${selected.latitude}&mlon=${selected.longitude}#map=18/${selected.latitude}/${selected.longitude}`} className="mt-4 inline-block text-xs font-bold text-[#276431]">Open location in OpenStreetMap ↗</a>}{canEdit && <><button type="button" onClick={() => { if (picking) setPicking(false); else addGps(); }} className="mt-4 block rounded-lg border border-[#dce8dc] bg-white px-3 py-2 text-xs font-bold text-[#276431]">{picking ? 'Cancel location picking' : 'Choose location on this map'}</button><BoxLocationControl key={`${selected.id}:${picked?.latitude ?? selected.latitude}:${picked?.longitude ?? selected.longitude}`} boxId={selected.id} latitude={picked?.latitude ?? selected.latitude} longitude={picked?.longitude ?? selected.longitude} onSaved={() => { setPicking(false); setPicked(null); }}/></>}</> : <div className="grid min-h-44 content-center gap-2 text-center"><p className="text-sm font-bold text-[#203526]">Explore your donation network</p><p className="mx-auto max-w-xs text-xs leading-5 text-[#718073]">Select a dot or box from the list to see its address, rider and location details.</p></div>}
      {inventoryLink && <Link href={inventoryLink} className="mt-5 inline-block rounded-lg bg-[#276431] px-4 py-2 text-xs font-bold text-white">Open {city?.name || 'accessible'} box inventory →</Link>}
    </div></div>
    <p className="border-t border-[#e8efe3] px-5 py-3 text-[11px] leading-5 text-[#718073]">Regional shading shows the share of registered boxes. Individual dots appear after zooming in; year and channel filters apply to reports below. Every located record remains available in the list.</p>
  </section>;
}
