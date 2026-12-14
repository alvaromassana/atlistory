// The parts of a card that depend on a year: what the data holds about a country or state then,
// who ruled where a record happened, a person's age. Only data and quotations, nothing written for it.
import { h, extLink, isQ } from '../util/dom.js';
import { t, pick, recordName, formatNumber, getLang } from '../core/i18n.js';
import { yearText, yearSpan, shortYear } from '../text/dates.js';
import { addYears, yearDiff } from '../shared.js';
import { momentOf } from '../data/moment.js';
import { politiesAt, disputedAt, byYear, elsewhere } from '../data/query.js';
import { entry as loadEntry, periods, yearPage } from '../data/atlas.js';
import { polityName } from '../data/polity-names.js';
import { loading, noRecords, recordList, quotation, summaries, imageAuthor } from './common.js';

const MAX_STATES = 6;
const MAX_WARS = 6;
const MAX_PICTURES = 4;

const quote = (wiki) => {
  const found = summaries(wiki);
  return found.main ? quotation(found.main.data, found.main.code, { max: 320 }) : null;
};

const open = (ctx, q, name, hint = {}) => (isQ(q)
  ? h('button', { type: 'button', class: 'link-btn', onclick: () => ctx.openRecord(q, { name, ...hint }) }, name)
  : name);

/** Redraws when the year on the time bar changes; `draw(year)` returns the nodes (or a promise of them). */
function followYear(el, ctx, draw) {
  let token = 0;
  let timer = 0;
  let shown = null;
  async function render(year) {
    const mine = ++token;
    shown = year;
    try {
      const nodes = await draw(year);
      if (mine !== token) return;
      el.replaceChildren(...[nodes].flat(Infinity).filter(Boolean));
    } catch (error) {
      console.warn(error);
      if (mine === token) el.replaceChildren(noRecords(t('common.failed')));
    }
    el.dataset.year = String(year);
  }
  return {
    el,
    ready: render(ctx.year()),
    onYear(year) {
      clearTimeout(timer);
      timer = setTimeout(() => { if (year !== shown) render(year); }, 300);
    },
    destroy() { token++; clearTimeout(timer); },
  };
}

function states(list, ctx) {
  const row = (s) => h('li', { 'data-q': s.q }, open(ctx, s.q, polityName(s)),
    h('span', { class: 'muted' }, ` · ${t('moment.records', { span: yearSpan(s.from ?? s.f, s.to ?? s.t) })}`));
  return h('ul', { testid: 'moment-states' },
    list.slice(0, MAX_STATES).map(row),
    list.length > MAX_STATES && h('li', { class: 'muted' }, t('moment.more', { n: formatNumber(list.length - MAX_STATES) })));
}

function wars(list, ctx) {
  const row = (w) => h('li', null,
    open(ctx, w.i, recordName(w), { year: w.y }),
    h('span', { class: 'muted' }, ` ${yearSpan(w.y, w.e)}`, w.as ? ` · ${t('moment.as', { name: polityName(w.as) })}` : ''));
  const ul = h('ul', { testid: 'moment-wars' }, list.slice(0, MAX_WARS).map(row));
  if (list.length <= MAX_WARS) return ul;
  const more = h('button', { type: 'button', class: 'btn is-small' }, t('common.showMore', { n: formatNumber(list.length - MAX_WARS) }));
  more.addEventListener('click', () => { ul.append(...list.slice(MAX_WARS).map(row)); more.remove(); });
  return h('div', null, ul, more);
}

/** Pictures of what is listed, with their authors and licences. They come with the records themselves. */
async function pictures(candidates, ctx) {
  const records = await Promise.all(candidates.map(async (c) => ({ ...c, record: await loadEntry(c.q) })));
  const used = new Set();
  const figures = [];
  for (const { q, record, hint } of records) {
    const image = record?.image;
    if (figures.length === MAX_PICTURES) break;
    // Images are self-hosted: anything that is not a file of ours is not loaded.
    if (!image?.file || !/^data\/img\/[\w.%-]+$/.test(image.file) || used.has(image.file)) continue;
    used.add(image.file);
    const name = pick(record.name) || q;
    const figure = h('figure', null,
      h('button', { type: 'button', onclick: () => ctx.openRecord(q, { name, ...hint }), 'aria-label': name },
        h('img', { src: image.file, alt: name, loading: 'lazy', decoding: 'async' })),
      h('figcaption', null, h('strong', null, name),
        h('span', null, image.author ? `${t('entry.imageBy')}: ${imageAuthor(image.author)}` : '', image.license ? ' · ' : '',
          image.license && extLink(image.licenseUrl, image.license), image.page ? ' · ' : '',
          image.page && extLink(image.page, t('entry.imagePage')))));
    figure.querySelector('img').addEventListener('error', () => figure.remove());
    figures.push(figure);
  }
  return figures.length ? [h('h4', null, t('moment.pictures')), h('div', { class: 'moment-pictures', testid: 'moment-pictures' }, figures)] : null;
}

async function ofPlace(id, name, kind, year, ctx) {
  const [m, listed, page] = await Promise.all([momentOf(id, year), kind === 'country' ? periods() : {}, kind === 'country' ? yearPage(id, year) : null]);
  const title = h('h3', { testid: 'moment-title' }, t('moment.title', { name, year: yearText(year) }));
  if (!m.own && !m.country) {
    const { from, to } = m.span;
    const target = year < from ? from : to;
    return [title,
      h('p', { testid: 'moment-absent' }, t('moment.absent', { year: yearText(year), from: yearText(from), to: yearText(to) })),
      h('button', { type: 'button', class: 'btn is-small', onclick: () => ctx.setYear(target) }, t('moment.goTo', { year: yearText(target) }))];
  }
  const current = (listed[id] || []).filter((p) => p.from <= year && (p.to ?? year) >= year).slice(0, 2);
  const events = m.events?.list || [];
  const made = m.events?.made || [];
  const lives = m.events?.lives || [];
  const records = (key, list, testid) => list.length > 0 && [
    h('h4', null, t(key, { from: shortYear(m.events.from), to: shortYear(m.events.to) })),
    // The six best known first, in the order of their years; the rest on request.
    h('div', { testid }, recordList([...list.slice(0, 6).sort(byYear), ...list.slice(6)], ctx, { size: 6, distance: false })),
  ];
  // A quotation only when one state covers most of the territory: quoting one of many would favour it.
  const main = !m.own && m.states[0]?.share >= 0.6 && m.states[0];
  const mainRecord = main?.q ? await loadEntry(main.q) : null;
  const gallery = await pictures([
    // Only records that have a picture of their own are opened to fetch it.
    ...[...events, ...made].filter((i) => i.m).slice(0, 8).map((i) => ({ q: i.i, hint: { point: i.p, year: i.y } })),
    ...m.states.slice(0, 2).filter((s) => s.q).map((s) => ({ q: s.q })),
  ], ctx);
  return [title,
    m.disputed && h('p', { class: 'muted', testid: 'disputed-note' }, t('here.disputed')),
    !m.own && !m.disputed && [
      h('h4', null, t('moment.onMap')),
      m.states.length ? states(m.states, ctx) : noRecords(t('moment.noState')),
      mainRecord && quote(mainRecord.wiki),
      h('p', { class: 'muted' }, t('moment.today', { name })),
    ],
    current.length > 0 && [h('h4', null, t('moment.period')), current.map((p) => [
      h('p', { testid: 'moment-period' }, `${pick(p.name)} (${yearSpan(p.from, p.to)})`),
      quote(p.wiki),
    ])],
    m.wars.length > 0 && [h('h4', null, t('moment.wars')), h('p', { class: 'muted' }, t('moment.warsNote')), wars(m.wars, ctx)],
    records('moment.events', events, 'moment-events'),
    records('moment.made', made, 'moment-made'),
    records('moment.lives', lives, 'moment-lives'),
    gallery,
    page && yearLinks(page, year),
    !m.wars.length && !events.length && !made.length && !lives.length && !current.length && h('p', { class: 'muted', testid: 'moment-nothing' }, t('moment.nothing'))];
}

/** Wikipedia's own page about that year in that country, in the interface language first. */
function yearLinks(page, year) {
  const order = getLang() === 'es' ? ['es', 'en'] : ['en', 'es'];
  return [h('h4', null, t('moment.readMore', { year: yearText(year) })),
    h('ul', { testid: 'moment-year-pages' }, order.filter((lang) => page[lang]).map((lang) => h('li', null,
      extLink(`https://${lang}.wikipedia.org/wiki/${encodeURIComponent(page[lang].replace(/ /g, '_'))}`, `${t(`wiki.${lang}`)}: ${page[lang]}`))))];
}

/** "France in 1939": for a country of today or a state of the border records. */
export function placeMoment(id, name, kind, ctx) {
  const el = h('section', { class: 'moment', testid: 'moment', 'aria-live': 'polite' }, loading());
  return followYear(el, ctx, (year) => ofPlace(id, name, kind, year, ctx));
}

/** For a record with its own date and position: who the map shows there then. */
export function atTheTime(record, ctx) {
  const year = record.start.y;
  const el = h('section', { class: 'moment', testid: 'at-the-time' }, loading());
  const before = addYears(year, -1);
  const key = (list) => list.map((p) => p.q || p.n).sort().join();
  const land = disputedAt(record.coords);
  const at = (y) => land.then((d) => politiesAt(record.coords, y, { nearest: !d, disputed: !!d }));
  const after = addYears(record.end?.y || year, 1);
  const ready = Promise.all([at(year), at(before), land, at(after), elsewhere(record.coords,year,3)]).then(([now, earlier, disputed, later, parallel]) => {
    const shown = (y, result) => [h('h4', null, t('moment.there', { year: yearText(y) })), result.rulers.length ? states(result.rulers, ctx) : noRecords(t(result.silenced ? 'here.disputed' : result.unreliable ? 'here.unreliable' : 'moment.noState'))];
    // Borders are recorded by whole years: a change in this year may fall before or after the record.
    const changed = key(now.rulers) !== key(earlier.rulers);
    el.replaceChildren(...[
      h('h3', null, t('moment.atTime')),
      disputed && h('p', { class: 'muted', testid: 'disputed-note' }, t('here.disputed')),
      changed && shown(before, earlier),
      shown(year, now),
      after > year && key(later.rulers) !== key(now.rulers) && shown(after, later),
      changed && h('p', { class: 'muted', testid: 'moment-whole-years' }, t('moment.wholeYears', { year: yearText(year) })),
      h('button', { type: 'button', class: 'btn is-small', testid: 'moment-here', onclick: () => ctx.openHere(record.coords, year) }, t('moment.here', { year: yearText(year) })),
      parallel.list.length > 0 && h('details', { class: 'more' },
        h('summary', null, t('here.world') + ' (±' + parallel.years + ')'), recordList(parallel.list,ctx,{distance:false})),
    ].flat().filter(Boolean));
  }).catch((error) => { console.warn(error); el.remove(); });
  return { el, ready };
}

/** For people and for places without a date of their own: the year on the time bar. */
export function yearNote(record, ctx) {
  const el = h('section', { class: 'moment is-slim', testid: 'year-note' });
  return followYear(el, ctx, (year) => {
    // No age or "not yet born" is worked out from a date known only to the century or the millennium.
    const exact = (d) => (d && !['decade','century', 'millennium'].includes(d.prec) ? d.y : undefined);
    const born = record.k === 'person' ? exact(record.start) : undefined;
    const died = record.k === 'person' ? exact(record.end) : undefined;
    let line = null;
    if (born !== undefined && year < born) line = t('moment.unborn', { year: yearText(year) });
    else if (died !== undefined && year > died) line = t('moment.dead', { year: yearText(year), died: yearText(died) });
    // Without a date of death, only a plausible life span is assumed.
    else if (born !== undefined && (died !== undefined || yearDiff(year, born) <= 100)) line = t('moment.age', { year: yearText(year), n: yearDiff(year, born) });
    return [
      line && h('p', { testid: 'moment-age' }, line),
      record.coords && h('button', { type: 'button', class: 'btn is-small', testid: 'moment-here', onclick: () => ctx.openHere(record.coords) },
        t(record.k === 'person' ? 'moment.birthplace' : 'moment.here', { year: yearText(year) })),
    ];
  });
}
