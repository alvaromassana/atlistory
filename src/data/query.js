// Questions asked to the data: what happened near a point, around a year, elsewhere.
import { BUCKETS, bucketsOverlapping, bucketOf, cellOf, CELL, addYears, distanceKm } from '../shared.js';
import { cellItems, topItems, density, polities, borders, geo, drawnIds } from './atlas.js';
import { pointInGeometry, distanceToGeometry, wrapLon } from '../util/geometry.js';
import { isGrouping, plainName } from '../util/polity.js';
import { drawnDisagrees, REFERENCE_FROM } from './agree.js';

export const LIFE_KINDS = new Set(['born', 'died', 'founded', 'culture', 'monument', 'organisation', 'party', 'work', 'invention']);

/** Cells that a circle of `km` around the point touches. */
export function cellsAround([lon, lat], km) {
  const dLat = km / 111;
  const south = Math.max(-90, lat - dLat);
  const north = Math.min(90, lat + dLat);
  const widest = Math.max(Math.abs(south), Math.abs(north));
  const dLon = widest >= 89 ? 180 : Math.min(180, km / (111 * Math.cos((widest * Math.PI) / 180)));
  const cells = new Set();
  const lons = [];
  for (let x = lon - dLon; x < lon + dLon; x += CELL / 2) lons.push(x);
  lons.push(lon + dLon, lon);
  const lats = [];
  for (let y = south; y < north; y += CELL / 2) lats.push(y);
  lats.push(north, lat);
  for (const x of lons) for (const y of lats) cells.add(cellOf(wrapLon(x), y));
  return [...cells];
}

/** One record can sit in several buckets and cells: keep it once (born and died stay apart). */
export function unique(items) {
  const seen = new Map();
  for (const item of items) seen.set(`${item.i}|${item.k}|${item.y}`, item);
  return [...seen.values()];
}

export async function itemsInBuckets(buckets, cells) {
  const lists = await Promise.all(buckets.flatMap((b) => cells.map((cell) => cellItems(b.id, cell))));
  return unique(lists.flat());
}

export async function itemsNear(point, fromYear, toYear, km) {
  const items = await itemsInBuckets(bucketsOverlapping(fromYear, toYear), cellsAround(point, km));
  const found = [];
  for (const item of items) {
    if (item.y < fromYear || item.y > toYear) continue;
    const d = distanceKm(point, item.p);
    if (d <= km) found.push({ ...item, d });
  }
  return found;
}

export const WIDENING = [{ years: 5, km: 200 }, { years: 25, km: 600 }, { years: 100, km: 1500 }];

/** Looks close first and widens until there are at least three records. */
export async function widening(point, year, accept, minimum = 3) {
  let step;
  let list = [];
  for (let level = 0; level < WIDENING.length; level++) {
    step = WIDENING[level];
    list = (await itemsNear(point, addYears(year, -step.years), addYears(year, step.years), step.km)).filter(accept);
    if (list.length >= minimum || level === WIDENING.length - 1) return { list: list.sort(byRank), step, level };
  }
  return { list, step, level: 0 };
}

export const byRank = (a, b) => (b.r || 0) - (a.r || 0);
export const byYear = (a, b) => a.y - b.y || byRank(a, b);

/** How many years around the selected one count as "near": wider for older times. */
export function yearWindow(year) {
  if (year >= 1900) return 2;
  if (year >= 1700) return 4;
  if (year >= 1500) return 6;
  if (year >= 1000) return 12;
  if (year >= 1) return 25;
  if (year >= -1000) return 50;
  return 150;
}

const touches = (item, from, to) => item.y <= to && (item.e ?? item.y) >= from;

/** Records to draw as dots. `view` = {center, km} adds the cells in sight when zoomed in. */
export async function dotsFor(year, view) {
  const w = yearWindow(year);
  const from = addYears(year, -w);
  const to = addYears(year, w);
  const buckets = bucketsOverlapping(from, to);
  const top = (await Promise.all(buckets.map((b) => topItems(b.id)))).flat();
  const local = view ? await itemsInBuckets([bucketOf(year)], cellsAround(view.center, view.km)) : [];
  return unique([...top, ...local]).filter((item) => touches(item, from, to));
}

/** Records far from the point around the same years, spread over the world. */
export async function elsewhere(point, year, count = 6) {
  const w = Math.max(2, Math.round(yearWindow(year) / 2));
  const from = addYears(year, -w);
  const to = addYears(year, w);
  const lists = await Promise.all(bucketsOverlapping(from, to).map((b) => topItems(b.id)));
  const candidates = unique(lists.flat())
    .filter((i) => i.y >= from && i.y <= to && !LIFE_KINDS.has(i.k) && distanceKm(point, i.p) > 2500)
    .sort(byRank);
  const chosen = [];
  for (const item of candidates) {
    if (chosen.every((c) => distanceKm(c.p, item.p) > 1800)) chosen.push(item);
    if (chosen.length === count) break;
  }
  return { list: chosen, years: w };
}

export const PLACE_RADII = [50, 100, 200, 500];

/** Everything recorded around a point across all of history. Calls onProgress as buckets arrive. */
export async function placeHistory(point, { minimum = 12, radius, onProgress, cancelled } = {}) {
  const d = await density();
  if (!d) return { list: [], km: PLACE_RADII.at(-1) };
  let list = [];
  let km = PLACE_RADII[0];
  for (km of PLACE_RADII.includes(radius) ? [radius] : PLACE_RADII) {
    const cells = cellsAround(point, km);
    const buckets = BUCKETS.filter((b) => cells.some((c) => d.cells?.[b.id]?.[c]));
    const all = [];
    let done = 0;
    for (let i = 0; i < buckets.length; i += 4) {
      if (cancelled?.()) return { list: [], km };
      const batch = buckets.slice(i, i + 4);
      all.push(...(await itemsInBuckets(batch, cells)));
      done += batch.length;
      onProgress?.(done / buckets.length, km);
    }
    list = unique(all).map((item) => ({ ...item, d: distanceKm(point, item.p) })).filter((item) => item.d <= km);
    if (list.length >= minimum) break;
  }
  return { list: list.sort(byYear), km };
}

/** Coastlines in the sources are simplified: a point this close to an outline counts as inside it. */
export const COAST_KM = 15;

export function nearestFeature(features, point, maxKm = COAST_KM) {
  let found = null;
  for (const feature of features) {
    const km = distanceToGeometry(point, feature.geometry, found ? found.km : maxKm);
    if (km !== Infinity && (!found || km < found.km)) found = { feature, km };
  }
  return found;
}

/** Today's country at a point (for reference and for the lists of historical periods). */
export async function countryAt(point) {
  const features = (await geo.countries())?.features || [];
  const feature = features.find((f) => pointInGeometry(point, f.geometry)) || nearestFeature(features, point)?.feature;
  return feature?.properties || null;
}

/** Outlines are simplified: a point this close to disputed land is treated as part of it. */
const DISPUTED_KM = 5;

/** The disputed land a point lies in ({ en, es, q }), or null: no country is then named for it. */
export async function disputedAt(point) {
  const features = (await geo.disputed())?.features || [];
  const found = features.find((f) => pointInGeometry(point, f.geometry)) || nearestFeature(features, point, DISPUTED_KM)?.feature;
  return found?.properties || null;
}

const bySize = (a, b) => (a.a || 0) - (b.a || 0);

/**
 * Border records at a point in a year:
 * rulers    states covering the point (or the nearest one within COAST_KM, then nearKm says how far)
 * groupings composites and relations that include it
 */
export async function politiesAt(point, year, { nearest = true, disputed = false } = {}) {
  // Disputed land: from 1945 on the border source names a ruler where the parties name another.
  if (disputed && year >= 1945) return { rulers: [], groupings: [], nearKm: null, silenced: true };
  // Where the border source cannot be trusted no state is named, nor offered as the nearest.
  const [x, y] = point;
  const bad = ((await geo.unreliable())?.areas || []).some(({ box: [w, s, e, n], from, to }) => year >= from && year <= to && x >= w && x <= e && y >= s && y <= n);
  if (bad) return { rulers: [], groupings: [], nearKm: null, unreliable: true };
  const features = (await borders(bucketOf(year).id)).filter((f) => f.properties.f <= year && f.properties.t >= year);
  const states = features.filter((f) => !isGrouping(f.properties));
  let rulers = states.filter((f) => pointInGeometry(point, f.geometry));
  let nearKm = null;
  if (!rulers.length && nearest) {
    const near = nearestFeature(states, point);
    if (near) {
      rulers = [near.feature];
      nearKm = near.km;
    }
  }
  // Near a line the drawn state can be the neighbour of the country that is there: then none is named.
  if (year >= REFERENCE_FROM && !nearKm && rulers.length) {
    const country = ((await geo.countries())?.features || []).find((f) => pointInGeometry(point, f.geometry));
    if (drawnDisagrees(rulers.map((f) => f.properties), country?.properties, (await geo.unreliable())?.sameState)) return { rulers: [], groupings: [], nearKm: null, unreliable: true };
  }
  const names = new Set(rulers.map((f) => f.properties.n));
  const groupings = new Map();
  for (const f of features) {
    const p = f.properties;
    if (!isGrouping(p) || names.has(plainName(p.n)) || groupings.has(p.n)) continue;
    if (pointInGeometry(point, f.geometry) || (nearKm !== null && distanceToGeometry(point, f.geometry, COAST_KM) !== Infinity)) groupings.set(p.n, p);
  }
  return {
    rulers: rulers.map((f) => f.properties).sort(bySize),
    groupings: [...groupings.values()].sort(bySize),
    nearKm,
  };
}

/** The years covered by the border records of a Wikidata id (states preferred over groupings). */
export async function polityByQ(q) {
  const all = (await polities()).filter((p) => p.q === q);
  if (!all.length) {
    const d = (await drawnIds())[q];
    return d ? { q, ...d, grouping: isGrouping(d) } : null;
  }
  const states = all.filter((p) => !isGrouping(p));
  const records = states.length ? states : all;
  const largest = records.reduce((a, b) => ((b.a || 0) > (a.a || 0) ? b : a));
  return {
    ...largest,
    from: Math.min(...records.map((p) => p.from)),
    to: Math.max(...records.map((p) => p.to)),
    grouping: !states.length,
  };
}

/**
 * Where to look for a state: the label point of its largest area in that year (states before
 * groupings). A single point stored for all of its history may be far from what is on screen.
 */
export async function statePoint(q, year) {
  const records = (await borders(bucketOf(year).id)).map((f) => f.properties)
    .filter((p) => p.q === q && p.f <= year && p.t >= year && p.lp)
    .sort((a, b) => isGrouping(a) - isGrouping(b) || (b.a || 0) - (a.a || 0));
  return records[0]?.lp || (await polityByQ(q))?.lp || null;
}
