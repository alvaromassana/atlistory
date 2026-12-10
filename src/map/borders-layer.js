// Territories of the selected year and their names.
import { bucketOf } from '../shared.js';
import { borders } from '../data/atlas.js';
import { labelImage } from './labels.js';
import { LABEL_TIERS, tierOf } from './style.js';
import { isGrouping } from '../util/polity.js';
import { polityName } from '../data/polity-names.js';

/** Square degrees of the box around a ring. */
const SPECK = 0.5;
function boxSize(ring) {
  const lons = ring.map((p) => p[0]);
  const lats = ring.map((p) => p[1]);
  return (Math.max(...lons) - Math.min(...lons)) * (Math.max(...lats) - Math.min(...lats));
}

export function bordersLayer(map) {
  let sequence = 0;
  let active = [];
  let drawnKey = '';
  let labelKey = '';
  let selectedQ = null;

  const visibleTiers = () => LABEL_TIERS.map((tier, i) => (map.getZoom() + 0.4 >= tier.minzoom ? i : -1)).filter((i) => i >= 0);

  /** Names are only drawn for the sizes that can show at this zoom. */
  function drawLabels(force = false) {
    const tiers = new Set(visibleTiers());
    const key = `${drawnKey}|${[...tiers].join()}`;
    if (!force && key === labelKey) return;
    labelKey = key;
    const largest = new Map();
    for (const f of active) {
      const p = f.properties;
      // Groupings are outline only and have no name on the map.
      if (!p.lp || !p.n || isGrouping(p)) continue;
      if (!largest.has(p.n) || (largest.get(p.n).a || 0) < (p.a || 0)) largest.set(p.n, p);
    }
    const features = [];
    for (const p of largest.values()) {
      const tier = tierOf(p.a || 0);
      if (!tiers.has(tier)) continue;
      const style = (p.a || 0) > 1500000 ? 'polityBig' : 'polity';
      features.push({
        type: 'Feature',
        properties: { img: labelImage(map, polityName(p), style), tier, sort: -(p.a || 0), q: p.q || '', n: p.n },
        geometry: { type: 'Point', coordinates: p.lp },
      });
    }
    map.getSource('polityLabels').setData({ type: 'FeatureCollection', features });
  }

  async function show(year, selected = selectedQ) {
    const token = ++sequence;
    const bucket = bucketOf(year);
    const all = await borders(bucket.id);
    if (token !== sequence) return;
    const next = all.filter((f) => f.properties.f <= year && f.properties.t >= year);
    // Redraw only when the set of records or the selection changes.
    const key = `${bucket.id}|${selected || ''}|${next.map((f) => f.properties.id).join()}`;
    selectedQ = selected;
    active = next;
    if (key !== drawnKey) {
      drawnKey = key;
      map.getSource('borders').setData({
        type: 'FeatureCollection',
        features: next.map((f) => ({ ...f, properties: { ...f.properties, g: isGrouping(f.properties), sel: !!selected && f.properties.q === selected } })),
      });
      drawLabels();
    }
  }

  /** Outlines one territory while it is pointed at in a list. */
  function highlight(q) {
    const parts = (q ? active.filter((f) => f.properties.q === q) : [])
      .flatMap((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates));
    // The sources carry many specks of a few kilometres: outlined, they would read as noise.
    const sizes = parts.map(([ring]) => boxSize(ring));
    const least = Math.min(SPECK, Math.max(0, ...sizes));
    const coordinates = parts.filter((p, n) => sizes[n] >= least);
    map.getSource('hoverArea').setData({
      type: 'FeatureCollection',
      features: coordinates.length ? [{ type: 'Feature', properties: { q }, geometry: { type: 'MultiPolygon', coordinates } }] : [],
    });
  }

  map.on('zoomend', () => drawLabels());
  return { show, highlight, redrawLabels: () => drawLabels(true), active: () => active };
}
