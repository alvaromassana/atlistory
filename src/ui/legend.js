// Legend: what the dots and lines mean, and the wars and treaties of the selected year.
import { h } from '../util/dom.js';
import { icon } from '../util/icons.js';
import { t, pick, formatNumber } from '../core/i18n.js';
import { yearText, yearSpan } from '../text/dates.js';
import { KIND_GROUPS, RELATION_COLORS } from '../map/palette.js';

function swatch(className, color) {
  const el = h('span', { class: className, 'aria-hidden': 'true' });
  el.style.background = color;
  return el;
}

export function createLegend(root, { onSelect, getYear }) {
  let open = false;
  let relations = { all: [], shown: [] };
  let list = null;
  let toggle = null;
  let card = null;

  function paintRelations() {
    if (!list) return;
    const { all, shown } = relations;
    const items = all.slice(0, 40).map((r) => h('li', null,
      swatch('swatch-line', RELATION_COLORS[r.k] || RELATION_COLORS.union),
      h('span', null,
        h('button', { type: 'button', class: 'link-btn', onclick: () => { setOpen(false); onSelect(r); } }, pick(r.n)),
        ` (${yearSpan(r.y, r.e)})`)));
    list.replaceChildren(
      h('h3', null, t('legend.inYear', { year: yearText(getYear()) })),
      items.length ? h('ul', { class: 'legend-rels', testid: 'legend-relations' }, items) : h('p', { class: 'empty' }, t('common.noRecords')),
      all.length ? h('p', { class: 'legend-note' }, t('legend.drawn', { n: formatNumber(shown.length), total: formatNumber(all.length) })) : '');
  }

  function setOpen(value) {
    open = value;
    card.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
  }

  function render() {
    toggle = h('button', { type: 'button', class: 'legend-toggle', testid: 'legend-toggle', onclick: () => setOpen(!open), 'aria-label': t('legend.title'), 'data-tip': t('legend.title') }, icon('key'), h('span', { class: 'legend-word', 'aria-hidden': 'true' }, t('legend.title')));
    list = h('div');
    card = h('div', { class: 'legend-card' },
      list,
      h('h3', null, t('legend.dots')),
      h('ul', { class: 'legend-grid' }, KIND_GROUPS.map((g) => h('li', null, swatch('swatch-dot', g.color), t(`legend.group.${g.id}`)))),
      h('p', { class: 'legend-note' }, t('legend.dotsNote')),
      h('h3', null, t('legend.lines')),
      h('ul', { class: 'legend-grid' }, Object.entries(RELATION_COLORS).map(([k, color]) => h('li', null, swatch('swatch-line', color), t(`kind.${k}`)))),
      h('p', { class: 'legend-note' }, t('legend.linesNote')),
      h('h3', null, t('legend.areas')),
      h('p', { class: 'legend-note' }, t('legend.areasNote')));
    root.replaceChildren(toggle, card);
    paintRelations();
    setOpen(open);
  }

  document.addEventListener('pointerdown', (event) => { if (open && !root.contains(event.target)) setOpen(false); });
  root.addEventListener('keydown', (event) => { if (event.key === 'Escape' && open) { event.stopPropagation(); setOpen(false); toggle.focus(); } });
  render();
  return { render, setRelations(value) { relations = value; paintRelations(); } };
}
