// One function per data file of the contract. Index files are consulted first so that
// files that do not exist are not requested.
import { requiredList, getJson, getText, forget } from './fetch.js';
import { shardOf, prefixKey } from '../shared.js';
import { isQ } from '../util/dom.js';

export const geo = {
  landUrl: '/data/geo/land.json',
  riversUrl: '/data/geo/rivers.json',
  lakesUrl: '/data/geo/lakes.json',
  countries: () => getJson('data/geo/countries.json'),
  disputed: () => getJson('data/geo/disputed.json'),
  unreliable: () => getJson('data/geo/unreliable.json'),
};

// Border files are big: only the periods used last stay in memory.
const recentBorders = [];
export async function borders(bucketId) {
  const url = `data/borders/${bucketId}.json`;
  const at = recentBorders.indexOf(url);
  if (at >= 0) recentBorders.splice(at, 1);
  recentBorders.push(url);
  while (recentBorders.length > 8) forget(recentBorders.shift());
  return (await getJson(url))?.features || [];
}
export const polities = async () => (await getJson('data/polities.json')) || [];
export const meta = () => getJson('data/meta.json');
/** Every Wikidata id drawn on some border map: years drawn, label point and name. */
export const drawnIds = async () => (await getJson('data/drawn.json')) || {};
export const density = () => getJson('data/density.json');

async function bucketHasData(bucketId) {
  const d = await density();
  return !!d && (d.total?.[bucketId] || 0) > 0;
}

export async function cellItems(bucketId, cell) {
  if (!(await bucketHasData(bucketId))) return [];
  const index = await getJson(`data/items/${bucketId}/index.json`);
  if (!index?.cells?.includes(cell)) return [];
  return (await getJson(`data/items/${bucketId}/${cell}.json`)) || [];
}

export async function topItems(bucketId) {
  if (!(await bucketHasData(bucketId))) return [];
  return (await getJson(`data/items/${bucketId}/top.json`)) || [];
}

export async function relations(bucketId) {
  if (!(await bucketHasData(bucketId))) return [];
  return (await getJson(`data/relations/${bucketId}.json`)) || [];
}

export async function entry(q) {
  // Without density.json there is no Wikimedia data yet, so there are no entry files to ask for.
  if (!isQ(q) || !(await density())) return null;
  const shard = await getJson(`data/entries/${shardOf(q)}.json`);
  return shard?.[q] || null;
}

export async function periods() {
  if (!(await density())) return {};
  return (await getJson('data/periods.json')) || {};
}

/** Search shards: kind is "search" (events, states, people) or "places" (towns and cities). */
export async function shard(kind, word) {
  const index = await requiredList(`data/${kind}/index.json`);
  const key = prefixKey(word);
  if (!index?.includes(key)) return [];
  return requiredList(`data/${kind}/${key}.json`);
}

/** Wars that list a state or group among their sides. */
export async function warsOfSide(q) {
  if (!isQ(q) || !(await density())) return [];
  return (await getJson(`data/sides/${shardOf(q)}.json`))?.[q] || [];
}

/** Wikipedia pages about one year in a country of today: { en: title, es: title } or null. */
export async function yearPage(country, year) {
  if (!isQ(country) || !(await density())) return null;
  return (await getJson(`data/years/${country}.json`))?.[year] || null;
}

/** Records that name this one among their participants, authors, founders or sides. */
export async function appearsIn(q) {
  if (!isQ(q) || !(await density())) return [];
  return (await getJson(`data/appears/${shardOf(q)}.json`))?.[q] || [];
}

/** Summaries written for the atlas. Most records have none, and the folder may not exist. */
export async function curated(q) {
  const ids = await getJson('data/curated/index.json');
  if (!Array.isArray(ids) || !ids.includes(q) || !isQ(q)) return null;
  return getJson(`data/curated/${q}.json`);
}

export const storyIndex = () => getJson('data/stories/index.json');
export const story = (id) => getJson(`data/stories/${encodeURIComponent(id)}.json`);

/** Trusted HTML fragment written by the project, in the wanted language or English. */
export async function contentPage(page, lang) {
  const own = await getText(`content/${page}.${lang}.html`);
  if (own !== null) return { html: own, lang };
  if (lang !== 'en') {
    const english = await getText(`content/${page}.en.html`);
    if (english !== null) return { html: english, lang: 'en' };
  }
  return null;
}
