// Dates with their precision, and reading the year the person types.
import { formatYear, MIN_YEAR, MAX_YEAR } from '../shared.js';
import { getLang, locale } from '../core/i18n.js';

const ROMAN = [['X', 10], ['IX', 9], ['V', 5], ['IV', 4], ['I', 1]];
function roman(n) {
  let out = '';
  for (const [s, v] of [['XL', 40], ...ROMAN]) while (n >= v) { out += s; n -= v; }
  return out;
}

const ordinal = (n) => {
  const rest = n % 100;
  const suffix = rest >= 11 && rest <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th';
  return `${n}${suffix}`;
};

const monthName = (m) => new Intl.DateTimeFormat(locale(), { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, m - 1, 15)));

const eraSuffix = (year) => (year < 0 ? (getLang() === 'es' ? ' a. C.' : ' BCE') : '');

export const yearText = (year) => formatYear(year, getLang());

/** Plain year for lists: "490 BCE", "1492". */
export const shortYear = (year) => (year < 0 ? yearText(year) : String(year));

export function centuryText(year) {
  const c = Math.floor((Math.abs(year) - 1) / 100) + 1;
  return getLang() === 'es' ? `siglo ${roman(c)}${eraSuffix(year)}` : `${ordinal(c)} century${eraSuffix(year)}`;
}

/** The date as precise as the source gives it, without any preposition. */
export function formatDate(date) {
  if (!date || !Number.isFinite(date.y)) return '';
  const es = getLang() === 'es';
  const y = date.y;
  if (date.prec === 'century') return centuryText(y);
  if (date.prec === 'millennium') {
    const n = Math.floor((Math.abs(y) - 1) / 1000) + 1;
    return es ? `milenio ${roman(n)}${eraSuffix(y)}` : `${ordinal(n)} millennium${eraSuffix(y)}`;
  }
  if (date.prec === 'decade') {
    const decade = Math.floor(Math.abs(y) / 10) * 10;
    if (decade === 0) return es ? `años 1 a 9${eraSuffix(y)}` : `years 1 to 9${eraSuffix(y)}`;
    return es ? `década de ${decade}${eraSuffix(y)}` : `${decade}s${eraSuffix(y)}`;
  }
  if (date.prec === 'day' && date.m && date.d) {
    return es ? `${date.d} de ${monthName(date.m)} de ${yearText(y)}` : `${date.d} ${monthName(date.m)} ${yearText(y)}`;
  }
  if ((date.prec === 'month' || date.prec === 'day') && date.m) {
    return es ? `${monthName(date.m)} de ${yearText(y)}` : `${monthName(date.m)} ${yearText(y)}`;
  }
  return yearText(y);
}

/** "on 2 January 1492", "in 1492", "in the 1490s" for use inside a sentence. */
export function whenPhrase(date) {
  const text = formatDate(date);
  if (!text) return '';
  const es = getLang() === 'es';
  if (date.prec === 'century' || date.prec === 'millennium') return es ? `en el ${text}` : `in the ${text}`;
  if (date.prec === 'decade') return es ? `en la ${text}` : `in the ${text}`;
  if (date.prec === 'day' && date.m && date.d) return es ? `el ${text}` : `on ${text}`;
  return es ? `en ${text}` : `in ${text}`;
}

export const sameDate = (a, b) => a && b && a.y === b.y && a.m === b.m && a.d === b.d;

export function formatSpan(start, end) {
  const a = formatDate(start);
  const b = formatDate(end);
  if (a && b && !sameDate(start, end)) return `${a} – ${b}`;
  return a || b;
}

/** Years of a record: "1499 – 1504". */
export const yearSpan = (from, to) => (to === null || to === undefined || to === from ? shortYear(from) : `${shortYear(from)} – ${shortYear(to)}`);

/** Reads "1492", "490 BC", "490 a. C.", "-44", "AD 14", "14 d.C.". Returns null if it is not a year. */
export function parseYear(input) {
  let s = String(input || '').trim().toLowerCase().replace(/[−–]/g, '-').replace(/\./g, '').replace(/\s+/g, ' ');
  if (!s) return null;
  let sign = 1;
  const before = /(^| |\d)(bce|bc|a ?c|a ?de ?c|antes de cristo|antes de nuestra era|ane|aec)$/;
  const after = /(^| |\d)(ce|ad|d ?c|d ?de ?c|despues de cristo|después de cristo|ec)$/;
  if (before.test(s)) { sign = -1; s = s.replace(before, '$1'); } else if (after.test(s)) s = s.replace(after, '$1');
  else s = s.replace(/^(ad|ce) ?/, '');
  s = s.trim();
  if (s.startsWith('-')) { sign = -1; s = s.slice(1).trim(); }
  if (!/^\d{1,4}$|^\d{1,2}[ ,]\d{3}$/.test(s)) return null;
  const value = sign * Number(s.replace(/[ ,]/g, ''));
  if (value === 0) return null;
  return { year: Math.max(MIN_YEAR, Math.min(MAX_YEAR, value)), clamped: value < MIN_YEAR || value > MAX_YEAR };
}
