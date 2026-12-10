// Geometry on the sphere and point-in-polygon tests. Coordinates are [lon, lat].
const RAD = Math.PI / 180;

function inRing([x, y], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function pointInGeometry(point, geometry) {
  if (!geometry) return false;
  if (geometry.type === 'Polygon') {
    const [outer, ...holes] = geometry.coordinates;
    return !!outer && inRing(point, outer) && !holes.some((hole) => inRing(point, hole));
  }
  if (geometry.type === 'MultiPolygon') {
    return geometry.coordinates.some((coordinates) => pointInGeometry(point, { type: 'Polygon', coordinates }));
  }
  if (geometry.type === 'GeometryCollection') return geometry.geometries.some((g) => pointInGeometry(point, g));
  return false;
}

export const wrapLon = (lon) => ((((lon + 180) % 360) + 360) % 360) - 180;

/** Km from a point to the outline of a (multi)polygon, or Infinity if farther than maxKm. */
export function distanceToGeometry([lon, lat], geometry, maxKm) {
  const kx = 111.32 * Math.max(0.05, Math.cos(lat * RAD));
  const ky = 110.57;
  const dLon = maxKm / kx;
  const dLat = maxKm / ky;
  const polygons = geometry?.type === 'Polygon' ? [geometry.coordinates] : geometry?.type === 'MultiPolygon' ? geometry.coordinates : [];
  let best = Infinity;
  for (const rings of polygons) {
    for (const ring of rings) {
      for (let i = 1; i < ring.length; i++) {
        // coordinates relative to the point, safe across the antimeridian
        const ax = wrapLon(ring[i - 1][0] - lon);
        const bx = ax + wrapLon(ring[i][0] - ring[i - 1][0]);
        const ay = ring[i - 1][1] - lat;
        const by = ring[i][1] - lat;
        if (Math.min(ay, by) > dLat || Math.max(ay, by) < -dLat || Math.min(ax, bx) > dLon || Math.max(ax, bx) < -dLon) continue;
        const dx = (bx - ax) * kx;
        const dy = (by - ay) * ky;
        const t = dx || dy ? Math.max(0, Math.min(1, -(ax * kx * dx + ay * ky * dy) / (dx * dx + dy * dy))) : 0;
        best = Math.min(best, Math.hypot(ax * kx + t * dx, ay * ky + t * dy));
      }
    }
  }
  return best <= maxKm ? best : Infinity;
}

const toVec = ([lon, lat]) => [
  Math.cos(lat * RAD) * Math.cos(lon * RAD),
  Math.cos(lat * RAD) * Math.sin(lon * RAD),
  Math.sin(lat * RAD),
];
const toLonLat = ([x, y, z]) => [Math.atan2(y, x) / RAD, Math.atan2(z, Math.hypot(x, y)) / RAD];

export function angularDistance(a, b) {
  const u = toVec(a), v = toVec(b);
  return Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1] + u[2] * v[2]))) / RAD;
}

/** Points along the great circle from a to b (longitudes in -180..180). */
export function greatCircle(a, b, stepDeg = 2.5) {
  let end = b;
  let omega = angularDistance(a, end) * RAD;
  if (omega < 1e-6) return [a, b];
  if (Math.PI - omega < 1e-3) { // antipodal: the path is not unique, nudge it
    end = [b[0], b[1] + (b[1] > 0 ? -0.2 : 0.2)];
    omega = angularDistance(a, end) * RAD;
  }
  const u = toVec(a), v = toVec(end);
  const n = Math.max(2, Math.ceil(omega / RAD / stepDeg));
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const s1 = Math.sin((1 - t) * omega) / Math.sin(omega);
    const s2 = Math.sin(t * omega) / Math.sin(omega);
    out.push(toLonLat([u[0] * s1 + v[0] * s2, u[1] * s1 + v[1] * s2, u[2] * s1 + v[2] * s2]));
  }
  out[0] = a;
  out[n] = end;
  return out;
}

/** Cuts a path wherever it crosses the antimeridian, so no segment runs the long way round. */
export function splitAntimeridian(points) {
  const parts = [[points[0]]];
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i - 1];
    const [x2, y2] = points[i];
    if (Math.abs(x2 - x1) > 180) {
      const side = x1 >= 0 ? 180 : -180;
      const x2u = x2 + (x1 >= 0 ? 360 : -360);
      const f = x2u === x1 ? 0 : (side - x1) / (x2u - x1);
      const lat = y1 + f * (y2 - y1);
      parts[parts.length - 1].push([side, lat]);
      parts.push([[-side, lat]]);
    }
    parts[parts.length - 1].push(points[i]);
  }
  return parts.filter((p) => p.length > 1);
}

/** GeoJSON geometry for the arc a -> b (or through a list of points). */
export function arcGeometry(...stops) {
  const parts = [];
  for (let i = 1; i < stops.length; i++) parts.push(...splitAntimeridian(greatCircle(stops[i - 1], stops[i])));
  return { type: 'MultiLineString', coordinates: parts };
}

/** Initial compass bearing (degrees) from a to b. */
export function bearing(a, b) {
  const p1 = a[1] * RAD, p2 = b[1] * RAD, dl = (b[0] - a[0]) * RAD;
  const y = Math.sin(dl) * Math.cos(p2);
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  return (Math.atan2(y, x) / RAD + 360) % 360;
}

/** Point at fraction t of the great circle, and the direction of travel there. */
export function along(a, b, t = 0.5) {
  const path = greatCircle(a, b, 1);
  const i = Math.max(0, Math.min(path.length - 2, Math.floor(t * (path.length - 1))));
  return { point: path[i], bearing: bearing(path[i], path[i + 1]) };
}

export function formatCoords([lon, lat], lang = 'en') {
  const west = lang === 'es' ? 'O' : 'W';
  const part = (v, pos, neg) => `${Math.abs(v).toFixed(1)}° ${v >= 0 ? pos : neg}`;
  return `${part(lat, 'N', 'S')}, ${part(wrapLon(lon), 'E', west)}`;
}
