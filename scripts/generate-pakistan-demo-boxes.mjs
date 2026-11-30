import { readFile, writeFile } from 'node:fs/promises';

const count = 49_000;
const boundary = JSON.parse(await readFile('public/maps/pakistan-boundary.geojson', 'utf8'));
const geometry = boundary.features.find(feature => feature.properties?.name === 'Pakistan')?.geometry;
if (!geometry || geometry.type !== 'Polygon') throw new Error('Pakistan polygon boundary is unavailable.');

const rings = geometry.coordinates;
const outerRing = rings[0];
const longitudes = outerRing.map(([longitude]) => longitude);
const latitudes = outerRing.map(([, latitude]) => latitude);
const bounds = {
  west: Math.min(...longitudes), east: Math.max(...longitudes),
  south: Math.min(...latitudes), north: Math.max(...latitudes),
};
const sinSouth = Math.sin((bounds.south * Math.PI) / 180);
const sinNorth = Math.sin((bounds.north * Math.PI) / 180);

let seed = 49_000_271;
function random() {
  seed = (Math.imul(seed, 1_664_525) + 1_013_904_223) >>> 0;
  return seed / 4_294_967_296;
}

const populationCenters = [
  [67.01, 24.86, 20, .28, .2], [74.34, 31.55, 16, .18, .14], [73.08, 31.42, 8, .16, .14],
  [73.05, 33.6, 7, .14, .12], [71.58, 34.02, 6, .16, .14], [66.99, 30.18, 5, .2, .16],
  [71.52, 30.2, 5, .18, .15], [68.37, 25.4, 4, .17, .14], [74.19, 32.16, 4, .13, .11],
  [74.54, 32.49, 3, .12, .1], [72.67, 32.08, 3, .15, .12], [71.68, 29.4, 3, .17, .14],
  [68.86, 27.71, 3, .16, .13], [68.21, 27.56, 2, .14, .12], [70.3, 28.42, 2, .16, .13],
  [73.22, 34.2, 2, .13, .11], [72.36, 34.2, 2, .13, .1], [70.64, 28.43, 2, .13, .12],
  [73.47, 34.37, 2, .12, .1], [72.36, 34.78, 2, .12, .1], [62.33, 25.13, 1, .14, .11],
  [74.31, 35.92, 1, .13, .1], [75.63, 35.3, 1, .13, .1], [63.04, 26, 1, .14, .11],
  [72.98, 31.72, 2, .12, .1], [72.32, 31.27, 2, .14, .11],
];
const centerWeight = populationCenters.reduce((total, [, , weight]) => total + weight, 0);

function randomAroundPopulationCenter() {
  let choice = random() * centerWeight;
  const center = populationCenters.find(([, , weight]) => (choice -= weight) < 0) ?? populationCenters[0];
  const [longitude, latitude, , spreadLongitude, spreadLatitude] = center;
  const normal = () => Math.sqrt(-2 * Math.log(Math.max(random(), 1e-12))) * Math.cos(2 * Math.PI * random());
  return [longitude + normal() * spreadLongitude, latitude + normal() * spreadLatitude];
}

function insideRing(longitude, latitude, ring) {
  let inside = false;
  for (let current = 0, previous = ring.length - 1; current < ring.length; previous = current++) {
    const [x1, y1] = ring[current];
    const [x2, y2] = ring[previous];
    if ((y1 > latitude) !== (y2 > latitude)
      && longitude < ((x2 - x1) * (latitude - y1)) / (y2 - y1) + x1) inside = !inside;
  }
  return inside;
}

function insidePolygon(longitude, latitude, polygon) {
  return insideRing(longitude, latitude, polygon[0])
    && !polygon.slice(1).some(hole => insideRing(longitude, latitude, hole));
}

function insideRegion(longitude, latitude, geometry) {
  if (geometry.type === 'Polygon') return insidePolygon(longitude, latitude, geometry.coordinates);
  if (geometry.type === 'MultiPolygon') return geometry.coordinates.some(polygon => insidePolygon(longitude, latitude, polygon));
  return false;
}

const features = [];
while (features.length < count) {
  let longitude, latitude;
  if (random() < .75) {
    [longitude, latitude] = randomAroundPopulationCenter();
  } else {
    longitude = bounds.west + random() * (bounds.east - bounds.west);
    latitude = (Math.asin(sinSouth + random() * (sinNorth - sinSouth)) * 180) / Math.PI;
  }
  if (!insideRing(longitude, latitude, outerRing)) continue;
  if (rings.slice(1).some(hole => insideRing(longitude, latitude, hole))) continue;
  const roundedLongitude = Number(longitude.toFixed(6));
  const roundedLatitude = Number(latitude.toFixed(6));
  if (!insideRing(roundedLongitude, roundedLatitude, outerRing)) continue;
  features.push({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [roundedLongitude, roundedLatitude] },
    properties: {},
  });
}

const collection = { type: 'FeatureCollection', features };
const regionalMap = JSON.parse(await readFile('public/maps/pakistan-regions.geojson', 'utf8'));
const regionEntries = regionalMap.features.map(feature => {
  const coordinates = [];
  const collect = value => {
    if (!Array.isArray(value)) return;
    if (typeof value[0] === 'number' && typeof value[1] === 'number') coordinates.push(value);
    else value.forEach(collect);
  };
  collect(feature.geometry.coordinates);
  return {
    feature,
    bounds: {
      west: Math.min(...coordinates.map(([longitude]) => longitude)),
      east: Math.max(...coordinates.map(([longitude]) => longitude)),
      south: Math.min(...coordinates.map(([, latitude]) => latitude)),
      north: Math.max(...coordinates.map(([, latitude]) => latitude)),
    },
  };
});
const regionCounts = new Map(regionEntries.map(({ feature }) => [String(feature.properties?.name || ''), 0]));
for (const feature of features) {
  const [longitude, latitude] = feature.geometry.coordinates;
  const exactRegion = regionEntries.find(({ feature: item }) => insideRegion(longitude, latitude, item.geometry));
  const region = exactRegion?.feature ?? regionEntries.reduce((nearest, candidate) => {
    const { west, east, south, north } = candidate.bounds;
    const dx = Math.max(west - longitude, 0, longitude - east) * Math.cos((latitude * Math.PI) / 180);
    const dy = Math.max(south - latitude, 0, latitude - north);
    const distance = dx * dx + dy * dy;
    return distance < nearest.distance ? { feature: candidate.feature, distance } : nearest;
  }, { feature: regionEntries[0].feature, distance: Infinity }).feature;
  const name = String(region.properties?.name || '');
  regionCounts.set(name, (regionCounts.get(name) ?? 0) + 1);
}
const regionalDensity = [...regionCounts].map(([name, regionCount]) => ({
  name,
  count: regionCount,
  percentage: Math.floor((regionCount / count) * 100),
  remainder: ((regionCount / count) * 100) % 1,
}));
let remainingPercentage = 100 - regionalDensity.reduce((total, item) => total + item.percentage, 0);
for (const item of [...regionalDensity].sort((left, right) => right.remainder - left.remainder).slice(0, remainingPercentage)) item.percentage += 1;
const finalRegionalDensity = regionalDensity.map(item => ({ name: item.name, count: item.count, percentage: item.percentage }));
await writeFile('public/maps/pakistan-demo-regional-density.json', `${JSON.stringify(finalRegionalDensity)}\n`);
await writeFile('public/maps/pakistan-demo-boxes.geojson', `${JSON.stringify(collection)}\n`);
console.log(`Generated ${features.length.toLocaleString()} synthetic map-only donation box points and regional shares. No database was used.`);
