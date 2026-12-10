// Citations for an Atlistory page in APA 7, MLA 9, Chicago and BibTeX.
import { locale, getLang } from '../core/i18n.js';

export const CITE_FORMATS = ['APA', 'MLA', 'Chicago', 'BibTeX'];

const long = (date) => new Intl.DateTimeFormat(getLang() === 'es' ? locale() : 'en-US', { year: 'numeric', month: 'long', day: 'numeric' }).format(date);
const british = (date) => new Intl.DateTimeFormat(locale(), { year: 'numeric', month: 'short', day: 'numeric' }).format(date);
const iso = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const escapeTex = (s) => String(s).replace(/\\/g, '\\textbackslash{}').replace(/([{}%&_#$])/g, '\\$1').replace(/~/g, '\\textasciitilde{}').replace(/\^/g, '\\textasciicircum{}');

export function citation(format, { title, url, id }, date = new Date()) {
  const es = getLang() === 'es';
  if (format === 'MLA') return es ? `«${title}». Atlistory, Websalia, ${url}. Consultado el ${british(date)}.` : `"${title}." Atlistory, Websalia, ${url}. Accessed ${british(date)}.`;
  if (format === 'Chicago') return es ? `«${title}». Atlistory. Websalia. Consultado el ${long(date)}. ${url}.` : `"${title}." Atlistory. Websalia. Accessed ${long(date)}. ${url}.`;
  if (format === 'BibTeX') {
    return `@online{atlistory-${id},\n  title        = {${escapeTex(title)}},\n  organization = {Websalia},\n  author       = {{Atlistory}},\n  url          = {${url.replace(/[{}\\]/g, '')}},\n  urldate      = {${iso(date)}}\n}`;
  }
  return es ? `${title}. (s. f.). Atlistory. Recuperado el ${long(date)}, de ${url}` : `${title}. (n.d.). Atlistory. Retrieved ${long(date)}, from ${url}`;
}
