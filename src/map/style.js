// Our own map style: no external tiles, glyphs or sprites. Labels are canvas images (see labels.js).
import { MAP, WASH, RELATION_COLORS } from './palette.js';
import { geo } from '../data/atlas.js';

const empty = () => ({ type: 'FeatureCollection', features: [] });
const geojson = (data = empty(), extra = {}) => ({ type: 'geojson', data, ...extra });
const absolute = (url) => new URL(url, document.baseURI).href;

function graticule() {
  const features = [];
  const line = (coordinates) => features.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates } });
  for (let lon = -180; lon < 180; lon += 30) line(Array.from({ length: 33 }, (_, i) => [lon, -80 + i * 5]));
  for (let lat = -60; lat <= 60; lat += 30) line(Array.from({ length: 73 }, (_, i) => [-180 + i * 5, lat]));
  return { type: 'FeatureCollection', features };
}

const washColor = ['match', ['get', 'c'], ...WASH.slice(0, -1).flatMap((c, i) => [i, c]), WASH.at(-1)];
const relationColor = ['match', ['get', 'k'], 'war', RELATION_COLORS.war, 'treaty', RELATION_COLORS.treaty,
  'voyage', RELATION_COLORS.voyage, RELATION_COLORS.union];
const byZoom = (...stops) => ['interpolate', ['linear'], ['zoom'], ...stops];
// `g` is set by borders-layer.js on composites and relations: outline only, never a wash.
const isArea = ['!=', ['get', 'g'], true];
const isGroupingOutline = ['==', ['get', 'g'], true];
const dim = (full, dimmed) => ['case', ['boolean', ['get', 'dim'], false], dimmed, full];
const selected = ['boolean', ['get', 'sel'], false];

/** Label layers: bigger territories appear from farther away. */
export const LABEL_TIERS = [
  { id: 'labels-d', minzoom: 5, minArea: 0 },
  { id: 'labels-c', minzoom: 3.5, minArea: 40000 },
  { id: 'labels-b', minzoom: 2.1, minArea: 250000 },
  { id: 'labels-a', minzoom: 0, minArea: 1000000 },
];
export const tierOf = (area) => LABEL_TIERS.length - 1 - [...LABEL_TIERS].reverse().findIndex((t) => area >= t.minArea);

const labelLayer = (id, source, extra = {}) => ({
  id, type: 'symbol', source, ...extra,
  layout: {
    'icon-image': ['get', 'img'], 'icon-padding': 3, 'icon-allow-overlap': false,
    'symbol-sort-key': ['get', 'sort'], 'icon-pitch-alignment': 'viewport', 'icon-rotation-alignment': 'viewport', ...(extra.layout || {}),
  },
});

export function baseStyle() {
  return {
    version: 8,
    projection: { type: 'globe' },
    sky: { 'atmosphere-blend': 0 },
    sources: {
      graticule: geojson(graticule()),
      land: geojson(absolute(geo.landUrl), { tolerance: 0.25 }),
      rivers: geojson(empty()),
      lakes: geojson(empty()),
      borders: geojson(empty(), { tolerance: 0.3 }),
      modern: geojson(empty()),
      hoverArea: geojson(empty(), { tolerance: 0.3 }),
      polityLabels: geojson(empty()),
      relations: geojson(empty()),
      relationLabels: geojson(empty()),
      relationNodes: geojson(empty()),
      arrows: geojson(empty()),
      story: geojson(empty()),
      dots: geojson(empty()),
      dotLabels: geojson(empty()),
    },
    layers: [
      { id: 'ocean', type: 'background', paint: { 'background-color': MAP.ocean } },
      { id: 'graticule', type: 'line', source: 'graticule', paint: { 'line-color': '#cfe0e4', 'line-opacity': 0.13, 'line-width': 0.7 } },
      { id: 'coast-glow', type: 'line', source: 'land', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': MAP.oceanGlow, 'line-width': byZoom(0, 5, 5, 12), 'line-blur': byZoom(0, 4, 5, 9), 'line-opacity': 0.75 } },
      { id: 'land', type: 'fill', source: 'land', paint: { 'fill-color': MAP.land } },
      { id: 'polity-fill', type: 'fill', source: 'borders', filter: isArea, paint: { 'fill-color': washColor, 'fill-opacity': 0.4 } },
      { id: 'polity-wash', type: 'line', source: 'borders', filter: isArea, layout: { 'line-join': 'round' },
        paint: { 'line-color': washColor, 'line-width': byZoom(0, 2.5, 3, 6, 6, 11), 'line-blur': byZoom(0, 1.5, 3, 4, 6, 7), 'line-opacity': 0.6 } },
      { id: 'polity-line', type: 'line', source: 'borders', filter: isArea, layout: { 'line-join': 'round' },
        paint: { 'line-color': '#4a3320', 'line-width': byZoom(0, 0.4, 4, 1), 'line-opacity': 0.55 } },
      { id: 'grouping-line', type: 'line', source: 'borders', filter: isGroupingOutline,
        paint: { 'line-color': '#3b2a19', 'line-width': byZoom(0, 0.6, 4, 1.3), 'line-opacity': byZoom(0, 0.3, 4, 0.6), 'line-dasharray': [3, 2.5] } },
      { id: 'lakes', type: 'fill', source: 'lakes', paint: { 'fill-color': MAP.water, 'fill-opacity': 0.92 } },
      { id: 'rivers', type: 'line', source: 'rivers', paint: { 'line-color': MAP.water, 'line-width': byZoom(0, 0.35, 4, 1, 7, 1.8), 'line-opacity': byZoom(0, 0.4, 4, 0.8) } },
      { id: 'coast', type: 'line', source: 'land', layout: { 'line-join': 'round' }, paint: { 'line-color': MAP.ink, 'line-width': byZoom(0, 0.5, 4, 1.1), 'line-opacity': 0.8 } },
      { id: 'modern', type: 'line', source: 'modern', layout: { visibility: 'none' }, paint: { 'line-color': '#444444', 'line-width': 0.9, 'line-dasharray': [2, 2], 'line-opacity': 0.8 } },
      { id: 'area-selected-halo', type: 'line', source: 'borders', filter: selected, paint: { 'line-color': MAP.brass, 'line-width': 7, 'line-opacity': 0.85 } },
      { id: 'area-selected', type: 'line', source: 'borders', filter: selected, paint: { 'line-color': MAP.ink, 'line-width': 1.8 } },
      { id: 'area-hover-halo', type: 'line', source: 'hoverArea', paint: { 'line-color': '#fff3cf', 'line-width': 6, 'line-opacity': 0.95 } },
      { id: 'area-hover', type: 'line', source: 'hoverArea', paint: { 'line-color': MAP.ink, 'line-width': 2 } },

      { id: 'rel-casing', type: 'line', source: 'relations', layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': ['case', selected, '#fff3c4', MAP.paper], 'line-width': ['case', selected, 7, 4], 'line-opacity': dim(0.8, 0.25) } },
      { id: 'rel-line', type: 'line', source: 'relations', layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': relationColor, 'line-width': ['case', selected, 3.4, 2], 'line-opacity': dim(0.95, 0.35) } },
      { id: 'rel-nodes', type: 'circle', source: 'relationNodes',
        paint: { 'circle-radius': ['case', selected, 4.5, 3], 'circle-color': MAP.paper, 'circle-stroke-color': relationColor, 'circle-stroke-width': 2,
          'circle-opacity': dim(1, 0.35), 'circle-stroke-opacity': dim(1, 0.35), 'circle-pitch-alignment': 'map' } },
      { id: 'rel-arrows', type: 'symbol', source: 'arrows',
        layout: { 'icon-image': 'arrow', 'icon-rotate': ['get', 'bearing'], 'icon-rotation-alignment': 'map', 'icon-pitch-alignment': 'map', 'icon-allow-overlap': true, 'icon-ignore-placement': true },
        paint: { 'icon-opacity': dim(1, 0.35) } },
      { id: 'story-casing', type: 'line', source: 'story', layout: { 'line-cap': 'round' }, paint: { 'line-color': MAP.paper, 'line-width': 6, 'line-opacity': 0.85 } },
      { id: 'story-line', type: 'line', source: 'story', paint: { 'line-color': MAP.ink, 'line-width': 2.6, 'line-dasharray': [2, 1.6] } },

      ...LABEL_TIERS.map((tier, i) => labelLayer(tier.id, 'polityLabels', { minzoom: tier.minzoom, filter: ['==', ['get', 'tier'], i] })),
      // Name plates of lines appear as there is room: three seen from far away, all closer up.
      labelLayer('rel-labels-more', 'relationLabels', { minzoom: 3, filter: ['all', ['!=', ['get', 'sel'], true], ['>=', ['get', 'rank'], 3]], layout: { 'icon-offset': [0, -12] } }),
      labelLayer('rel-labels', 'relationLabels', { minzoom: 1.7, filter: ['all', ['!=', ['get', 'sel'], true], ['<', ['get', 'rank'], 3]], layout: { 'icon-offset': [0, -12] } }),
      labelLayer('rel-label-selected', 'relationLabels', { filter: ['==', ['get', 'sel'], true], layout: { 'icon-offset': [0, -12], 'icon-allow-overlap': true } }),
      labelLayer('dot-labels', 'dotLabels', { minzoom: 4, layout: { 'icon-anchor': 'top', 'icon-offset': [0, 6] } }),

      { id: 'dots', type: 'circle', source: 'dots', layout: { 'circle-sort-key': ['get', 'r'] },
        paint: {
          'circle-color': ['get', 'color'],
          'circle-radius': byZoom(0, ['case', ['>', ['get', 'r'], 60], 3.6, 2.7], 3, ['case', ['>', ['get', 'r'], 60], 5.5, 4.2], 6, ['case', ['>', ['get', 'r'], 60], 8, 6.5]),
          // A brass ring marks a spot with several records.
          'circle-stroke-color': ['case', ['>', ['get', 'n'], 1], MAP.brass, MAP.paper],
          'circle-stroke-width': byZoom(0, ['case', ['>', ['get', 'n'], 1], 2, 1], 4, ['case', ['>', ['get', 'n'], 1], 3, 1.6]),
          'circle-pitch-alignment': 'map',
        } },
      { id: 'dot-selected', type: 'circle', source: 'dots', filter: selected,
        paint: { 'circle-color': 'rgba(0,0,0,0)', 'circle-radius': 12, 'circle-stroke-color': MAP.ink, 'circle-stroke-width': 2 } },
    ],
  };
}
