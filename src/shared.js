// Shared by the web app and the Node pipeline. Plain ES module, no dependencies.
// Years are "historical" integers: there is NO year 0. -44 means 44 BCE, 1 means 1 CE.

export const MIN_YEAR = -3400;
export const MAX_YEAR = 2026;

export const toAstro = (y) => (y < 0 ? y + 1 : y);          // 1 BCE (-1) -> 0
export const fromAstro = (a) => (a <= 0 ? a - 1 : a);       // 0 -> -1 (1 BCE)
export const addYears = (y, d) => clampYear(fromAstro(toAstro(y) + d));
export const yearDiff = (a, b) => toAstro(a) - toAstro(b);
export const clampYear = (y) => {
  const c = Math.max(MIN_YEAR, Math.min(MAX_YEAR, Math.round(y)));
  return c === 0 ? 1 : c;
};

export function formatYear(y, lang = 'en') {
  if (y < 0) return `${-y} ${lang === 'es' ? 'a. C.' : 'BCE'}`;
  if (y < 1000) return `${y} ${lang === 'es' ? 'd. C.' : 'CE'}`;
  return String(y);
}

// Time buckets: data files are split by these. A bucket covers [from, to] inclusive.
const STARTS = [-3400, -2000, -1000, -500, -200, 1, 200, 400, 600, 800, 1000, 1100, 1200, 1300, 1400, 1450,
  1500, 1550, 1600, 1650, 1700, 1750, 1775, 1800, 1815, 1830, 1850, 1870, 1890, 1900, 1914, 1930, 1939,
  1946, 1960, 1975, 1990, 2000, 2010];
export const BUCKETS = STARTS.map((from, i) => {
  const next = STARTS[i + 1];
  const to = next === undefined ? MAX_YEAR : fromAstro(toAstro(next) - 1);
  return { id: String(from), from, to };
});
export function bucketOf(y) {
  for (let i = BUCKETS.length - 1; i >= 0; i--) if (y >= BUCKETS[i].from) return BUCKETS[i];
  return BUCKETS[0];
}
export const bucketsOverlapping = (from, to) => BUCKETS.filter((b) => b.from <= to && b.to >= from);

// Spatial cells of 15 degrees: id "x_y" with x 0..23, y 0..11.
export const CELL = 15;
export function cellOf(lon, lat) {
  const x = Math.max(0, Math.min(360 / CELL - 1, Math.floor((lon + 180) / CELL)));
  const y = Math.max(0, Math.min(180 / CELL - 1, Math.floor((lat + 90) / CELL)));
  return `${x}_${y}`;
}

// Entry shard for a Wikidata id such as "Q123".
export const SHARDS = 4096;
export const shardOf = (q) => Number(String(q).slice(1)) % SHARDS;

// Search keys: lowercase, no diacritics. Prefix = first two letters/digits of a word.
export const normalize = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const words = (s) => normalize(s).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 2);
export const prefixKey = (word) => Array.from(word).slice(0, 2).map((c) => c.codePointAt(0).toString(36)).join('-');

export function distanceKm(a, b) { // [lon,lat]
  const R = 6371, r = Math.PI / 180;
  const dLat = (b[1] - a[1]) * r, dLon = (b[0] - a[0]) * r;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}
