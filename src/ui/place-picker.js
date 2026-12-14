// Finding a town or city by name.
import { h, debounce } from '../util/dom.js';
import { t, recordName } from '../core/i18n.js';
import { shard } from '../data/atlas.js';
import { words, normalize } from '../shared.js';

/** True when every word typed starts some word of one of the names. */
export function matches(queryWords, ...names) {
  const own = names.filter(Boolean).flatMap((name) => words(name));
  return queryWords.every((q) => own.some((w) => w.startsWith(q)));
}

/** How well known (Wikipedia languages) a record must be to rank by any word of its name, as people are asked for. */
const WELL_KNOWN = 100;

/**
 * 2: the name asked for, or a well-known record carrying every word asked ("Washington" is first George);
 * 1: a name that starts with it. Within a rank the best known comes first.
 */
export function rankOf(text, names, r = 0) {
  const wanted = normalize(text).trim();
  const own = names.filter(Boolean).map(normalize);
  if (own.includes(wanted)) return 2;
  const known = r >= WELL_KNOWN;
  if (known && words(text).every((q) => own.some((n) => words(n).includes(q)))) return 2;
  return own.some((n) => n.startsWith(wanted)) ? (known ? 2 : 1) : 0;
}

/** Records of the search shards that match the text, best first. */
export async function findRecords(kind, text, limit = 8) {
  const query = words(text);
  if (!query.length) return [];
  const longest = [...query].sort((a, b) => b.length - a.length)[0];
  const list = await shard(kind, longest);
  const score = (r) => rankOf(text, [r.n, r.ns, r.a, ...(r.al || [])], r.r);
  return list.filter((r) => matches(query, r.n, r.ns) || (r.a && matches(query, r.a)) || (r.al || []).some((x) => matches(query, x)))
    .sort((a, b) => score(b) - score(a) || (b.r || 0) - (a.r || 0))
    .slice(0, limit);
}

export function placePicker({ onPick }) {
  const input = h('input', { type: 'search', class: 'text-input', autocomplete: 'off', maxlength: 80, placeholder: t('place.placeholder'), testid: 'place-input' });
  const list = h('ul', { class: 'suggestions', hidden: true, testid: 'place-suggestions' });
  const note = h('p', { class: 'muted', 'aria-live': 'polite' });
  let token = 0;
  let results = [];
  async function lookup(enter = false) {
    const mine = ++token;
    const text = input.value;
    let found;
    try { found = await findRecords('places', text); }
    catch {
      if (mine === token) note.replaceChildren(h('button', { type: 'button', class: 'btn', onclick: () => lookup() }, t('data.retry')));
      return;
    }
    if (mine !== token || !input.isConnected) return;
    results = found;
    if (enter && results[0]) return choose(results[0]);
    list.replaceChildren(...results.map((place) => h('li', null, h('button', { type: 'button', onclick: () => choose(place) },
      recordName(place), place.c && h('small', null, place.c)))));
    list.hidden = !results.length;
    note.textContent = !results.length && words(text).length ? t('place.none') : '';
  }
  const search = debounce(lookup, 150);
  function reset() {
    token++;
    search.cancel();
    list.hidden = true;
    results = [];
    note.textContent = '';
  }
  function choose(place) {
    reset();
    input.value = recordName(place);
    onPick(place);
  }
  input.addEventListener('input', () => { reset(); search(); });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') reset();
    if (event.key === 'Enter' && !event.isComposing) {
      event.preventDefault();
      search.cancel();
      if (results[0]) choose(results[0]); else lookup(true);
    }
  });
  return h('div', null, h('label', { class: 'field' }, h('span', null, t('place.label')), input), list, note);
}
