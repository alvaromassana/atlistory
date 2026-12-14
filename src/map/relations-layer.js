import { matchesTheme } from './palette.js';
import { state } from '../core/store.js';
// Wars, treaties, voyages and unions as great-circle arcs between the parties.
import { bucketOf, distanceKm } from '../shared.js';
import { relations } from '../data/atlas.js';
import { byRank } from '../data/query.js';
import { arcGeometry, along } from '../util/geometry.js';
import { labelImage } from './labels.js';
import { RELATION_COLORS } from './palette.js';
import { pick } from '../core/i18n.js';

export async function activeRelations(year) {
  const list = await relations(bucketOf(year).id);
  return list.filter((r) => matchesTheme(r, state.theme) && r.y <= year && (r.e ?? r.y) >= year).sort(byRank);
}

/**
 * Which pairs of places to join. Voyages follow their stops in order; the others join the sides:
 * first the leading name of each side, then (unless `mainOnly`) the other members.
 */
export function relationLegs(relation, limit, { mainOnly = false } = {}) {
  const sides = (relation.sides || []).map((side) => side.filter((s) => Array.isArray(s.p))).filter((side) => side.length);
  const pairs = [];
  let main = 0; // how many of the pairs join the leading names
  if (relation.k === 'voyage') {
    const stops = sides.flat();
    for (let i = 1; i < stops.length; i++) pairs.push([stops[i - 1].p, stops[i].p]);
  } else if (relation.k === 'war' && sides.length > 1) {
    const [first, ...others] = sides;
    for (const side of others) pairs.push([first[0].p, side[0].p]);
    main = pairs.length;
    for (const member of first.slice(1)) pairs.push([member.p, others[0][0].p]);
    for (const side of others) for (const member of side.slice(1)) pairs.push([first[0].p, member.p]);
  } else if (relation.k !== 'war') {
    const parties = sides.flat();
    for (const party of parties.slice(1)) pairs.push([parties[0].p, party.p]);
  }
  const seen = new Set();
  const usable = ([a, b]) => {
    const key = `${a}|${b}`;
    if (seen.has(key) || distanceKm(a, b) < 30) return false;
    seen.add(key);
    return true;
  };
  const leading = pairs.slice(0, main).filter(usable);
  if (mainOnly && leading.length) return leading.slice(0, limit);
  return [...leading, ...pairs.slice(main).filter(usable)].slice(0, limit);
}

export const relationPoints = (relation) => (relation.sides || []).flat().map((s) => s.p).filter(Array.isArray);

export function relationsLayer(map) {
  let sequence = 0;
  let current = { all: [], shown: [] };

  async function show(year, selectedId) {
    const token = ++sequence;
    const all = await activeRelations(year);
    if (token !== sequence) return current;
    const max = window.innerWidth < 820 ? 4 : 6;
    const drawable = all.filter((r) => relationLegs(r, 1).length);
    const shown = drawable.slice(0, max);
    const chosen = drawable.find((r) => r.q === selectedId);
    if (chosen && !shown.includes(chosen)) shown.push(chosen);

    const lines = [];
    const arrows = [];
    const labels = [];
    const nodes = [];
    for (const relation of shown) {
      const sel = relation.q === selectedId;
      const dim = !!chosen && !sel;
      const properties = { id: relation.q, k: relation.k, name: pick(relation.n), sel, dim };
      // From far away only the leading names are joined; selecting a record shows every member.
      const legs = relationLegs(relation, relation.k === 'voyage' ? 60 : sel ? 40 : 3, { mainOnly: !sel && relation.k === 'war' });
      // A ring at every end: where lines meet it reads as a party, never as an arrow head.
      for (const point of new Map(legs.flat().map((p) => [String(p), p])).values()) {
        nodes.push({ type: 'Feature', properties, geometry: { type: 'Point', coordinates: point } });
      }
      for (const [a, b] of legs) {
        lines.push({ type: 'Feature', properties, geometry: arcGeometry(a, b) });
        if (relation.k === 'voyage') {
          const mid = along(a, b, 0.55);
          arrows.push({ type: 'Feature', properties: { ...properties, bearing: mid.bearing }, geometry: { type: 'Point', coordinates: mid.point } });
        }
      }
      if (!dim) {
        labels.push({
          type: 'Feature',
          properties: { id: relation.q, sel, rank: labels.length, name: properties.name, img: labelImage(map, properties.name, 'relation', RELATION_COLORS[relation.k]), sort: sel ? -1e9 : -(relation.r || 0) },
          geometry: { type: 'Point', coordinates: along(legs[0][0], legs[0][1], 0.5).point },
        });
      }
    }
    // Selected lines are drawn last, on top.
    lines.sort((a, b) => a.properties.sel - b.properties.sel);
    map.getSource('relations').setData({ type: 'FeatureCollection', features: lines });
    map.getSource('arrows').setData({ type: 'FeatureCollection', features: arrows });
    map.getSource('relationNodes').setData({ type: 'FeatureCollection', features: nodes });
    map.getSource('relationLabels').setData({ type: 'FeatureCollection', features: labels });
    current = { all, shown };
    return current;
  }

  return { show, current: () => current };
}
