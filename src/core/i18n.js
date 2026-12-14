// Interface strings (web/i18n/{lang}.json) and picking the right name from data.
export const LANGS = ['en', 'es'];
const dictionaries = {};
let lang = 'en';

async function load(code) {
  try {
    const response = await fetch(`/i18n/${code}.json`);
    return response.ok ? await response.json() : {};
  } catch { return {}; }
}

export async function loadLanguage(code) {
  const wanted = LANGS.includes(code) ? code : 'en';
  dictionaries.en ||= await load('en');
  dictionaries[wanted] ||= await load(wanted);
  lang = wanted;
  document.documentElement.lang = wanted;
}

export const getLang = () => lang;
export const locale = () => (lang === 'es' ? 'es-ES' : 'en-GB');

export function t(key, vars) {
  let text = dictionaries[lang]?.[key] ?? dictionaries.en?.[key] ?? key;
  if (vars) text = text.replace(/\{(\w+)\}/g, (m, name) => (name in vars ? String(vars[name]) : m));
  return text;
}

export const has = (key) => dictionaries[lang]?.[key] !== undefined || dictionaries.en?.[key] !== undefined;

export const formatNumber = (n) => new Intl.NumberFormat(locale()).format(n);

/** Name from a {en, es} object, or a plain string. */
export function pick(names) {
  if (!names) return '';
  if (typeof names === 'string') return names;
  return names[lang] || names.en || Object.values(names)[0] || '';
}

/** Name of a record that uses {n: English, ns: Spanish}. */
export const recordName = (r) => (lang === 'es' && r.ns) || r.n || r.q || r.i || '';
