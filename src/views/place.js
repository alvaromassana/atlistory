// "Your place through time": everything recorded around one point, in order.
import { h } from '../util/dom.js';
import { icon } from '../util/icons.js';
import { t, formatNumber, getLang, recordName } from '../core/i18n.js';
import { centuryText, yearText } from '../text/dates.js';
import { shareLink } from '../ui/share.js';
import { placeHistory, PLACE_RADII, byRank } from '../data/query.js';
import { formatCoords } from '../util/geometry.js';
import { placePicker } from '../ui/place-picker.js';
import { heading, noRecords, recordRow, sourceFooter } from './common.js';

const PAGE = 150;

function timeline(list, ctx) {
  const box = h('div', { testid: 'place-timeline' });
  let shown = 0;
  let century = null;
  let ul = null;
  const more = h('button', { type: 'button', class: 'btn is-small', onclick: () => grow() });
  function grow() {
    for (const item of list.slice(shown, shown + PAGE)) {
      const key = centuryText(item.y);
      if (key !== century) {
        century = key;
        ul = h('ul', { class: 'records' });
        box.append(h('h4', { class: 'era-heading' }, key), ul);
      }
      ul.append(recordRow(item, ctx));
    }
    shown = Math.min(list.length, shown + PAGE);
    if (shown < list.length) {
      more.textContent = t('common.showMore', { n: formatNumber(list.length - shown) });
      box.append(more);
    } else more.remove();
  }
  grow();
  return box;
}

export function placeView(descriptor, ctx) {
  let cancelled = false;
  const hasPoint = descriptor.lon !== undefined;
  const results = h('div', { testid: 'place-results', 'aria-live': 'polite' });
  const status = h('p', { class: 'muted' });

  function locate(button) {
    if (!navigator.geolocation) { status.textContent = t('place.noLocation'); return; }
    button.disabled = true;
    status.textContent = t('place.locating');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (cancelled) return;
        ctx.usePrivatePosition();
        ctx.openPlace({ lon: position.coords.longitude, lat: position.coords.latitude, geo: true });
      },
      () => { button.disabled = false; status.textContent = t('place.denied'); },
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 },
    );
  }

  const form = [
    h('p', { class: 'view-sub' }, t('place.intro')),
    placePicker({ onPick: (p) => ctx.openPlace({ lon: p.p[0], lat: p.p[1], name: recordName(p), q: p.q }, { fly: true }) }),
    h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', testid: 'use-location', onclick: (e) => locate(e.currentTarget) }, icon('pin'), h('span', null, t('place.useLocation')))),
    h('p', { class: 'muted' }, t('place.locationPrivacy')),
    status,
  ];
  const hereLabel = (year) => t('moment.here', { year: yearText(year) });
  const here = hasPoint && h('button', { type: 'button', class: 'btn is-primary', testid: 'moment-here', onclick: () => ctx.openHere([descriptor.lon, descriptor.lat]) }, hereLabel(ctx.year()));
  // Once a place is chosen its records come first and the form folds away.
  const el = h('div', { class: 'view', testid: 'place-panel' },
    heading(t('menu.place')),
    here && h('div', { class: 'actions' }, here,
      !ctx.privatePoint(descriptor) && h('button', { class: 'btn', onclick: () => shareLink(ctx.shareUrl(), descriptor.name || 'Atlistory') }, t('action.share')),
      !ctx.privatePoint(descriptor) && h('button', { class: 'btn', testid: 'compare-place', onclick: () =>
        location.assign('/compare/?' + new URLSearchParams({ lang: getLang(), a: [descriptor.lon,descriptor.lat].join(','),
          name: descriptor.name || '', y: ctx.year(), mode: 'places' })) }, t('place.compare'))),
    here && h('label', { class: 'field' }, t('place.radius'),
      h('select', { class: 'text-input', testid: 'radius', onchange: e => ctx.openPlace({ ...descriptor, radius: Number(e.target.value) || undefined }) },
        h('option', { value: '' }, t('place.auto')), PLACE_RADII.map(km => h('option', { value: km, selected: km === descriptor.radius }, km + ' km')))),
    hasPoint ? [results, h('details', { class: 'more', testid: 'place-another' }, h('summary', null, t('place.another')), form)] : [form, results]);

  async function render() {
    const point = [descriptor.lon, descriptor.lat];
    const name = descriptor.geo ? t('place.yourLocation') : descriptor.name || formatCoords(point, getLang());
    const progress = h('p', { class: 'loading-line' }, t('common.loading'));
    results.replaceChildren(h('section', { class: 'section' }, h('h3', null, name),
      !descriptor.geo && descriptor.name && h('p', { class: 'muted' }, formatCoords(point, getLang()))), progress);
    const { list, km } = await placeHistory(point, {
      radius: descriptor.radius,
      cancelled: () => cancelled,
      onProgress: (fraction, radius) => { progress.textContent = t('place.progress', { percent: Math.round(fraction * 100), km: radius }); },
    });
    if (cancelled) return;
    progress.className = 'muted';
    progress.textContent = t('place.found', { n: formatNumber(list.length), km: formatNumber(km) });
    if (list.length > 5) results.append(h('details', { class: 'more' }, h('summary', null, t('place.highlights')),
      h('ul', { class: 'records' }, [...list].sort(byRank).slice(0, 5).map(item => recordRow(item, ctx)))));
    results.append(list.length ? timeline(list, ctx) : noRecords(), sourceFooter(ctx));
    results.dataset.loaded = 'true';
  }

  const ready = hasPoint ? render() : Promise.resolve();
  return {
    el,
    ready,
    point: hasPoint ? [descriptor.lon, descriptor.lat] : null,
    pinVariant: 'pin-here',
    onYear(year) { if (here) here.textContent = hereLabel(year); },
    destroy() { cancelled = true; },
  };
}
