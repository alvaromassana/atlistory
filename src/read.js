import { h, extLink } from './util/dom.js';
import { pick, t } from './core/i18n.js';
import { normalize } from './shared.js';
import { formatDate } from './text/dates.js';
import { story, storyIndex } from './data/atlas.js';
import { requiredList } from './data/fetch.js';
import { setup, work, lang, tr, button, link, retry } from './workspace.js';

async function start() {
  await setup('read');
  document.body.className = 'reading';
  const input = h('input', { type: 'search', placeholder: tr('España, 1914, Roma…','Spain, 1914, Rome…') });
  const result = h('div', { 'aria-live': 'polite' });
  const tours = h('section', null, h('h2', null, t('menu.stories')));
  work.append(h('label', { class: 'field' }, tr('Buscar en 6.000 fichas por nombre, fecha o lugar','Search 6,000 records by name, date or place'), input), result, tours);
  const [pages, index] = await Promise.all([requiredList('/read/' + lang + '.json'),storyIndex()]);
  if (!index?.length) throw Error('Stories');
  const featured = ['Q2277','Q1552718','Q214426','Q361'];
  const priority = q => featured.includes(q) ? featured.indexOf(q) : featured.length;
  pages.sort(([a],[b]) => priority(a)-priority(b));
  function search(limit = 8) {
    const words = normalize(input.value).trim().split(/\s+/);
    const matches = pages.filter(([,title]) => words.every(w => normalize(title).includes(w)));
    result.replaceChildren(h('p', { class: 'muted' }, matches.length + tr(' fichas',' records')),
      h('ul', null, matches.slice(0,limit).map(([q,title]) => h('li', null, link(tr('/es','') + '/e/' + q + '/', title)))));
    if (matches.length > limit) result.append(button(tr('Ver más', 'Show more'), () => search(limit+30)));
  }
  input.addEventListener('input', () => search());
  search(4);
  for (const item of index) {
    const box = h('details', { class: 'card' }, h('summary', null, pick(item.title)));
    box.addEventListener('toggle', async () => {
      if (!box.open || box.dataset.loaded) return;
      box.dataset.loaded = 'true';
      const data = await story(item.id);
      if (!data?.steps) return retry();
      for (const step of data.steps) box.append(h('h3', null, formatDate({ y: step.y }) + ' · ' + pick(step.title)),
        h('p', null, pick(step.text)), h('small', null, step.sources.map(s => [extLink(s.url, s.name),' '])));
    });
    tours.append(box);
  }
}
start().catch(retry);
