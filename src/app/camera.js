// Camera moves that respect the parts of the screen covered by the header, time bar and panel.
import { reducedMotion } from '../core/prefs.js';
import { angularDistance } from '../util/geometry.js';
import { zoomForSpan, screenCircle } from '../map/globe.js';

export function createCamera(map, panel) {
  const height = (id) => document.getElementById(id).offsetHeight;

  function padding() {
    const covered = panel.covers();
    return { top: height('topbar'), bottom: height('timebar') + covered.bottom, left: 0, right: covered.right };
  }

  function move(options, { duration = 1100, curve = 'fly' } = {}) {
    const full = { padding: padding(), ...options };
    return new Promise((resolve) => {
      if (reducedMotion()) {
        map.jumpTo(full);
        resolve();
        return;
      }
      map.once('moveend', () => resolve());
      if (curve === 'fly') map.flyTo({ ...full, duration, essential: true });
      else map.easeTo({ ...full, duration, essential: true });
    });
  }

  /** Re-centres in the free area after the panel opened or closed. */
  const settle = () => move({}, { duration: 260, curve: 'ease' });

  const flyTo = (lon, lat, zoom) => move({ center: [lon, lat], ...(Number.isFinite(zoom) ? { zoom } : {}) });

  /** Is the point on the near side of the globe and inside the free area? */
  function isVisible(point) {
    const c = map.getCenter();
    if (angularDistance([c.lng, c.lat], point) > 65) return false;
    const p = map.project(point);
    const pad = padding();
    const el = map.getContainer();
    return p.x > pad.left + 24 && p.x < el.clientWidth - pad.right - 24 && p.y > pad.top + 24 && p.y < el.clientHeight - pad.bottom - 24;
  }

  /** Brings a point into view; moves nothing if it can already be seen (unless forced). */
  function reveal(point, { force = false } = {}) {
    if (!point) return settle();
    if (!force && isVisible(point)) return settle();
    return move({ center: point }, { duration: 700, curve: 'ease' });
  }

  /** Frames several points of the globe at once. */
  function fit(points) {
    if (!points.length) return Promise.resolve();
    const rad = Math.PI / 180;
    let x = 0, y = 0, z = 0;
    for (const [lon, lat] of points) {
      x += Math.cos(lat * rad) * Math.cos(lon * rad);
      y += Math.cos(lat * rad) * Math.sin(lon * rad);
      z += Math.sin(lat * rad);
    }
    const center = [Math.atan2(y, x) / rad, Math.max(-65, Math.min(65, Math.atan2(z, Math.hypot(x, y)) / rad))];
    const reach = Math.min(75, Math.max(3, ...points.map((p) => angularDistance(center, p))));
    const pad = padding();
    const el = map.getContainer();
    const half = Math.min(el.clientWidth - pad.right, el.clientHeight - pad.top - pad.bottom) / 2;
    const zoom = zoomForSpan(0.72 * half, reach, el.clientHeight, center[1]);
    return move({ center, zoom: Math.max(0.6, Math.min(4.8, zoom)) });
  }

  return { padding, settle, flyTo, reveal, fit, isVisible, circle: () => screenCircle(map) };
}
