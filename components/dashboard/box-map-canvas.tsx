'use client';
import { useEffect, useRef, useState } from 'react';
import type { Map as LibreMap, GeoJSONSource } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { Feature, FeatureCollection, Geometry, Point } from 'geojson';
import { PAKISTAN_BOUNDS, type BoxPointProperties } from '@/lib/box-map';

function normalizeRegion(value: string): string {
  const normalized = value.toLowerCase().replace(/[^a-z]/g, '');
  if (['punjab'].includes(normalized)) return 'punjab';
  if (['sind','sindh'].includes(normalized)) return 'sindh';
  if (['kp','khyberpakhtunkhwa','kppr'].includes(normalized)) return 'khyberpakhtunkhwa';
  if (['baluchistan','balochistan'].includes(normalized)) return 'balochistan';
  if (['fct','federalcapitalterritory','islamabad'].includes(normalized)) return 'islamabad';
  if (['azadkashmir','azadjamukashmir'].includes(normalized)) return 'azadkashmir';
  if (['northernareas','gilgitbaltistan'].includes(normalized)) return 'gilgitbaltistan';
  if (['fata','fatatribalareas'].includes(normalized)) return 'fata';
  return normalized;
}

type RegionProperties = Record<string, unknown> & {
  name?: string;
  densityName?: string;
  percentage?: number;
  boxCount?: number;
  densityLevel?: number;
};

function regionLabelPoint(feature: Feature<Geometry, RegionProperties>): [number, number] {
  const coordinates: number[][] = [];
  const collect = (value: unknown): void => {
    if (!Array.isArray(value)) return;
    if (typeof value[0] === 'number' && typeof value[1] === 'number') coordinates.push([value[0], value[1]]);
    else value.forEach(collect);
  };
  collect(feature.geometry && 'coordinates' in feature.geometry ? feature.geometry.coordinates : []);
  if (!coordinates.length) return [69.2, 30];
  let west = Infinity, south = Infinity, east = -Infinity, north = -Infinity;
  coordinates.forEach(([lng, lat]) => {
    west = Math.min(west, lng); east = Math.max(east, lng); south = Math.min(south, lat); north = Math.max(north, lat);
  });
  return [(west + east) / 2, (south + north) / 2];
}

type Props = {
  points: FeatureCollection<Point, BoxPointProperties>;
  densities?: { name: string; count: number; percentage: number }[];
  bounds: [[number, number], [number, number]];
  selectedId: string;
  onSelect: (id: string) => void;
  onPick?: (latitude: number, longitude: number) => void;
  fitKey: number;
  label: string;
  showDemoBoxes: boolean;
  fullscreenContainerRef: { current: HTMLDivElement | null };
};
export default function BoxMapCanvas({ points, densities = [], bounds, selectedId, onSelect, onPick, fitKey, label, showDemoBoxes, fullscreenContainerRef }: Props) {
  const container = useRef<HTMLDivElement>(null), instance = useRef<LibreMap | null>(null);
  const latest = useRef({ points, densities, bounds, onSelect, onPick });
  const [ready, setReady] = useState(false), [error, setError] = useState('');
  const [demoError, setDemoError] = useState('');
  const [demoLoaded, setDemoLoaded] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => { latest.current = { points, densities, bounds, onSelect, onPick }; });
  useEffect(() => {
    let cancelled = false, map: LibreMap | undefined, observer: ResizeObserver | undefined;
    let lastValidCamera: { center: [number, number]; zoom: number } | null = null;
    let restoringCamera = false;
    const keepCameraOnPakistan = () => {
      if (!map || !map.getLayer('pakistan-fill')) return;
      const center = map.getCenter();
      const isOnPakistan = map.queryRenderedFeatures(map.project(center), { layers: ['pakistan-fill'] }).length > 0;
      if (isOnPakistan) {
        lastValidCamera = { center: [center.lng, center.lat], zoom: map.getZoom() };
      } else if (lastValidCamera && !restoringCamera) {
        restoringCamera = true;
        map.once('moveend', () => { restoringCamera = false; });
        map.easeTo({ ...lastValidCamera, duration: 250 });
      }
    };
    void import('maplibre-gl').then(lib => {
      if (cancelled || !container.current) return;
      lib.setWorkerUrl(new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).toString());
      map = new lib.Map({ container: container.current, style: 'https://tiles.openfreemap.org/styles/dark',
        bounds: latest.current.bounds, fitBoundsOptions: { padding: 45, maxZoom: 13 },
        maxBounds: PAKISTAN_BOUNDS, minZoom: 3, maxZoom: 16, renderWorldCopies: false, attributionControl: { compact: true } });
      const lockPakistanZoomOut = () => {
        const zoom = map?.cameraForBounds(PAKISTAN_BOUNDS, { padding: 45 })?.zoom;
        if (zoom !== undefined) map?.setMinZoom(Math.max(3, zoom));
      };
      instance.current = map;
      map.addControl(new lib.NavigationControl({ showCompass: true }), 'top-right');
      map.addControl(new lib.ScaleControl({ maxWidth: 110, unit: 'metric' }), 'bottom-left');
      map.addControl(new lib.FullscreenControl({ container: fullscreenContainerRef.current ?? undefined }), 'top-right');
      map.on('load', () => {
        if (!map || cancelled) return;
        lockPakistanZoomOut();
        // Keep geographic detail subtle inside Pakistan; the outside mask clips it away.
        for (const layer of map.getStyle().layers) {
          const name = `${layer.id} ${'source-layer' in layer ? layer['source-layer'] : ''}`;
          if (layer.type === 'background') {
            map.setPaintProperty(layer.id, 'background-color', '#051c18');
          } else if (layer.type === 'line' && /boundary|waterway|transportation|road|highway/i.test(name) && !/tunnel/i.test(layer.id)) {
            map.setLayoutProperty(layer.id, 'visibility', 'visible');
            const isBoundary = /boundary/i.test(name), isWaterway = /waterway/i.test(name);
            const isCasing = /casing|outline/i.test(layer.id), isMajorRoad = /motorway|major|primary|trunk/i.test(layer.id);
            map.setPaintProperty(layer.id, 'line-color', isWaterway ? '#6ba8ab' : isBoundary ? '#54786a' : isCasing ? '#63796d' : '#b7c8bb');
            map.setPaintProperty(layer.id, 'line-opacity', isBoundary ? .68 : isWaterway ? .72 : .9);
            map.setPaintProperty(layer.id, 'line-width', ['interpolate', ['linear'], ['zoom'], 4, .55, 10, isMajorRoad ? 1.25 : .9, 16, isCasing && isMajorRoad ? 3.2 : isMajorRoad ? 2.2 : isCasing ? 2 : 1.5]);
          } else if (layer.type === 'fill' && /building/i.test(name)) {
            map.setLayoutProperty(layer.id, 'visibility', 'visible');
            map.setPaintProperty(layer.id, 'fill-color', '#c6d6cb');
            map.setPaintProperty(layer.id, 'fill-opacity', ['interpolate', ['linear'], ['zoom'], 12, .08, 16, .34]);
            if (layer.paint?.['fill-outline-color'] !== undefined) map.setPaintProperty(layer.id, 'fill-outline-color', '#9aad9f');
          } else if (layer.type === 'fill' && /water|park|wood|forest/i.test(name)) {
            map.setLayoutProperty(layer.id, 'visibility', 'visible');
            map.setPaintProperty(layer.id, 'fill-color', /water/i.test(name) ? '#cde7df' : '#dfece1');
            map.setPaintProperty(layer.id, 'fill-opacity', /water/i.test(name) ? .35 : .12);
          } else if (layer.type === 'symbol' && layer.layout?.['text-field'] && /place|city|town|state|country|transportation_name|road_name/i.test(name)) {
            map.setPaintProperty(layer.id, 'text-color', '#475569');
            map.setPaintProperty(layer.id, 'text-halo-color', '#ffffff');
          } else {
            map.setLayoutProperty(layer.id, 'visibility', 'none');
          }
        }
        const detailLayer = map.getStyle().layers.find(layer => layer.type !== 'background')?.id;
        map.addSource('pakistan-boundary', { type: 'geojson', data: '/maps/pakistan-boundary.geojson', attribution: 'Made with Natural Earth' });
        map.addLayer({ id: 'pakistan-fill', type: 'fill', source: 'pakistan-boundary', paint: { 'fill-color': '#ffffff', 'fill-opacity': 1 } }, detailLayer);
        map.once('idle', () => {
          if (cancelled || !map) return;
          keepCameraOnPakistan();
          map.on('moveend', keepCameraOnPakistan);
        });
        // A world polygon with Pakistan cut out hides neighbouring geography and labels.
        map.addSource('pakistan-outside-mask', { type: 'geojson', data: '/maps/pakistan-outside-mask.geojson' });
        map.addLayer({ id: 'pakistan-outside-mask', type: 'fill', source: 'pakistan-outside-mask', paint: { 'fill-color': '#051c18', 'fill-opacity': 1 } });
        map.addLayer({ id: 'pakistan-glow', type: 'line', source: 'pakistan-boundary', paint: { 'line-color': '#d8e5dd', 'line-width': 6, 'line-opacity': .2, 'line-blur': 4 } });
        map.addLayer({ id: 'pakistan-outline', type: 'line', source: 'pakistan-boundary', paint: { 'line-color': '#becdc2', 'line-width': 1.5, 'line-opacity': 1 } });
        void fetch('/maps/pakistan-regions.geojson').then(response => response.ok ? response.json() : Promise.reject(new Error('Regions unavailable')))
          .then((regions: FeatureCollection<Geometry, RegionProperties>) => {
            if (!map || cancelled) return;
            const densityByRegion = new Map(latest.current.densities.map(item => [normalizeRegion(item.name), item]));
            const maximumBoxes = Math.max(0, ...latest.current.densities.map(item => item.count));
            const enriched: FeatureCollection<Geometry, RegionProperties> = {
              type: 'FeatureCollection',
              features: regions.features.map(feature => {
                const rawName = String(feature.properties?.name || '');
                const density = densityByRegion.get(normalizeRegion(rawName));
                return { ...feature, properties: { ...feature.properties, densityName: rawName, percentage: density?.percentage ?? 0, boxCount: density?.count ?? 0, densityLevel: maximumBoxes ? ((density?.count ?? 0) / maximumBoxes) * 100 : 0 } };
              }),
            };
            map.addSource('pakistan-regions', { type: 'geojson', data: enriched });
            map.addLayer({
              id: 'pakistan-region-density',
              type: 'fill',
              source: 'pakistan-regions',
              paint: {
                'fill-color': [
                  'interpolate', ['linear'], ['get', 'densityLevel'],
                  0, '#edf5e8',
                  25, '#bdd8af',
                  50, '#86b877',
                  75, '#4f9650',
                  100, '#276431'
                ],
                'fill-opacity': ['interpolate', ['linear'], ['zoom'], 3, .92, 8, .78, 8.5, .58, 10, .18],
              },
            });
            map.addLayer({
              id: 'pakistan-region-borders',
              type: 'line',
              source: 'pakistan-regions',
              paint: { 'line-color': '#ffffff', 'line-width': 1.2, 'line-opacity': .9 },
            });
            const labels: FeatureCollection<Point, { name: string; percentage: number }> = {
              type: 'FeatureCollection',
              features: enriched.features.map(feature => ({
                type: 'Feature',
                properties: { name: String(feature.properties?.densityName || ''), percentage: Number(feature.properties?.percentage || 0) },
                geometry: { type: 'Point', coordinates: regionLabelPoint(feature) },
              })),
            };
            map.addSource('pakistan-region-labels', { type: 'geojson', data: labels });
            map.addLayer({
              id: 'pakistan-region-label-text',
              type: 'symbol',
              source: 'pakistan-region-labels',
              layout: {
                'text-field': ['concat', ['get', 'name'], '\n', ['to-string', ['get', 'percentage']], '%'],
                'text-size': ['interpolate', ['linear'], ['zoom'], 4, 10, 7, 13, 8.5, 11],
                'text-anchor': 'center',
                'text-line-height': 1.05,
                'text-allow-overlap': false,
              },
              paint: {
                'text-color': '#173822',
                'text-halo-color': '#ffffff',
                'text-halo-width': 1.2,
                'text-opacity': ['interpolate', ['linear'], ['zoom'], 3, 1, 7.8, 1, 8.8, 0],
              },
            });
          }).catch(() => { if (!cancelled) setError('Pakistan regional boundaries could not be loaded.'); });
        map.addSource('boxes', { type: 'geojson', data: latest.current.points, cluster: false, maxzoom: 18 });
        const color = '#16a34a';
        map.addLayer({ id: 'box-glow', type: 'circle', source: 'boxes', paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, 0, 8.5, 7, 14, 12], 'circle-color': '#15803d', 'circle-opacity': ['interpolate', ['linear'], ['zoom'], 8, 0, 8.5, .18], 'circle-blur': .55 } });
        map.addLayer({ id: 'box-dots', type: 'circle', source: 'boxes', paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, 0, 8.5, 5.5, 17, 8], 'circle-color': color, 'circle-opacity': ['interpolate', ['linear'], ['zoom'], 8, 0, 8.5, 1], 'circle-stroke-width': 1.5, 'circle-stroke-color': '#064e3b' } });
        map.addLayer({ id: 'selected-box', type: 'circle', source: 'boxes', filter: ['==', ['get', 'boxId'], ''], paint: { 'circle-radius': 11, 'circle-color': '#ffffff', 'circle-opacity': .15, 'circle-stroke-width': 2, 'circle-stroke-color': '#ffffff' } });
        setReady(true);
      });
      map.on('click', event => {
        if (!map) return;
        if (latest.current.onPick) { latest.current.onPick(event.lngLat.lat, event.lngLat.lng); return; }
        if (!map.getLayer('box-dots')) return;
        const hits = map.queryRenderedFeatures([[event.point.x - 7, event.point.y - 7], [event.point.x + 7, event.point.y + 7]], { layers: ['box-dots'] });
        if (hits[0]?.properties?.boxId) latest.current.onSelect(String(hits[0].properties.boxId));
      });
      map.on('mousemove', event => {
        if (!map) return;
        map.getCanvas().style.cursor = latest.current.onPick ? 'crosshair' : map.getLayer('box-dots') && map.queryRenderedFeatures(event.point, { layers: ['box-dots'] }).length ? 'pointer' : '';
      });
      map.on('error', () => { if (!cancelled) setError('Map tiles could not be loaded. Check your connection or use the box list below.'); });
      map.on('idle', () => { if (!cancelled && map?.isStyleLoaded()) setError(''); });
      observer = new ResizeObserver(() => { map?.resize(); lockPakistanZoomOut(); }); observer.observe(container.current);
    }).catch(() => { if (!cancelled) setError('The map could not start. Enable WebGL or use the box list below.'); });
    return () => { cancelled = true; observer?.disconnect(); map?.remove(); instance.current = null; };
  }, [attempt, fullscreenContainerRef]);
  useEffect(() => {
    if (!ready) return;
    (instance.current?.getSource('boxes') as GeoJSONSource | undefined)?.setData(points);
  }, [points, ready]);
  useEffect(() => {
    if (!ready) return;
    const map = instance.current;
    if (!map) return;
    void fetch('/maps/pakistan-regions.geojson').then(response => response.ok ? response.json() : Promise.reject(new Error('Regions unavailable')))
      .then((regions: FeatureCollection<Geometry, RegionProperties>) => {
        const densityByRegion = new Map(densities.map(item => [normalizeRegion(item.name), item]));
        const maximumBoxes = Math.max(0, ...densities.map(item => item.count));
        const enriched: FeatureCollection<Geometry, RegionProperties> = {
          type: 'FeatureCollection',
          features: regions.features.map(feature => {
            const rawName = String(feature.properties?.name || '');
            const density = densityByRegion.get(normalizeRegion(rawName));
            return { ...feature, properties: { ...feature.properties, percentage: density?.percentage ?? 0, boxCount: density?.count ?? 0, densityLevel: maximumBoxes ? ((density?.count ?? 0) / maximumBoxes) * 100 : 0 } };
          }),
        };
        (map.getSource('pakistan-regions') as GeoJSONSource | undefined)?.setData(enriched);
        const labels: FeatureCollection<Point, { name: string; percentage: number }> = {
          type: 'FeatureCollection',
          features: enriched.features.map(feature => ({
            type: 'Feature',
            properties: { name: String(feature.properties?.densityName || feature.properties?.name || ''), percentage: Number(feature.properties?.percentage || 0) },
            geometry: { type: 'Point', coordinates: regionLabelPoint(feature) },
          })),
        };
        (map.getSource('pakistan-region-labels') as GeoJSONSource | undefined)?.setData(labels);
      }).catch(() => {});
  }, [densities, ready]);
  useEffect(() => {
    if (!ready) return;
    const map = instance.current;
    if (!map) return;
    let cancelled = false;
    const demoLayers = ['demo-box-density', 'demo-box-dots'];
    if (!showDemoBoxes) {
      demoLayers.forEach(id => { if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', 'none'); });
      return () => { cancelled = true; };
    }
    demoLayers.forEach(id => { if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', 'visible'); });
    if (map.getSource('demo-boxes')) return () => { cancelled = true; };
    void fetch('/maps/pakistan-demo-boxes.geojson')
      .then(response => response.ok ? response.json() : Promise.reject(new Error('Demo points unavailable')))
      .then(data => {
        if (cancelled || !map || map.getSource('demo-boxes')) return;
        setDemoError('');
        map.addSource('demo-boxes', { type: 'geojson', data, cluster: false, maxzoom: 14 });
        const beforeLiveBoxes = map.getLayer('box-glow') ? 'box-glow' : undefined;
        map.addLayer({ id: 'demo-box-density', type: 'heatmap', source: 'demo-boxes', maxzoom: 13, paint: {
          'heatmap-weight': 1,
          'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 3, .55, 7, .85, 11, 1.2],
          'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 3, 4, 6, 8, 9, 14, 12, 20],
          'heatmap-opacity': ['interpolate', ['linear'], ['zoom'], 3, .32, 9, .42, 13, .2],
          'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'],
            0, 'rgba(210, 241, 199, 0)',
            .04, 'rgba(204, 237, 190, .42)',
            .16, 'rgba(156, 213, 137, .62)',
            .36, 'rgba(94, 174, 83, .78)',
            .68, 'rgba(43, 125, 57, .86)',
            1, 'rgba(17, 82, 43, .92)',
          ],
        } }, beforeLiveBoxes);
        map.addLayer({ id: 'demo-box-dots', type: 'circle', source: 'demo-boxes', paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 1.8, 7, 2, 11, 2.6, 15, 4.2, 16, 5],
          'circle-color': '#064e3b',
          'circle-opacity': 1,
          'circle-stroke-color': '#d1fae5',
          'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 3, .25, 10, .65, 16, 1],
        } }, beforeLiveBoxes);
        setDemoLoaded(true);
      })
      .catch(() => { if (!cancelled) setDemoError('Demo overlay could not load. Retry the map or switch it off.'); });
    return () => { cancelled = true; };
  }, [ready, showDemoBoxes]);
  useEffect(() => {
    if (!ready) return;
    instance.current?.fitBounds(bounds, { padding: 45, maxZoom: 14, duration: 650 });
  }, [bounds, fitKey, ready]);
  useEffect(() => {
    if (ready) instance.current?.setFilter('selected-box', ['==', ['get', 'boxId'], selectedId]);
  }, [selectedId, ready]);
  return <div className="network-map-canvas relative h-[440px] bg-[#051c18] sm:h-[560px] lg:h-[640px]">
    <div ref={container} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} role="region" aria-label={`${label} donation box map. Use arrow keys to pan, plus and minus to zoom.`} className="absolute inset-0"/>
    {!ready && !error && <div role="status" className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-[#a1c6b6]">Loading map…</div>}
    {error && <div role="alert" className="absolute bottom-10 left-4 right-4 rounded-xl border border-amber-400/30 bg-[#09241e]/95 p-4 text-xs text-amber-100">{error}<button type="button" onClick={() => { setReady(false); setError(''); setDemoLoaded(false); setDemoError(''); setAttempt(value => value + 1); }} className="ml-3 font-bold underline">Retry map</button></div>}
    {showDemoBoxes && demoError && <div role="status" className="absolute bottom-12 left-4 rounded-xl bg-[#09241e]/95 px-4 py-3 text-xs text-amber-100">{demoError}</div>}
    {showDemoBoxes && !demoError && <div className="pointer-events-none absolute bottom-12 left-4 rounded-xl border border-[#8bd17c]/40 bg-[#09241e]/95 px-4 py-3 text-white"><span className="text-[10px] uppercase tracking-[.15em] text-[#b9e5ad]">{demoLoaded ? 'Synthetic demo overlay' : 'Loading demo markers'}</span><p className="text-lg font-black text-[#8bd17c]">49,000 boxes</p><p className="text-[10px] text-[#b0cebd]">Not saved to database</p></div>}
    <div className="pointer-events-none absolute bottom-12 right-4 rounded-xl border border-[#4f9b78]/35 bg-[#06241e]/95 px-4 py-3 text-right text-white"><span className="text-[10px] uppercase tracking-[.15em] text-[#b0cebd]">Located donation boxes</span>    <p className="text-3xl font-black tracking-tight text-[#66ff87]">{formatCompactNumber(points.features.length)}</p><p className="text-[11px] text-[#b0cebd]">{label}</p></div>
  </div>;
}
import { formatCompactNumber } from '@/lib/number-format';
