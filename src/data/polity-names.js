// Spanish names of states for the Spanish interface (data/polity_names.json, id -> name).
// Everything falls back to the English name of the border record.
import { getJson } from './fetch.js';
import { polities } from './atlas.js';
import { getLang } from '../core/i18n.js';
import { normalize } from '../shared.js';
import { plainName } from '../util/polity.js';

let names = null;
let shared = new Set(); // ids used by records with different names
let loading = null;

const core = (name) => normalize(plainName(name))
  .replace(/\b(the|of|kingdom|republic|empire|dynasty|federated|unitary state|union)\b/g, ' ')
  .replace(/\s+/g, ' ').trim();

async function load() {
  const [table, list] = await Promise.all([getJson('data/polity_names.json'), polities()]);
  const first = new Map();
  for (const p of list) {
    if (!p.q) continue;
    if (!first.has(p.q)) first.set(p.q, plainName(p.n));
    else if (first.get(p.q) !== plainName(p.n)) shared.add(p.q);
  }
  names = table || {};
}

/** Call before drawing in a language; does nothing in English. */
export function loadPolityNames(lang) {
  if (lang !== 'es') return Promise.resolve();
  loading ||= load();
  return loading;
}

/**
 * Name of a border record {q, n, w} in the current language, without the parentheses of
 * groupings. One id can stand for several differently named records ("Holy Roman Empire Minor
 * States", "Carolingian Empire"...): then the Spanish name is only given to the record named
 * like the id's main subject, so that no territory gets another one's name.
 */
export function polityName(record) {
  const own = plainName(record?.n);
  if (getLang() !== 'es' || !names || !record?.q || !names[record.q]) return own;
  if (shared.has(record.q) && core(own) !== core(record.w || '')) return own;
  // Wikidata writes many Spanish labels in lower case: here they stand as titles.
  const name = names[record.q];
  return name.charAt(0).toLocaleUpperCase('es') + name.slice(1);
}
