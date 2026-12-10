// Where the globe sits on screen: used for the halo, the brass rings and for ignoring clicks on the sky.
const FOV = 0.6435011087932844; // MapLibre's vertical field of view, radians

const focalLength = (map) => (0.5 / Math.tan(FOV / 2)) * map.getContainer().clientHeight;

export function screenCircle(map) {
  const center = map.getCenter();
  const worldSize = 512 * 2 ** map.getZoom();
  const R = worldSize / (2 * Math.PI) / Math.cos((center.lat * Math.PI) / 180);
  const f = focalLength(map);
  const p = map.project(center);
  return { x: p.x, y: p.y, r: (f * R) / Math.sqrt(f * f + 2 * f * R) };
}

/** How far from the centre of the view, in degrees, the globe turns out of sight. */
export function horizonDegrees(map) {
  const worldSize = 512 * 2 ** map.getZoom();
  const R = worldSize / (2 * Math.PI) / Math.cos((map.getCenter().lat * Math.PI) / 180);
  return (Math.acos(R / (R + focalLength(map))) * 180) / Math.PI;
}

/** The part of the map not covered by the top bar, the time bar or the panel (in map pixels). */
export function freeArea(map) {
  const box = map.getContainer().getBoundingClientRect();
  const rect = (id) => document.getElementById(id)?.getBoundingClientRect();
  const top = Math.max(box.top, rect('topbar')?.bottom ?? box.top);
  let bottom = Math.min(box.bottom, rect('timebar')?.top ?? box.bottom);
  let right = box.right;
  const panel = rect('panel');
  if (panel?.width && panel.height) {
    // A panel at the side narrows the view; one that spans the width (phones) shortens it.
    if (panel.width < box.width * 0.9) right = Math.min(right, panel.left);
    else bottom = Math.min(bottom, panel.top);
  }
  return { left: 0, top: top - box.top, right: right - box.left, bottom: bottom - box.top };
}

/** Zoom at which a point `degrees` away from the centre appears `pixels` away from it. */
export function zoomForSpan(pixels, degrees, height, lat) {
  const f = (0.5 / Math.tan(FOV / 2)) * height;
  const angle = (degrees * Math.PI) / 180;
  const R = (pixels * f) / Math.max(1, f * Math.sin(angle) - pixels * (1 - Math.cos(angle)));
  return Math.log2((R * 2 * Math.PI * Math.cos((lat * Math.PI) / 180)) / 512);
}

/** Zoom at which the globe has the wanted radius on screen. */
export function zoomForRadius(radius, height, lat) {
  const f = (0.5 / Math.tan(FOV / 2)) * height;
  const R = (radius * (radius + Math.sqrt(radius * radius + f * f))) / f;
  return Math.log2((R * 2 * Math.PI * Math.cos((lat * Math.PI) / 180)) / 512);
}

export function isOnGlobe(map, point) {
  const c = screenCircle(map);
  return Math.hypot(point.x - c.x, point.y - c.y) <= c.r + 1;
}

/** Rough radius, in km, of what the screen shows around the centre. */
export function visibleKm(map) {
  const el = map.getContainer();
  const worldSize = 512 * 2 ** map.getZoom();
  const kmPerPx = (40075 * Math.cos((map.getCenter().lat * Math.PI) / 180)) / worldSize;
  return Math.min(8000, (Math.hypot(el.clientWidth, el.clientHeight) / 2) * kmPerPx);
}
