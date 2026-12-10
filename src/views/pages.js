// Text pages written by the project (web/content/{page}.{lang}.html), data sources and error reports.
import { h, extLink } from '../util/dom.js';
import { icon } from '../util/icons.js';
import { t, getLang } from '../core/i18n.js';
import { contentPage, meta } from '../data/atlas.js';
import { reportHref } from '../ui/share.js';
import { heading, loading, noRecords, section } from './common.js';

async function dataSources() {
  const m = await meta();
  const sources = m?.sources || [];
  return section(t('sources.data'),
    sources.length ? h('ul', { class: 'source-list', testid: 'meta-sources' }, sources.map((s) => h('li', null,
      extLink(s.url, s.name),
      s.license ? [' · ', extLink(s.licenseUrl, s.license)] : '',
      s.retrieved ? ` · ${t('sources.retrieved', { date: s.retrieved })}` : '',
      s.note ? h('div', { class: 'muted' }, s.note) : ''))) : noRecords(),
    h('p', { class: 'muted' }, t('sources.software'), ' ',
      extLink('https://maplibre.org/', 'MapLibre GL JS'), ' (BSD-3-Clause), ', extLink('https://threejs.org/', 'three.js'), ' (MIT).'));
}

export function pageView(descriptor) {
  const page = descriptor.page;
  const content = h('div', { class: 'page-content' }, loading());
  const el = h('div', { class: 'view', testid: `page-${page}` }, heading(t(`page.${page}`)), content);
  const ready = (async () => {
    const found = await contentPage(page, getLang());
    if (found) {
      // These fragments are our own files, served from this site: trusted HTML.
      const template = document.createElement('template');
      template.innerHTML = found.html;
      template.content.querySelectorAll('script').forEach((s) => s.remove());
      for (const a of template.content.querySelectorAll('a[href]')) {
        // Links never take the person away from the map they are looking at.
        if (!/^(#|\?|mailto:)/i.test(a.getAttribute('href'))) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
      }
      // The panel already has the page title.
      const first = template.content.firstElementChild;
      if (first && /^H[12]$/.test(first.tagName)) first.remove();
      content.lang = found.lang;
      content.replaceChildren(template.content);
    } else content.replaceChildren(noRecords(t('page.missing')));
    if (page === 'sources') el.append(await dataSources());
  })();
  return { el, ready };
}

export function reportView(descriptor, ctx) {
  const el = h('div', { class: 'view', testid: 'page-report' },
    heading(t('menu.report')),
    h('p', null, t('report.intro')),
    h('div', { class: 'actions' }, h('a', { class: 'btn is-primary', href: reportHref(ctx.shareUrl({ view: null })), testid: 'report-mail' }, icon('flag'), h('span', null, t('report.write')))),
    h('p', { class: 'muted' }, 'info@websalia.com'));
  return { el, ready: Promise.resolve() };
}
