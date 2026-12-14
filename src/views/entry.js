// The page of one record: war, battle, treaty, state, person, place or event.
import { h, extLink, wikidataUrl, isQ } from '../util/dom.js';
import { icon } from '../util/icons.js';
import { t, pick, has, getLang } from '../core/i18n.js';
import { MIN_YEAR } from '../shared.js';
import { formatDate, formatSpan, yearSpan, shortYear } from '../text/dates.js';
import { entrySentence, kindLabel } from '../text/sentences.js';
import { citation, CITE_FORMATS } from '../text/cite.js';
import { entry as loadEntry, curated as loadCurated, appearsIn } from '../data/atlas.js';
import { polityName } from '../data/polity-names.js';
import { inShort, spokenShort } from './in-short.js';
import { placeMoment, atTheTime, yearNote } from './moment.js';
import { placeKind } from '../data/moment.js';
import { clean } from '../text/clean.js';
import { polityByQ } from '../data/query.js';
import { copyText, shareLink, reportHref } from '../ui/share.js';
import { speak, stopSpeaking, canSpeak } from '../ui/speech.js';
import { heading, loading, noRecords, section, quotation, summaries, permalink, imageAuthor, recordList } from './common.js';

const person = (list, ctx) => h('ul', null, list.map((p) => h('li', { 'data-q': isQ(p.q) && !p.none ? p.q : null },
  isQ(p.q) && !p.none ? h('button', { type: 'button', class: 'link-btn', onclick: () => ctx.openRecord(p.q, { name: pick(p.name) }) }, pick(p.name) || p.q) : pick(p.name),
  p.y !== undefined && p.y !== null ? ` (${shortYear(p.y)})` : '')));

/** How precisely the source knows the date (or each end of a span, when they differ). */
function precisionNote({ start, end }) {
  const known = (date) => (date?.prec && has(`precision.${date.prec}`) ? t(`precision.${date.prec}`) : '');
  const first = known(start);
  const last = known(end);
  if (first && last && first !== last) return t('entry.precisionSpan', { start: first, end: last });
  return first || last;
}

function facts(record, polity, ctx, kind) {
  const rows = [];
  const row = (label, value, at) => rows.push(h('dt', null, label), h('dd', at, value));
  // What hovering a place row marks: the record's own position when it has one, else the place itself.
  const spot = (place, coords) => ({ 'data-q': isQ(place.q) ? place.q : null, 'data-lon': coords?.[0], 'data-lat': coords?.[1] });
  const placeLink = (place) => {
    const name = pick(place.name);
    return isQ(place.q) ? extLink(wikidataUrl(place.q), name) : name;
  };
  if (record.k === 'person') {
    // For a person, `place` is where they were born and `deathPlace` where they died.
    if (record.start) row(t('entry.born'), formatDate(record.start));
    if (record.place?.name) row(t('entry.birthPlace'), placeLink(record.place), spot(record.place, record.coords));
    if (record.end) row(t('entry.died'), formatDate(record.end));
    if (record.deathPlace?.name) row(t('entry.deathPlace'), placeLink(record.deathPlace), spot(record.deathPlace, record.deathCoords));
  } else if (!(record.k === 'polity' && polity) && kind !== 'country') {
    const date = formatSpan(record.start, record.end);
    const precision = precisionNote(record);
    if (date) row(t('entry.date'), [date, precision && h('span', { class: 'muted' }, ` (${precision})`)]);
  }
  if (polity) row(t('entry.borderRecords'), yearSpan(polity.from, polity.to));
  if (record.k !== 'person' && kind !== 'country' && record.place?.name) row(t('entry.place'), placeLink(record.place), spot(record.place, record.coords));
  const who = { invention: 'entry.credited', work: 'entry.authors', organisation: 'entry.founders', party: 'entry.founders', monument: 'entry.founders', community: 'entry.founders' }[record.k] || 'entry.participants';
  if (record.commanders?.length) row(t('entry.commanders'), person(record.commanders, ctx));
  if (record.participants?.length && !record.sides?.length) row(t(who), person(record.participants, ctx));
  if (record.partOf?.length) row(t('entry.partOf'), person(record.partOf, ctx));
  if (record.parts?.length) {
    const parts = [...record.parts].sort((a, b) => (a.y ?? 0) - (b.y ?? 0));
    row(t('entry.parts'), parts.length > 12
      ? h('details', null, h('summary', null, t('entry.partsCount', { n: parts.length })), person(parts, ctx))
      : person(parts, ctx));
  }
  if (record.follows?.length) row(t('entry.follows'), person(record.follows, ctx));
  if (record.followedBy?.length) row(t('entry.followedBy'), person(record.followedBy, ctx));
  return rows.length ? h('dl', { class: 'facts' }, rows) : null;
}

function sides(record, ctx) {
  if (!record.sides?.length) return null;
  const source = record.sidesSource;
  const seen = record.sides.flatMap((side) => [...new Set(side.map((p) => p.q))]);
  const bothSides = seen.length !== new Set(seen).size;
  return section(t('entry.sides'),
    record.sidesNote && h('p', { class: 'muted' }, pick(record.sidesNote)),
    bothSides && h('p', { class: 'muted', testid: 'sides-both' }, t('entry.sidesBoth')),
    h('div', { class: 'sides', testid: 'entry-sides' }, record.sides.map((side, i) => h('div', { class: 'side' }, h('h4', null, t('entry.side', { n: i + 1 })), person(side, ctx)))),
    source && h('p', { class: 'quote-credit' }, t('entry.sidesSource', { title: source.title }), ' ', extLink(permalink(source), t(source.revid || /[?&]oldid=/.test(source.url) ? 'wiki.permalink' : 'wiki.current'))));
}

export function picture(record) {
  const image = record.image;
  // Images are self-hosted: anything that is not a file of ours is not loaded.
  if (!image?.file || !/^data\/img\/[\w.%-]+$/.test(image.file)) return null;
  const figure = h('figure', { class: 'entry-image' },
    h('img', { src: image.file, alt: pick(record.name), loading: 'lazy', decoding: 'async' }),
    h('figcaption', null,
      image.author ? `${t('entry.imageBy')}: ${imageAuthor(image.author)}` : '', image.license ? ' · ' : '',
      image.license && extLink(image.licenseUrl, image.license), image.page ? ' · ' : '',
      image.page && extLink(image.page, t('entry.imagePage'))));
  figure.querySelector('img').addEventListener('error', () => figure.remove());
  return figure;
}

/** A video is not played here: the card links to its page on Wikimedia Commons, with author and licence. */
function video(record) {
  const v = record.video;
  if (!v?.page) return null;
  return section(t('entry.video'),
    h('p', { testid: 'entry-video' }, extLink(v.page, t('entry.videoOn'))),
    h('p', { class: 'quote-credit' }, v.author ? `${imageAuthor(v.author)} · ` : '', v.licenseUrl ? extLink(v.licenseUrl, v.license) : v.license));
}

/** Other records that name this one as taking part, author, founder or discoverer. Filled in when read. */
function appears(id, ctx) {
  const box = h('div', { testid: 'entry-appears' });
  appearsIn(id).then((list) => {
    if (!list.length) return;
    box.replaceChildren(section(t('entry.appears'), recordList(list, ctx, { size: 8, distance: false })));
  }).catch((error) => console.warn(error));
  return box;
}

function citeBox(id, record, ctx) {
  const area = h('textarea', { readonly: true, 'aria-label': t('cite.label'), testid: 'cite-text' });
  let format = CITE_FORMATS[0];
  const tabs = CITE_FORMATS.map((name) => h('button', {
    type: 'button', class: 'btn is-small', 'aria-pressed': String(name === format),
    onclick: () => { format = name; paint(); },
  }, name));
  function paint() {
    tabs.forEach((b) => b.setAttribute('aria-pressed', String(b.textContent === format)));
    area.value = citation(format, { title: pick(record.name), url: ctx.shareUrl({ view: { type: 'entry', id } }), id });
  }
  paint();
  const box = h('div', { class: 'cite-box', hidden: true, testid: 'cite-box' },
    h('div', { class: 'cite-tabs', role: 'group', 'aria-label': t('cite.format') }, tabs), area,
    h('button', { type: 'button', class: 'btn is-small', onclick: () => { paint(); copyText(area.value, t('cite.copied')); } }, t('cite.copy')));
  box.refresh = paint;
  return box;
}

/**
 * A block of the card as it is on screen, in reading order: headings, notes, quotations and list rows.
 * Buttons that act, links to sources, credits, pictures and the list of other pages are not read.
 */
function onScreen(block) {
  const to = getLang() === 'es' ? ' a ' : ' to ';
  const words = (node) => {
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const bits = [];
    while (walker.nextNode()) {
      const text = walker.currentNode.textContent.replace(/^[\s·]+|[\s·]+$/g, '');
      if (text && !walker.currentNode.parentElement.closest('a, button.btn')) bits.push(text.replace(/\s*–\s*/g, to));
    }
    const line = bits.join(', ');
    return !line || /[.!?:…]$/.test(line) ? line : `${line}.`;
  };
  const parts = [];
  for (const node of block.querySelectorAll('h3, h4, p, li, blockquote')) {
    if (node.closest('figure, .quote-credit, [data-testid="moment-year-pages"]') || node.parentElement.closest('blockquote')) continue;
    // A heading over pictures or over links has nothing to be read under it.
    if (node.tagName === 'H4' && node.nextElementSibling?.matches('.moment-pictures, [data-testid="moment-year-pages"]')) continue;
    if (node.tagName === 'BLOCKQUOTE') parts.push({ text: t('entry.fromWikipedia') }, { text: node.textContent, lang: node.lang || undefined });
    else parts.push({ text: words(node) });
  }
  return parts;
}

/** What "read aloud" says: the card from the top down, leaving out what is folded away. */
function spoken(record, polity, curated, name, kind, { moment, history }) {
  const found = summaries(record.wiki);
  const parts = [{ text: `${name}.` }, ...spokenShort(curated), { text: kind === 'country' ? '' : entrySentence(record, { polity }) }];
  if (record.open) parts.push({ text: t('entry.open') });
  if (moment) parts.push(...onScreen(moment));
  if (found.main && (!history || history.open)) {
    parts.push({ text: t('entry.fromWikipedia') });
    parts.push({ text: clean(found.main.data.extract), lang: found.main.code === 'es' ? 'es' : 'en' });
  }
  return parts;
}

// One main action with its name; the others are icons. The name shows on hover or focus,
// and under the icon on touch screens, where there is no hover.
function actions(id, record, polity, ctx, cite, listenTo) {
  const url = () => ctx.shareUrl({ view: { type: 'entry', id } });
  const face = (name, short) => [icon(name), h('span', { class: 'short', 'aria-hidden': 'true' }, short)];
  const named = (label) => ({ class: 'btn is-icon', 'aria-label': label, 'data-tip': label });
  const button = (name, label, short, onclick, testid, extra = {}) => h('button', { type: 'button', ...named(label), onclick, testid, ...extra }, face(name, short));
  let speaking = false;
  const listen = button('sound', t('action.readAloud'), t('action.short.listen'), () => {
    if (speaking) return stopSpeaking();
    speaking = speak(listenTo(), () => { speaking = false; paint(); });
    paint();
  }, 'action-read');
  function paint() {
    const label = t(speaking ? 'action.stop' : 'action.readAloud');
    listen.replaceChildren(...face(speaking ? 'stop' : 'sound', t(speaking ? 'action.stop' : 'action.short.listen')));
    listen.setAttribute('aria-label', label);
    listen.setAttribute('data-tip', label);
    listen.setAttribute('aria-pressed', String(speaking));
  }
  return h('div', { class: 'actions' },
    !(record.start?.y < MIN_YEAR && (record.end?.y ?? record.start.y) < MIN_YEAR) && (record.coords || polity?.lp) && h('button', { type: 'button', class: 'btn is-primary is-main', testid: 'action-map', onclick: () => ctx.showOnMap(id, record, polity) }, icon('map'), h('span', null, t('action.showOnMap'))),
    canSpeak() && listen,
    button('cite', t('action.cite'), t('action.cite'), (e) => {
      cite.refresh();
      cite.hidden = !cite.hidden;
      e.currentTarget.setAttribute('aria-expanded', String(!cite.hidden));
      if (!cite.hidden) cite.scrollIntoView({ block: 'nearest' });
    }, 'action-cite', { 'aria-expanded': 'false' }),
    button('share', t('action.share'), t('action.share'), () => shareLink(url(), pick(record.name)), 'action-share'),
    h('a', { ...named(t('action.report')), href: reportHref(url(), `${pick(record.name)} (${id})`), testid: 'action-report' }, face('flag', t('action.short.report'))));
}

/** A state without a Spanish name of its own takes the one used on the map. */
function titleOf(id, record, polity) {
  if (record.k !== 'polity' || record.name?.[getLang()]) return pick(record.name) || id;
  return polity ? polityName(polity) : pick(record.name) || id;
}

/** Events that have a date and a place of their own. */
const HAPPENINGS = new Set(['war', 'battle', 'siege', 'treaty', 'revolt', 'disaster', 'epidemic', 'voyage', 'event', 'union', 'invention', 'work']);

function momentFor(id, record, kind, name, ctx) {
  if (kind) return placeMoment(id, name, kind, ctx);
  // For an open conflict not even "who the map had there" is said: only dates, place and sources.
  if (record.open) return null;
  if (HAPPENINGS.has(record.k)) return record.coords && Number.isFinite(record.start?.y) ? atTheTime(record, ctx) : null;
  return record.k === 'person' || record.coords ? yearNote(record, ctx) : null;
}

function kindName(record, kind) {
  if (kind === 'country') return t('kind.country');
  if (kind === 'state') return t('kind.polity');
  // Parties, orders and armed groups are filed with the states in the data: say no more than that.
  return record.k === 'polity' ? t('kind.group') : kindLabel(record.k);
}

function body(id, record, polity, ctx, curated, kind) {
  const found = summaries(record.wiki);
  const cite = citeBox(id, record, ctx);
  const name = titleOf(id, record, polity);
  const title = (code) => t(code === 'simple' ? 'entry.simple' : 'entry.learnMore');
  const more = (item) => h('details', { class: 'more', testid: `summary-${item.code}` },
    h('summary', null, title(item.code)), quotation(item.data, item.code));
  const moment = record.start?.y < MIN_YEAR && (record.end?.y ?? record.start.y) < MIN_YEAR
    ? null : momentFor(id, record, kind, name, ctx);
  const general = [
    picture(record),
    sides(record, ctx),
    facts(record, polity, ctx, kind),
    video(record),
    // Countries and states are named by too much to list; their year block does that job. Nor is there a
    // list for a people or a religion: a row of raids and wars under its name would read as a charge.
    !kind && record.k !== 'community' && appears(id, ctx),
    // Nothing is quoted about an open conflict: the note above says why, the sources below say the rest.
    found.main
      ? section(title(found.main.code), h('div', { testid: `summary-${found.main.code}` }, quotation(found.main.data, found.main.code)))
      : !record.open && !record.facts && section(t('entry.summary'), noRecords()),
    found.simple && more(found.simple),
    found.lead && more(found.lead),
    section(t('entry.sources'),
      record.sources?.length
        ? h('ul', { class: 'source-list', testid: 'entry-sources' }, record.sources.map((s) => h('li', null, extLink(s.url, s.name), s.license ? ` · ${s.license}` : '')))
        : noRecords()),
  ];
  // A country or state shows the year on the time bar first; its whole history folds below.
  const history = kind && h('details', { class: 'history', testid: 'entry-history' },
    h('summary', null, t('moment.history', { name })), general.filter(Boolean));
  const nodes = [
    h('span', { class: 'kind-chip' }, kindName(record, kind)),
    heading(name),
    record.start?.y < MIN_YEAR && h('p', { class: 'muted', testid: 'before-map' }, t('entry.beforeMap')),
    inShort(curated),
    kind !== 'country' && h('p', { class: 'sentence', testid: 'entry-sentence' }, entrySentence(record, { polity })),
    record.open && h('p', { class: 'muted', testid: 'open-note' }, t('entry.open')),
    !record.open && record.facts && h('p', { class: 'muted', testid: record.pending ? 'pending-note' : 'facts-note' }, t(record.pending ? 'entry.pending' : 'entry.factsOnly')),
    record.dateNote && h('p', { class: 'muted', testid: 'date-note' }, t({ order: 'entry.dateOrder', doubt: 'entry.dateDoubt', withheld: 'entry.dateWithheld' }[record.dateNote] || 'entry.dateConflict')),
    // The name of a mass crime is the one the sources use; how it is described, and by whom, is in them.
    /genocide|massacre|ethnic cleansing|genocidio|masacre|limpieza étnica/i.test(`${record.name?.en || ''} ${record.name?.es || ''}`) && h('p', { class: 'muted', testid: 'name-note' }, t('entry.nameNote')),
    actions(id, record, polity, ctx, cite, () => spoken(record, polity, curated, name, kind, { moment: moment?.el, history })),
    cite,
    moment?.el,
    ...(history ? [history] : general),
  ];
  return { nodes: nodes.filter(Boolean), moment, cite };
}

export function entryView(descriptor, ctx) {
  const id = descriptor.id;
  const el = h('article', { class: 'view', testid: 'entry', 'data-id': id }, loading());
  let moment = null;
  let gone = false;
  const view = {
    el,
    point: descriptor.point || null,
    data: null,
    onYear(year) { view.refreshLinks?.(); moment?.onYear?.(year); },
    destroy() { gone = true; moment?.destroy?.(); stopSpeaking(); },
  };
  view.ready = (async () => {
    const [record, curated] = await Promise.all([loadEntry(id), loadCurated(id)]);
    if (gone) return null;
    if (!record) {
      el.replaceChildren(
        heading(descriptor.name || id),
        noRecords(t('entry.missing')),
        h('p', null, extLink(wikidataUrl(id), t('entry.seeWikidata'))));
      return null;
    }
    // A people, a religion, a party or an organisation keeps its own kind of card, even where a border map
    // writes its name: the Chinese Communist Party is not a "State".
    const [polity, kind] = await Promise.all([polityByQ(id), ['community', 'party', 'organisation'].includes(record.k) ? null : placeKind(id)]);
    if (gone) return null;
    const made = body(id, record, polity, ctx, curated, kind);
    moment = made.moment;
    if (descriptor.from?.total) made.nodes.unshift(h('button', { type: 'button', class: 'link-btn', testid: 'back-story', onclick: ctx.back },
      t('story.back', { n: descriptor.from.step + 1, total: descriptor.from.total })));
    el.replaceChildren(...made.nodes);
    view.refreshLinks = () => {
      made.cite.refresh();
      el.querySelector('[data-testid="action-report"]').href = reportHref(ctx.shareUrl(), pick(record.name) + ' (' + id + ')');
    };
    await moment?.ready;
    // With nothing to say about this year, the history is what there is to read.
    if (el.querySelector('[data-testid="moment-absent"]')) el.querySelector('details.history').open = true;
    el.dataset.loaded = 'true';
    view.data = { record, polity, kind };
    return view.data;
  })();
  return view;
}
