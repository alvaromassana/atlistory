// One search box for events, states, people and places (and years).
import { h, debounce } from '../util/dom.js';
import { icon } from '../util/icons.js';
import { t, recordName, getLang } from '../core/i18n.js';
import { words } from '../shared.js';
import { requiredList } from '../data/fetch.js';
import { findRecords, matches, rankOf } from './place-picker.js';
import { isGrouping } from '../util/polity.js';
import { polityName, loadPolityNames } from '../data/polity-names.js';
import { parseYear, formatDate, yearText, shortYear, yearSpan } from '../text/dates.js';
import { kindLabel } from '../text/sentences.js';

async function find(text) {
  const out = [];
  const year = /^\s*-?\d|^\s*(ad|ce)\s*\d/i.test(text) ? parseYear(text) : null;
  if (year) out.push({ type: 'year', year: year.year, name: t('search.goToYear', { year: yearText(year.year) }), meta: '' });
  const query = words(text);
  if (!query.length) return out;
  const [records, states, places] = await Promise.all([findRecords('search', text, 10), requiredList('data/polities.json'), findRecords('places', text, 6), loadPolityNames(getLang())]);
  // States show the years of their border records.
  const stateYears = (q) => {
    const own = states.filter((p) => p.q === q);
    return own.length ? yearSpan(Math.min(...own.map((p) => p.from)), Math.max(...own.map((p) => p.to))) : '';
  };
  const found = records.map((r) => ({
    type: 'record', q: r.q, k: r.k, y: r.y, p: r.p, name: recordName(r), short: r.a, al: r.al, r: r.r || 0,
    meta: [r.k === 'polity' && !stateYears(r.q) ? t('kind.group') : kindLabel(r.k), r.k === 'polity' ? stateYears(r.q) : Number.isFinite(r.y) ? (r.prec ? formatDate(r) : shortYear(r.y)) : ''].filter(Boolean).join(' · '),
  }));
  const seen = new Set(found.map((f) => f.q).filter(Boolean));
  // A state and its grouping share an id: the state comes first and stands for both.
  for (const p of [...states].sort((a, b) => isGrouping(a) - isGrouping(b))) {
    const name = polityName(p);
    if ((p.q && seen.has(p.q)) || !matches(query, p.n, name)) continue;
    if (p.q) seen.add(p.q);
    const kind = t(isGrouping(p) ? 'kind.grouping' : 'kind.polity');
    found.push({ type: 'polity', q: p.q, name, from: p.from, to: p.to, p: p.lp, r: 0, meta: `${kind} · ${yearSpan(p.from, p.to)}` });
  }
  for (const p of places) {
    found.push({ type: 'place', place: p, name: recordName(p), r: p.r || 0, meta: [t('kind.place'), p.c].filter(Boolean).join(' · ') });
  }
  // "Washington" or "Napoleón" mean the person before they mean a town of that name.
  const rank = (x) => rankOf(text, [x.name, x.short, ...(x.al || [])], x.r);
  found.sort((a, b) => rank(b) - rank(a) || b.r - a.r);
  return [...out, ...found.slice(0, 14)];
}

// What pointing at a result marks on the map: states by id, places and events by position.
function spot(r) {
  if (r.type === 'year' || r.k === 'person') return {};
  if (r.type === 'polity' || r.k === 'polity' || r.k === 'country') return { 'data-q': r.q };
  const p = r.p || r.place?.p;
  return p ? { 'data-lon': p[0], 'data-lat': p[1] } : { 'data-q': r.q };
}

export function searchBox({ onSelect }) {
  const input = h('input', {
    type: 'search', id: 'search-input', testid: 'search-input', autocomplete: 'off', spellcheck: 'false', maxlength: 80,
    role: 'combobox', 'aria-expanded': 'false', 'aria-controls': 'search-results', 'aria-autocomplete': 'list', enterkeyhint: 'search',
  });
  const clearButton = h('button', { type: 'button', class: 'search-clear', hidden: true }, icon('close'));
  const list = h('ul', { id: 'search-results', testid: 'search-results', role: 'listbox', hidden: true });
  const el = h('div', { class: 'search', role: 'search' }, h('label', { class: 'search-field' }, icon('search'), input, clearButton), list);
  let results = [];
  let active = -1;
  let token = 0;

  function close() {
    token++;
    run.cancel();
    results = [];
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    active = -1;
  }

  function choose(result) {
    input.value = '';
    clearButton.hidden = true;
    close();
    input.blur();
    onSelect(result);
  }

  function highlight(index) {
    active = (index + results.length) % results.length;
    [...list.children].forEach((li, i) => li.setAttribute('aria-selected', String(i === active)));
    const option = list.children[active];
    input.setAttribute('aria-activedescendant', option.id);
    option.scrollIntoView({ block: 'nearest' });
  }

  function paint() {
    list.replaceChildren(...(results.length
      ? results.map((r, i) => h('li', { class: 'search-option', role: 'option', id: `search-option-${i}`, 'aria-selected': 'false', onclick: () => choose(r), onpointerdown: (e) => e.preventDefault(), ...spot(r) },
        h('span', { class: 'search-option-name' }, r.name), h('span', { class: 'search-option-meta' }, r.meta)))
      : [h('li', { class: 'search-empty', role: 'presentation' }, t('search.none'))]));
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    active = -1;
  }

  async function lookup(enter = false) {
    const mine = ++token;
    const text = input.value.trim();
    if (text.length < 2 && !/^\d$/.test(text)) return close();
    let found;
    try { found = await find(text); }
    catch {
      if (mine !== token) return;
      list.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      list.replaceChildren(h('li', { class: 'search-empty', role: 'option', onpointerdown: e => e.preventDefault(), onclick: () => lookup() }, t('data.retry')));
      return;
    }
    if (mine !== token) return;
    if (enter && found.length) return choose(found[0]);
    results = found;
    paint();
  }
  const run = debounce(lookup, 160);

  input.addEventListener('input', () => { close(); clearButton.hidden = !input.value; run(); });
  input.addEventListener('focus', () => { if (input.value.trim().length >= 2) run(); });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' && results.length) { event.preventDefault(); if (list.hidden) paint(); highlight(active + 1); }
    else if (event.key === 'ArrowUp' && results.length) { event.preventDefault(); highlight(active < 0 ? results.length - 1 : active - 1); }
    else if (event.key === 'Enter') { event.preventDefault(); if (!list.hidden && results.length) choose(results[Math.max(0, active)]); else if (!event.isComposing) { run.cancel(); lookup(true); } }
    else if (event.key === 'Escape') { event.stopPropagation(); if (!list.hidden) close(); else { close(); input.value = ''; clearButton.hidden = true; input.blur(); } }
  });
  clearButton.addEventListener('click', (event) => { event.preventDefault(); input.value = ''; clearButton.hidden = true; close(); input.focus(); });
  document.addEventListener('pointerdown', (event) => { if (!el.contains(event.target)) close(); });
  el.addEventListener('focusout', (event) => { if (!el.contains(event.relatedTarget)) setTimeout(() => { if (!el.contains(document.activeElement)) close(); }, 120); });

  function render() {
    input.placeholder = t('search.placeholder');
    input.setAttribute('aria-label', t('search.label'));
    clearButton.setAttribute('aria-label', t('search.clear'));
    list.setAttribute('aria-label', t('search.label'));
    results = [];
    close();
  }

  return { el, render, close, focus: () => input.focus() };
}
