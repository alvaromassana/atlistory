// "Here, in {year}": five layers about one point.
import { h } from '../util/dom.js';
import { t, pick, formatNumber, getLang } from '../core/i18n.js';
import { yearText, yearSpan, shortYear } from '../text/dates.js';
import { politiesAt, countryAt, disputedAt, widening, elsewhere, LIFE_KINDS, byYear } from '../data/query.js';
import { periods, entry } from '../data/atlas.js';
import { formatCoords } from '../util/geometry.js';
import { polityName } from '../data/polity-names.js';
import { WASH } from '../map/palette.js';
import { heading, section, loading, noRecords, recordList, sourceFooter, quotation, summaries } from './common.js';

function countryName(country) {
  if (!country) return '';
  const code = country.iso;
  if (getLang() !== 'en' && /^[A-Z]{2}$/.test(code || '')) {
    try { return new Intl.DisplayNames([getLang()], { type: 'region' }).of(code); } catch { /* keep English */ }
  }
  return country.n;
}

const recordLink = (record, ctx, name) => (record.q
  ? h('button', { type: 'button', class: 'link-btn', onclick: () => ctx.openRecord(record.q, { name }) }, name)
  : name);

function rulerRow(record, ctx) {
  const swatch = h('span', { class: 'polity-swatch', 'aria-hidden': 'true' });
  swatch.style.background = WASH[record.c % WASH.length];
  return h('div', { class: 'polity', testid: 'ruler', 'data-q': record.q }, swatch,
    h('div', null,
      h('div', { class: 'polity-name' }, recordLink(record, ctx, polityName(record))),
      h('div', { class: 'muted' }, t('here.borderRecord', { span: yearSpan(record.f, record.t) }))));
}

function rulers({ rulers: states, groupings, nearKm, unreliable, silenced }, disputed, ctx) {
  if (silenced) return [disputed && h('p', { class: 'muted', testid: 'disputed-note' }, t('here.disputed')), h('p', { class: 'muted' }, t('here.approximate'))];
  return [
    disputed && h('p', { class: 'muted', testid: 'disputed-note' }, t('here.disputed')),
    unreliable && h('p', { class: 'muted', testid: 'unreliable-note' }, t('here.unreliable')),
    !states.length && !unreliable && noRecords(t('here.noState')),
    nearKm !== null && h('p', { class: 'muted', testid: 'nearest-note' }, t('here.nearest', { km: formatNumber(Math.max(1, Math.round(nearKm))) })),
    states.length > 1 && h('p', { class: 'muted' }, t('here.overlap')),
    ...states.map((record) => rulerRow(record, ctx)),
    groupings.length && h('div', { class: 'groupings', testid: 'also-part-of' },
      h('h4', null, t('here.alsoPartOf')),
      h('ul', null, groupings.map((record) => h('li', { 'data-q': record.q },
        recordLink(record, ctx, polityName(record)),
        h('span', { class: 'muted' }, ` ${yearSpan(record.f, record.t)}`))))),
    h('p', { class: 'muted' }, t('here.approximate')),
  ];
}

function nearby({ list, step, level }, ctx) {
  const vars = { years: formatNumber(step.years), km: formatNumber(step.km) };
  return [
    h('p', { class: 'muted', testid: 'widening' }, t(level ? 'here.widened' : 'here.within', vars)),
    list.length ? recordList([...list.slice(0, 10)].sort(byYear), ctx, { size: 10 }) : noRecords(),
  ];
}

async function region(country, year, ruling, ctx) {
  const out = [];
  const all = country ? (await periods())[country.q] || [] : [];
  const current = all.filter((p) => p.from <= year && (p.to ?? year) >= year)
    .sort((a, b) => ((a.to ?? year) - a.from) - ((b.to ?? year) - b.from)).slice(0, 2);
  for (const period of current) {
    out.push(h('h4', null, `${pick(period.name)} (${yearSpan(period.from, period.to)})`));
    out.push(h('p', { class: 'muted' }, t('here.periodOf', { country: countryName(country) })));
    const found = summaries(period.wiki);
    if (found.main) out.push(...quotation(found.main.data, found.main.code, { max: 420 }));
  }
  const polity = ruling.rulers.find((p) => p.q);
  if (polity) {
    const record = await entry(polity.q);
    const found = summaries(record?.wiki);
    if (found.main) {
      const name = polityName(polity);
      out.push(h('h4', { 'data-q': polity.q }, h('button', { type: 'button', class: 'link-btn', onclick: () => ctx.openRecord(polity.q, { name }) }, name)));
      out.push(...quotation(found.main.data, found.main.code, { max: 420 }));
    }
  }
  return out.length ? out : [noRecords()];
}

export function hereView(descriptor, ctx) {
  const point = [descriptor.lon, descriptor.lat];
  let token = 0;
  let shownYear = null;
  const title = heading('');
  const sub = h('p', { class: 'view-sub' });
  const slots = {};
  const slot = (id, key) => {
    slots[id] = h('div', { testid: `here-${id}` }, loading());
    return section(t(key), slots[id]);
  };
  const el = h('div', { class: 'view', testid: 'here-panel' },
    title, sub,
    h('div', { class: 'actions' },
      h('button', { type: 'button', class: 'btn', testid: 'here-place', onclick: () => ctx.openPlace({ lon: point[0], lat: point[1], geo: descriptor.geo }) }, t('here.placeThroughTime'))),
    slot('rulers', 'here.rulers'),
    slot('near', 'here.near'),
    slot('lives', 'here.lives'),
    slot('region', 'here.region'),
    slot('world', 'here.world'),
    sourceFooter(ctx));

  async function render(year) {
    const mine = ++token;
    shownYear = year;
    title.textContent = t('here.title', { year: yearText(year) });
    sub.textContent = ctx.privatePoint(descriptor) ? t('place.yourLocation') : formatCoords(point, getLang());
    const put = async (id, promise) => {
      try {
        const nodes = await promise;
        if (mine === token) slots[id].replaceChildren(...[nodes].flat().filter(Boolean));
      } catch (error) {
        console.warn(error);
        if (mine === token) slots[id].replaceChildren(noRecords(t('common.failed')));
      }
    };
    const disputed = disputedAt(point);
    // No country is named for disputed land: neither here nor in the periods listed for "the area that is today".
    const country = disputed.then((d) => (d ? null : countryAt(point)));
    // In disputed land a state next door is not offered as "the nearest one".
    const ruling = disputed.then((d) => politiesAt(point, year, { nearest: !d, disputed: !!d }));
    Promise.all([disputed, country]).then(([d, c]) => {
      if (mine !== token) return;
      const where = d ? t('here.todayDisputed', { area: pick(d) }) : c ? t('here.today', { country: countryName(c) }) : null;
      if (where) sub.textContent = `${formatCoords(point, getLang())} · ${where}`;
    });
    await Promise.all([
      put('rulers', Promise.all([ruling, disputed]).then(([found, d]) => rulers(found, d, ctx))),
      put('near', widening(point, year, (i) => !LIFE_KINDS.has(i.k)).then((r) => nearby(r, ctx))),
      put('lives', widening(point, year, (i) => LIFE_KINDS.has(i.k)).then((r) => nearby(r, ctx))),
      put('region', Promise.all([country, ruling]).then(([c, found]) => region(c, year, found, ctx))),
      put('world', elsewhere(point, year).then(({ list, years }) => [
        h('p', { class: 'muted' }, t('here.worldNote', { years: formatNumber(years), year: shortYear(year) })),
        list.length ? recordList(list.sort(byYear), ctx, { distance: false }) : noRecords(),
      ])),
    ]);
    el.dataset.year = String(year);
  }

  let timer = 0;
  const ready = render(ctx.year());
  return {
    el,
    ready,
    point,
    pinVariant: 'pin-here',
    onYear(year) {
      clearTimeout(timer);
      title.textContent = t('here.title', { year: yearText(year) });
      timer = setTimeout(() => { if (year !== shownYear) render(year); }, 300);
    },
    destroy() { token++; clearTimeout(timer); },
  };
}
