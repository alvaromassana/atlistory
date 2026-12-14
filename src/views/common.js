// Pieces used by several panel views.
import { h, extLink, wikidataUrl } from '../util/dom.js';
import { t, recordName, formatNumber, getLang } from '../core/i18n.js';
import { formatDate, shortYear } from '../text/dates.js';
import { kindLabel } from '../text/sentences.js';
import { kindColor } from '../map/palette.js';
import { meta } from '../data/atlas.js';
import { clean } from '../text/clean.js';

export const heading = (text) => h('h2', { tabindex: '-1' }, text);
export const loading = () => h('p', { class: 'loading-line' }, t('common.loading'));
export const noRecords = (text = t('common.noRecords')) => h('p', { class: 'empty', testid: 'no-records' }, text);

export function section(title, ...children) {
  return h('section', { class: 'section' }, h('h3', null, title), ...children);
}

function dot(kind) {
  const el = h('span', { class: 'rec-dot', 'aria-hidden': 'true' });
  el.style.background = kindColor(kind);
  return el;
}

export function recordRow(item, ctx, { distance = true, year = true } = {}) {
  const name = recordName(item);
  const km = distance && Number.isFinite(item.d) ? t('common.km', { n: formatNumber(Math.round(item.d)) }) : null;
  const source = wikidataUrl(item.i);
  const at = Array.isArray(item.p) ? { 'data-lon': item.p[0], 'data-lat': item.p[1] } : null;
  return h('li', at,
    h('span', { class: 'rec-year' }, year ? (item.prec ? formatDate(item) : shortYear(item.y)) : ''),
    h('div', { class: 'rec-name' },
      h('button', { type: 'button', class: 'link-btn', onclick: () => ctx.openRecord(item.i, { name, point: item.p, year: item.y }) }, name),
      h('div', { class: 'rec-meta' },
        h('span', null, dot(item.k), kindLabel(item.k)),
        km && h('span', null, km),
        source && extLink(source, t('common.source'), { 'aria-label': t('common.sourceFor', { name }) }))));
}

/** A list that shows the first `size` records and offers the rest. */
export function recordList(items, ctx, { size = 8, ...options } = {}) {
  const list = h('ul', { class: 'records' }, items.slice(0, size).map((i) => recordRow(i, ctx, options)));
  if (items.length <= size) return list;
  let shown = size;
  const more = h('button', { type: 'button', class: 'btn is-small', testid: 'show-more' }, t('common.showMore', { n: formatNumber(items.length - size) }));
  more.addEventListener('click', () => {
    list.append(...items.slice(shown, shown + 60).map((i) => recordRow(i, ctx, options)));
    shown += 60;
    if (shown >= items.length) more.remove();
    else more.textContent = t('common.showMore', { n: formatNumber(items.length - shown) });
  });
  return h('div', null, list, more);
}

/** The data sources of the whole atlas, with their licences. */
export function sourceFooter(ctx) {
  const footer = h('p', { class: 'source-footer' });
  meta().then((m) => {
    const sources = m?.sources || [];
    if (sources.length) {
      footer.append(t('common.dataSources'), ' ');
      sources.forEach((s, i) => footer.append(i ? ' · ' : '', extLink(s.url, s.name)));
      footer.append('. ');
    }
    footer.append(h('button', { type: 'button', class: 'link-btn', onclick: () => ctx.openPage('sources') }, t('menu.sources')));
  });
  return footer;
}

const SITES = { en: 'wiki.en', simple: 'wiki.simple', es: 'wiki.es' };

/** Link to the exact revision that was quoted. */
export function permalink(wiki) {
  if (!wiki?.url) return null;
  if (/[?&]oldid=/.test(wiki.url) || !wiki.revid) return wiki.url;
  try {
    const { origin } = new URL(wiki.url);
    return `${origin}/w/index.php?title=${encodeURIComponent(String(wiki.title).replace(/ /g, '_'))}&oldid=${Number(wiki.revid)}`;
  } catch { return wiki.url; }
}

/** Commons sometimes repeats the credit ("Unknown authorUnknown author"). */
export const imageAuthor = (author) => String(author).replace(/^(.{3,}?)\s*\1$/, '$1');

export function shorten(text, max) {
  if (!text || text.length <= max) return text || '';
  const cut = text.slice(0, max);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('。'));
  return `${end > max * 0.5 ? cut.slice(0, end + 1) : cut.slice(0, cut.lastIndexOf(' '))} […]`;
}

/** Text quoted from Wikipedia, always with its origin, licence and permalink. */
export function quotation(wiki, code, { max } = {}) {
  const plain = clean(wiki.extract);
  const text = max ? shorten(plain, max) : plain;
  const lang = code === 'es' ? 'es' : 'en';
  return [
    h('blockquote', { class: 'quote', lang, cite: permalink(wiki) || false }, String(text).split(/\n+/).map((p) => h('p', null, p))),
    h('p', { class: 'quote-credit' },
      t('wiki.quoted', { site: t(SITES[code] || 'wiki.en'), title: wiki.title }), ' ',
      extLink('https://creativecommons.org/licenses/by-sa/4.0/', 'CC BY-SA 4.0'), ' · ',
      extLink(permalink(wiki), t(wiki.revid || /[?&]oldid=/.test(wiki.url) ? 'wiki.permalink' : 'wiki.current')),
      plain !== wiki.extract && ` · ${t('wiki.trimmed')}`),
  ];
}

/** Which Wikipedia summaries to show first in the current language. */
export function summaries(wiki) {
  const w = wiki || {};
  const own = getLang() === 'es' && w.es?.extract ? { code: 'es', data: w.es } : null;
  const simple = w.simple?.extract ? { code: 'simple', data: w.simple } : null;
  const english = w.en?.extract ? { code: 'en', data: w.en } : null;
  if (getLang() === 'es') return { main: own || english || simple, simple: own ? simple : null, lead: own ? null : (simple ? english : null) };
  // As in Spanish, an article in the other language is better than "no records" (the credit says which).
  const spanish = w.es?.extract ? { code: 'es', data: w.es } : null;
  return { main: simple || english || spanish, simple: null, lead: simple ? english : null };
}
