// The summary written for this atlas, when a record has one (data/curated/{Q}.json).
import { h, extLink } from '../util/dom.js';
import { t, getLang } from '../core/i18n.js';

/** The texts in the interface language, or English when that is missing. Null if unusable. */
export function shortTexts(curated) {
  if (!curated?.sources?.length) return null; // nothing is shown without its sources
  const lang = curated.summary?.[getLang()] ? getLang() : 'en';
  const summary = curated.summary?.[lang];
  if (!summary) return null;
  return { lang, summary, versions: curated.versions?.[lang] || [], sources: curated.sources };
}

export function inShort(curated) {
  const found = shortTexts(curated);
  if (!found) return null;
  const { lang, summary, versions, sources } = found;
  return h('section', { class: 'in-short', testid: 'in-short' },
    h('h3', null, t('short.title')),
    h('div', { lang }, String(summary).split(/\n+/).map((p) => h('p', null, p))),
    versions.length && h('div', { testid: 'accounts-differ' },
      h('h4', null, t('short.differ')),
      h('ul', { lang }, versions.map((v) => h('li', null, v)))),
    h('p', { class: 'in-short-note' }, t('short.ai')),
    h('ul', { class: 'source-list', testid: 'short-sources' }, sources.map((s) => h('li', null,
      extLink(s.url, s.name), s.license ? ` · ${s.license}` : ''))));
}

/** What "read aloud" says first, in the order it is on screen. */
export function spokenShort(curated) {
  const found = shortTexts(curated);
  if (!found) return [];
  const { lang, summary, versions } = found;
  return [
    { text: `${t('short.title')}.` },
    { text: summary, lang },
    ...(versions.length ? [{ text: `${t('short.differ')}.` }, ...versions.map((text) => ({ text, lang }))] : []),
    { text: t('short.ai') },
  ];
}
