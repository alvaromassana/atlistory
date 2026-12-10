// The selection pin, the mark of what is pointed at, the story path and the optional modern borders.
import { geo } from '../data/atlas.js';
import { angularDistance, arcGeometry, bearing } from '../util/geometry.js';
import { screenCircle, horizonDegrees, freeArea } from './globe.js';
import { h } from '../util/dom.js';

const clamp = (v, low, high) => Math.max(low, Math.min(high, v));

export function overlays(map) {
  let pin = null;
  let modernLoaded = false;

  function setPin(point, variant = '') {
    pin?.remove();
    pin = null;
    if (!point) return;
    const element = h('div', { class: `pin ${variant}`, testid: 'pin', 'aria-hidden': 'true' });
    pin = new window.maplibregl.Marker({ element, opacityWhenCovered: 0 }).setLngLat(point).addTo(map);
  }

  let mark = null;
  let edge = null;
  let follow = null;
  function setHover(point, name = '') {
    mark?.remove();
    edge?.remove();
    if (follow) map.off('move', follow);
    mark = edge = follow = null;
    if (!point) return;
    const element = h('div', { class: 'hover-mark', testid: 'hover-mark', 'aria-hidden': 'true' }, name && h('span', { class: 'hover-name' }, name));
    mark = new window.maplibregl.Marker({ element, opacityWhenCovered: 0 }).setLngLat(point).addTo(map);
    const arrow = h('span', { class: 'hover-arrow' }, '➤');
    edge = h('div', { class: 'hover-edge', testid: 'hover-edge', 'aria-hidden': 'true', hidden: true }, arrow, h('span', null, name));
    map.getContainer().append(edge);
    follow = () => aim(point, arrow);
    map.on('move', follow);
    follow();
  }

  /** When the spot is behind the globe or off screen, an arrow with its name at the edge points to it. */
  function aim(point, arrow) {
    const frame = freeArea(map);
    const at = map.project(point);
    const c = map.getCenter();
    const center = [c.lng, c.lat];
    const inSight = angularDistance(center, point) < horizonDegrees(map) - 3
      && at.x > frame.left + 12 && at.x < frame.right - 12 && at.y > frame.top + 12 && at.y < frame.bottom - 12;
    edge.hidden = inSight;
    if (inSight) return;
    const globe = screenCircle(map);
    const x = clamp(globe.x, frame.left, frame.right);
    const y = clamp(globe.y, frame.top, frame.bottom);
    const angle = ((bearing(center, point) - map.getBearing()) * Math.PI) / 180;
    const dx = Math.sin(angle);
    const dy = -Math.cos(angle);
    // As far in that direction as the free area, and the rim of the globe, allow.
    const room = (d, from, low, high) => (d > 0.001 ? (high - from) / d : d < -0.001 ? (low - from) / d : Infinity);
    const far = Math.max(0, Math.min(globe.r * 0.92,
      room(dx, x, frame.left + 80, frame.right - 80),
      room(dy, y, frame.top + 30, frame.bottom - 30)));
    edge.style.transform = `translate(${x + dx * far}px, ${y + dy * far}px) translate(-50%, -50%)`;
    arrow.style.transform = `rotate(${(angle * 180) / Math.PI - 90}deg)`;
  }

  function setStoryLine(points) {
    const features = points && points.length > 1 ? [{ type: 'Feature', properties: {}, geometry: arcGeometry(...points) }] : [];
    map.getSource('story').setData({ type: 'FeatureCollection', features });
  }

  async function setModern(visible) {
    if (visible && !modernLoaded) {
      const data = await geo.countries();
      if (data) {
        map.getSource('modern').setData(data);
        modernLoaded = true;
      }
    }
    map.setLayoutProperty('modern', 'visibility', visible ? 'visible' : 'none');
  }

  return { setPin, setStoryLine, setHover, setModern };
}
