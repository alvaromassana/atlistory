// URL <-> state. The screen is a function of the URL: year, position, selection and language.
// ?y=1492&lon=135.8&lat=35&z=4&id=Q123&lang=en
// Other selections: here=lon,lat | place=lon,lat&pn=name | story=id&step=n | page=name
import { KIND_GROUPS } from '../map/palette.js';
import { clampYear } from '../shared.js';
import { isQ } from '../util/dom.js';

export const CONTENT_PAGES = ['howto', 'sources', 'neutrality', 'teachers', 'about', 'privacy', 'legal', 'cookies', 'whatsnew'];
const TOOL_PAGES = ['stories', 'place', 'settings', 'language', 'report'];

const number = (v) => (v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
const within = (v, min, max) => (v === null ? null : Math.max(min, Math.min(max, v)));
const point = (v) => {
  const parts = String(v || '').split(',').map(Number);
  return parts.length === 2 && parts.every(Number.isFinite) && Math.abs(parts[1]) <= 90 && Math.abs(parts[0]) <= 180 ? parts : null;
};

export function parseUrl(search = location.search) {
  const p = new URLSearchParams(search);
  const y = number(p.get('y'));
  const out = {
    theme: ['borders', ...KIND_GROUPS.map(g => g.id)].includes(p.get('theme')) ? p.get('theme') : '',
    year: y === null ? null : clampYear(y),
    lon: within(number(p.get('lon')), -180, 180),
    lat: within(number(p.get('lat')), -85, 85),
    zoom: within(number(p.get('z')), 0, 7),
    lang: ['en', 'es'].includes(p.get('lang')) ? p.get('lang') : null,
    view: null,
  };
  const page = p.get('page');
  const here = point(p.get('here'));
  const place = point(p.get('place'));
  const story = p.get('story');
  if (isQ(p.get('id'))) out.view = { type: 'entry', id: p.get('id') };
  else if (story && /^[\w-]+$/.test(story)) out.view = { type: 'story', id: story, step: Math.max(0, Math.floor(number(p.get('step')) || 1) - 1), paused: p.get('pause') === '1' };
  else if (here) out.view = { type: 'here', lon: here[0], lat: here[1] };
  else if (place) out.view = { type: 'place', manual: true, lon: place[0], lat: place[1], radius: [50,100,200,500].find(km => km === number(p.get('km'))), name: (p.get('pn') || '').slice(0, 120) };
  else if (CONTENT_PAGES.includes(page)) out.view = { type: 'page', page };
  else if (TOOL_PAGES.includes(page)) out.view = { type: page };
  return out;
}

const round = (v, digits) => String(Number(v.toFixed(digits)));

export function privatePoint(state, view = state.view) {
  return !!view?.geo || !!(state.privateCamera && view && (
    ['here', 'chooser'].includes(view.type) || (view.type === 'place' && !view.manual) || view.point
  ));
}

export function buildSearch(state) {
  const parts = [['y', String(state.year)]];
  if (state.theme) parts.push(['theme', state.theme]);
  const { lon, lat, zoom } = state.camera;
  if (!state.privateCamera && !state.view?.geo && zoom !== null) {
    parts.push(['lon', round(lon, 2)], ['lat', round(lat, 2)], ['z', round(zoom, 2)]);
  }
  const v = state.view;
  if (v) {
    if (v.type === 'entry') parts.push(['id', v.id]);
    else if (v.type === 'story') { if (v.paused) parts.push(['pause', '1']); parts.push(['story', v.id], ['step', String((v.step || 0) + 1)]); }
    else if ((v.type === 'here' || v.type === 'chooser') && !privatePoint(state)) parts.push(['here', `${round(v.lon, 3)},${round(v.lat, 3)}`]);
    else if (v.type === 'place') {
      // A position taken from the browser location never goes into the address bar.
      if (v.lon !== undefined && !privatePoint(state)) {
        if (v.radius) parts.push(['km', String(v.radius)]);
        parts.push(['place', `${round(v.lon, 3)},${round(v.lat, 3)}`]);
        if (v.name) parts.push(['pn', v.name]);
      } else parts.push(['page', 'place']);
    } else if (v.type === 'page') parts.push(['page', v.page]);
    else if (TOOL_PAGES.includes(v.type)) parts.push(['page', v.type]);
  }
  parts.push(['lang', state.lang]);
  return `?${parts.map(([k, val]) => `${k}=${encodeURIComponent(val).replace(/%2C/g, ',')}`).join('&')}`;
}

/** Absolute link for sharing and citing. */
export const shareUrl = (state, overrides = {}) => `${location.origin}${location.pathname}${buildSearch({ ...state, ...overrides })}`;
