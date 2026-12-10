// Clicking, hovering and keyboard use of the map.
import { isOnGlobe } from './globe.js';
import { h } from '../util/dom.js';
import { shortYear } from '../text/dates.js';
import { polityName } from '../data/polity-names.js';

const coarse = matchMedia('(pointer: coarse)');
const box = (point, r) => [[point.x - r, point.y - r], [point.x + r, point.y + r]];

export function bindInteractions(map, { stackOf, onRecord, onRecords, onPoint, onSky }) {
  const tooltip = document.getElementById('tooltip');
  const hide = () => { tooltip.hidden = true; };

  /** Everything clickable under the pointer: dots first, then lines. */
  function pick(point) {
    // On a phone looking at the whole world, only a tap right on a dot picks it.
    const r = !coarse.matches ? 6 : map.getZoom() < 2.2 ? 6 : 10;
    const nearest = new Map();
    for (const f of map.queryRenderedFeatures(box(point, r), { layers: ['dots'] })) {
      const at = map.project(f.geometry.coordinates);
      const d = Math.hypot(at.x - point.x, at.y - point.y);
      const id = f.properties.id;
      if (!nearest.has(id) || d < nearest.get(id).d) nearest.set(id, { ...f.properties, d, at: f.geometry.coordinates.slice(0, 2) });
    }
    if (nearest.size) {
      const dots = [...nearest.values()].flatMap((dot) => (dot.n > 1 ? stackOf(dot.id, dot.k) : [dot]));
      return { dots: dots.sort((a, b) => b.r - a.r) };
    }
    const label = map.queryRenderedFeatures(point, { layers: ['rel-label-selected', 'rel-labels', 'rel-labels-more', 'dot-labels'] })[0];
    if (label) return { record: label.properties };
    const line = map.queryRenderedFeatures(box(point, r), { layers: ['rel-line', 'rel-nodes', 'rel-arrows'] })[0];
    if (line) return { record: line.properties };
    return {};
  }

  map.on('click', (event) => {
    hide();
    if (!isOnGlobe(map, event.point)) return onSky();
    const { dots, record } = pick(event.point);
    const where = event.lngLat.wrap();
    if (dots?.length === 1) return onRecord(dots[0].id, dots[0].at);
    if (dots) return onRecords(dots, [where.lng, where.lat]);
    if (record) return onRecord(record.id);
    return onPoint([where.lng, where.lat]);
  });

  let frame = 0;
  map.on('mousemove', (event) => {
    if (coarse.matches || frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (map.isMoving() || !isOnGlobe(map, event.point)) { hide(); map.getCanvas().style.cursor = ''; return; }
      const { dots, record } = pick(event.point);
      const territory = map.queryRenderedFeatures(event.point, { layers: ['polity-fill'] })[0];
      const hit = dots?.[0] || record;
      map.getCanvas().style.cursor = hit ? 'pointer' : 'crosshair';
      const title = hit ? hit.name : territory && polityName(territory.properties);
      if (!title) return hide();
      tooltip.replaceChildren(title, ...(dots ? [h('small', null, dots.length > 1 ? `${shortYear(dots[0].y)} · +${dots.length - 1}` : shortYear(dots[0].y))] : []));
      tooltip.hidden = false;
      const rect = map.getCanvas().getBoundingClientRect();
      const x = Math.min(window.innerWidth - tooltip.offsetWidth - 8, rect.left + event.point.x + 14);
      const y = Math.min(window.innerHeight - tooltip.offsetHeight - 8, rect.top + event.point.y + 14);
      tooltip.style.left = `${x}px`;
      tooltip.style.top = `${y}px`;
    });
  });
  map.on('mouseout', hide);
  map.on('movestart', hide);

  // Keyboard: Enter on the focused map asks about the point under the crosshair.
  map.getCanvas().addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    const c = map.getCenter().wrap();
    onPoint([c.lng, c.lat]);
  });
}
