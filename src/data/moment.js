// What the data holds about a country or state in one year. Facts from the sources only.
import { addYears, bucketOf, bucketsOverlapping, cellOf, CELL } from '../shared.js';
import { borders, drawnIds, geo, polities, warsOfSide } from './atlas.js';
import { itemsInBuckets, polityByQ, disputedAt, yearWindow, byRank, LIFE_KINDS, COAST_KM } from './query.js';
import { pointInGeometry, distanceToGeometry, angularDistance, wrapLon } from '../util/geometry.js';
import { isGrouping } from '../util/polity.js';

/** Overseas parts farther than this from the main one are left out when looking up a country's territory. */
const OVERSEAS_DEG = 27;
const SAMPLES = 600;
/** A state counts if it covers this much of the territory, or less but with a piece lying mostly inside it. */
const MIN_SHARE = 0.04;
const SMALL_SHARE = 0.004;
const MOSTLY = 0.6;
/** Pieces smaller than this (square degrees of their box) are specks of the source, not a presence. */
const SPECK = 0.5;
/** Wars longer than this are listed after the others. */
const LONG_WAR = 40;

const polygons = (geometry) => (geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates);

function box(ring) {
  let west = 180, east = -180, south = 90, north = -90;
  for (const [x, y] of ring) {
    if (x < west) west = x;
    if (x > east) east = x;
    if (y < south) south = y;
    if (y > north) north = y;
  }
  return { west, east, south, north };
}
const inBox = ([x, y], b) => x >= b.west && x <= b.east && y >= b.south && y <= b.north;
const boxArea = (b) => (b.east - b.west) * (b.north - b.south);
const middle = (b) => [(b.west + b.east) / 2, (b.south + b.north) / 2];

/** A territory as a list of polygons with their boxes. */
const territory = (list) => list.map((rings) => ({ rings, box: box(rings[0]) }));
const inside = (point, parts) => parts.some((p) => inBox(point, p.box) && pointInGeometry(point, { type: 'Polygon', coordinates: p.rings }));
const near = (point, parts) => inside(point, parts)
  || parts.some((p) => inBox(point, { west: p.box.west - 0.3, east: p.box.east + 0.3, south: p.box.south - 0.2, north: p.box.north + 0.2 })
    && distanceToGeometry(point, { type: 'Polygon', coordinates: p.rings }, COAST_KM) !== Infinity);

/** The main part of a modern country and what lies reasonably close to it. */
function mainland(geometry) {
  const parts = territory(polygons(geometry));
  const main = parts.reduce((a, b) => (boxArea(b.box) > boxArea(a.box) ? b : a));
  return parts.filter((p) => angularDistance(middle(p.box), middle(main.box)) <= OVERSEAS_DEG);
}

let countryList = null;
async function countryByQ(q) {
  countryList ||= (await geo.countries())?.features || [];
  return countryList.find((f) => f.properties.q === q) || null;
}

/** What kind of card this id gets: a country of today, a state of the border records, or neither. */
export async function placeKind(q) {
  const [country, listed, drawn] = await Promise.all([countryByQ(q), polities(), drawnIds()]);
  if (country) return 'country';
  return drawn[q] || listed.some((p) => p.q === q) ? 'state' : null;
}

/** Points spread evenly over a territory. */
function samples(parts, wanted = SAMPLES) {
  const area = parts.reduce((sum, p) => sum + boxArea(p.box), 0);
  const step = Math.max(0.05, Math.sqrt(area / wanted / 1.6));
  const points = [];
  for (const part of parts) {
    const geometry = { type: 'Polygon', coordinates: part.rings };
    for (let y = part.box.south + step / 2; y < part.box.north; y += step) {
      for (let x = part.box.west + step / 2; x < part.box.east; x += step) if (pointInGeometry([x, y], geometry)) points.push([x, y]);
    }
  }
  return points.length ? points : [parts[0].rings[0][0]];
}

/** The states the border records place on a territory, largest share first. */
function statesOn(parts, features) {
  const candidates = features.filter((f) => !isGrouping(f.properties)).map((f) => ({ f, parts: territory(polygons(f.geometry)) }));
  const points = samples(parts);
  const found = new Map();
  for (const point of points) {
    for (const { f, parts: own } of candidates) {
      if (!inside(point, own)) continue;
      const key = f.properties.q || f.properties.n;
      const entry = found.get(key) || { properties: f.properties, count: 0, own: new Set() };
      entry.count++;
      for (const part of own) entry.own.add(part);
      found.set(key, entry);
    }
  }
  // A piece of the state that is mostly on this territory: a colony, a city state.
  const livesHere = (own) => [...own].some((piece) => {
    if (boxArea(piece.box) < SPECK) return false;
    if (!parts.some((p) => p.box.west <= piece.box.east && p.box.east >= piece.box.west && p.box.south <= piece.box.north && p.box.north >= piece.box.south)) return false;
    const inPiece = samples([piece], 60);
    return inPiece.filter((point) => inside(point, parts)).length / inPiece.length >= MOSTLY;
  });
  return [...found.values()]
    .map(({ properties, count, own }) => ({ properties, share: count / points.length, own }))
    .filter((s) => s.share >= MIN_SHARE || (s.share >= SMALL_SHARE && livesHere(s.own)))
    .map(({ properties, share }) => ({ ...properties, share, seated: !!properties.lp && inside(properties.lp, parts) }))
    .sort((a, b) => b.share - a.share);
}

/** Inside some other country of today: the coastline tolerance never reaches over a land border. */
const abroad = (point, q) => (countryList || []).some((f) => f.properties.q !== q && pointInGeometry(point, f.geometry));

/** Records located on the territory around the year: events, things made or founded there, births and deaths. */
async function recordsOn(parts, year, q) {
  const window = yearWindow(year);
  const from = addYears(year, -window);
  const to = addYears(year, window);
  const cells = new Set();
  for (const { box: b } of parts) {
    for (let x = b.west; x < b.east + CELL / 2; x += CELL / 2) {
      for (let y = b.south; y < b.north + CELL / 2; y += CELL / 2) cells.add(cellOf(wrapLon(Math.min(x, b.east)), Math.min(y, b.north)));
    }
  }
  const items = await itemsInBuckets(bucketsOverlapping(from, to), [...cells]);
  const groups = { events: new Map(), made: new Map(), lives: new Map() };
  for (const item of items) {
    if (item.y < from || item.y > to || !near(item.p, parts)) continue;
    if (q && !inside(item.p, parts) && abroad(item.p, q)) continue;
    // Disputed land is not listed under a country of today, only under a card about that very land.
    const disputed = q && await disputedAt(item.p);
    if (disputed && disputed.q !== q) continue;
    const group = item.k === 'born' || item.k === 'died' ? 'lives' : LIFE_KINDS.has(item.k) ? 'made' : 'events';
    groups[group].set(`${item.i}|${item.k}`, item);
  }
  const sorted = Object.fromEntries(Object.entries(groups).map(([key, map]) => [key, [...map.values()].sort(byRank)]));
  return { list: sorted.events, made: sorted.made, lives: sorted.lives, from, to };
}

/**
 * The territory is the state's own borders when the year has them, else (for a country of today)
 * the borders of today. Wars are those listing the record, or a state seated on that territory.
 */
export async function momentOf(q, year) {
  const [features, country, record] = await Promise.all([borders(bucketOf(year).id), countryByQ(q), polityByQ(q)]);
  const current = features.filter((f) => f.properties.f <= year && f.properties.t >= year);
  const own = current.filter((f) => f.properties.q === q);
  const out = { year, own: own.length > 0, country: !!country, span: record ? { from: record.from, to: record.to } : null, states: [], events: null, wars: [] };
  if (!own.length && !country) return out;
  const parts = own.length ? territory(own.flatMap((f) => polygons(f.geometry))) : mainland(country.geometry);
  // For a land whose status is disputed the card names no state as the one "there".
  out.disputed = !!country && ((await geo.disputed())?.features || []).some((f) => f.properties.q === q);
  if (!own.length && !out.disputed) {
    const spans = await polities();
    out.states = statesOn(parts, current).map((s) => {
      const all = spans.filter((p) => p.q && p.q === s.q);
      return { ...s, from: all.length ? Math.min(...all.map((p) => p.from)) : s.f, to: all.length ? Math.max(...all.map((p) => p.to)) : s.t };
    });
  }
  const names = new Map([[q, null], ...out.states.filter((s) => s.seated && s.q).map((s) => [s.q, s])]);
  // Long wars are listed under today's name even for years before that state existed: leave those out.
  if (country && record && year < record.from) names.delete(q);
  const lists = await Promise.all([...names.keys()].map(async (id) => (await warsOfSide(id))
    .filter((w) => w.y <= year && (w.e ?? w.y) >= year)
    .map((w) => ({ ...w, as: names.get(id) }))));
  const wars = new Map();
  for (const war of lists.flat()) if (!wars.has(war.i)) wars.set(war.i, war);
  const long = (w) => ((w.e ?? w.y) - w.y > LONG_WAR ? 1 : 0);
  out.wars = [...wars.values()].sort((a, b) => long(a) - long(b) || byRank(a, b));
  // A country of today never lists what lies in disputed land, whatever borders the year has.
  out.events = await recordsOn(parts, year, country ? q : null);
  return out;
}
