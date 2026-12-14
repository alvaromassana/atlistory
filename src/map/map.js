// Creates the MapLibre globe.
import { baseStyle } from './style.js';
import { zoomForRadius } from './globe.js';
import { addArrowImage, restoreMissingLabels } from './labels.js';
import { geo } from '../data/atlas.js';
import { MAP } from './palette.js';

const maplibregl = window.maplibregl;
export const MAX_ZOOM = 7;

/** Zoom that makes the whole globe fit in the free part of the screen. */
export function fitZoom(padding, lat) {
  const width = window.innerWidth - padding.left - padding.right;
  const height = window.innerHeight - padding.top - padding.bottom;
  const radius = Math.max(80, (Math.min(width, height) / 2) * (window.innerWidth < 820 ? 0.93 : 0.86));
  return zoomForRadius(radius, window.innerHeight, lat);
}

/** A faint paper grain for the land. */
function grain() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 700; i++) {
    ctx.fillStyle = random() > 0.45 ? 'rgba(120,88,40,0.13)' : 'rgba(255,250,230,0.22)';
    const r = random() * 1.5 + 0.3;
    ctx.beginPath();
    ctx.arc(random() * size, random() * size, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return ctx.getImageData(0, 0, size, size);
}

export function createMap({ container, camera, padding }) {
  const lon = camera.lon;
  const lat = camera.lat;
  const zoom = camera.zoom ?? fitZoom(padding, lat);
  const map = new maplibregl.Map({
    container,
    style: baseStyle(),
    center: [lon, lat],
    zoom,
    minZoom: Math.min(0.2, zoom),
    maxZoom: MAX_ZOOM,
    attributionControl: false,
    maplibreLogo: false,
    dragRotate: false,
    pitchWithRotate: false,
    touchPitch: false,
    fadeDuration: 150,
    canvasContextAttributes: { antialias: true },
  });
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  map.setPadding(padding);
  map.on('error', event => {
    console.warn('Map:', event.error?.message || event);
    if (event.sourceId) window.dispatchEvent(new Event('atlas-data-error'));
  });
  restoreMissingLabels(map);

  const loaded = new Promise((resolve) => map.once('load', resolve)).then(() => {
    map.addImage('grain', grain(), { pixelRatio: 2 });
    map.addLayer({ id: 'land-grain', type: 'fill', source: 'land', paint: { 'fill-pattern': 'grain' } }, 'polity-fill');
    addArrowImage(map, MAP.ink);
    // Rivers and lakes are not needed for the first picture.
    function water() {
      if (map.getZoom() < 2) return;
      map.off('zoomend', water);
      for (const id of ['rivers', 'lakes']) map.getSource(id).setData(new URL(geo[id + 'Url'], document.baseURI).href);
    }
    map.on('zoomend', water);
    water();
  });
  return { map, loaded };
}
