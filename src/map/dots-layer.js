import { matchesTheme } from './palette.js';
import { state } from '../core/store.js';
// Dots: records of the years around the selected one.
import { dotsFor, byRank } from '../data/query.js';
import { visibleKm } from './globe.js';
import { kindColor } from './palette.js';
import { labelImage } from './labels.js';
import { activeRelations } from './relations-layer.js';
import { recordName } from '../core/i18n.js';

const keyOf = (item) => `${item.i}|${item.k}`;
const sameSpot = (a, b) => Math.abs(a.p[0] - b.p[0]) < 0.05 && Math.abs(a.p[1] - b.p[1]) < 0.05;

/**
 * Keeps the map readable and tappable: one dot per patch of about 35 pixels, the record with
 * the most Wikipedia language editions first. Zooming in shows more. Records at the very same
 * spot as a dot are kept with it (`stacks`), so tapping it can offer all of them.
 */
function thin(items, zoom, limit, keep) {
  // degrees; wider on a phone, where fingers need more room
  const size = (window.innerWidth < 820 ? 18 : 13) / 2 ** Math.max(0, zoom - 1);
  const used = new Map();
  const shown = [];
  const stacks = new Map();
  for (const item of [...items].sort(byRank)) {
    const cell = `${Math.round(item.p[0] / size)}|${Math.round(item.p[1] / size)}`;
    const head = used.get(cell);
    if (item.i === keep || (!head && shown.length < limit)) {
      used.set(cell, item);
      shown.push(item);
      stacks.set(keyOf(item), [item]);
    } else if (head && sameSpot(head, item)) stacks.get(keyOf(head)).push(item);
  }
  return { shown, stacks };
}

export function dotsLayer(map) {
  let sequence = 0;
  let shown = [];
  let stacks = new Map();

  async function show(year, selectedId) {
    const token = ++sequence;
    const zoom = map.getZoom();
    const view = zoom >= 3.5 ? { center: map.getCenter().toArray(), km: Math.min(3000, visibleKm(map)) } : null;
    const items = (await dotsFor(year, view)).filter(item => matchesTheme(item, state.theme));
    if (token !== sequence) return;
    ({ shown, stacks } = thin(items, zoom, window.innerWidth < 820 ? 110 : 240, selectedId));
    map.getSource('dots').setData({
      type: 'FeatureCollection',
      features: shown.map((item) => ({
        type: 'Feature',
        properties: { id: item.i, k: item.k, r: item.r || 0, y: item.y, prec: item.prec || '', name: recordName(item), color: kindColor(item.k), sel: item.i === selectedId, n: stacks.get(keyOf(item)).length },
        geometry: { type: 'Point', coordinates: item.p },
      })),
    });
    let labelled = [];
    if (zoom >= 4) {
      const bounds = map.getBounds();
      // Wars and treaties drawn as lines already carry their name there.
      const named = new Set((await activeRelations(year)).map((r) => r.q));
      if (token !== sequence) return;
      labelled = shown.filter((i) => !named.has(i.i) && bounds.contains(i.p)).sort(byRank).slice(0, window.innerWidth < 820 ? 6 : 14);
    }
    map.getSource('dotLabels').setData({
      type: 'FeatureCollection',
      features: labelled.map((item) => ({
        type: 'Feature',
        properties: { id: item.i, img: labelImage(map, recordName(item), 'record'), sort: -(item.r || 0) },
        geometry: { type: 'Point', coordinates: item.p },
      })),
    });
  }

  /** All the records that share the spot of a drawn dot. */
  const stack = (id, k) => (stacks.get(`${id}|${k}`) || [])
    .map((item) => ({ id: item.i, k: item.k, y: item.y, prec: item.prec, r: item.r || 0, name: recordName(item), at: item.p }));

  return { show, stack };
}
