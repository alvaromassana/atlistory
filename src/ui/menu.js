// Hamburger menu (a modal drawer).
import { h, extLink } from '../util/dom.js';
import { icon } from '../util/icons.js';
import { t } from '../core/i18n.js';
import { reportHref } from './share.js';

const ITEMS = [
  ['howto', 'help', 'menu.howto'], ['stories', 'book', 'menu.stories'], ['place', 'pin', 'menu.place'], null,
  ['compare', 'globe', 'menu.compare'], ['classroom', 'teach', 'menu.classroom'], ['read', 'book', 'menu.read'], null,
  ['sources', 'sources', 'menu.sources'], ['neutrality', 'scales', 'menu.neutrality'], ['teachers', 'teach', 'menu.teachers'],
  ['about', 'info', 'menu.about'], ['report', 'flag', 'menu.report'], null,
  ['settings', 'sliders', 'menu.display'], ['language', 'globe', 'menu.language'], null,
  ['privacy', 'lock', 'menu.privacy'], ['legal', 'key', 'menu.legal'], ['cookies', 'cookie', 'menu.cookies'], ['whatsnew', 'star', 'menu.whatsnew'],
];

export function createMenu(layer, { button, onPick, currentUrl }) {
  let nav = null;
  const isOpen = () => !layer.hidden;

  function close({ restoreFocus = true } = {}) {
    if (!isOpen()) return;
    layer.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    if (restoreFocus) button.focus();
  }

  function render() {
    const entries = ITEMS.map((item) => {
      if (!item) return h('li', { class: 'menu-sep', role: 'separator' });
      const [id, iconName, key] = item;
      return h('li', null, h('button', { type: 'button', class: 'menu-item', testid: `menu-${id}`, onclick: () => { close({ restoreFocus: false }); onPick(id); } }, icon(iconName), h('span', null, t(key))));
    });
    nav = h('nav', { class: 'menu', testid: 'menu', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('header.menu') },
      h('div', { class: 'menu-head' }, h('h2', null, 'Atlistory'),
        h('button', { type: 'button', class: 'menu-close', 'aria-label': t('panel.close'), testid: 'menu-close', onclick: () => close() }, icon('close'))),
      h('ul', { class: 'menu-list' }, entries),
      h('div', { class: 'menu-foot' }, extLink('https://www.websalia.com', t('menu.madeBy'), { testid: 'made-by' }), ' · ',
        extLink('https://github.com/alvaromassana/atlistory', t('menu.code'), { testid: 'source-code' })));
    layer.replaceChildren(nav);
  }

  function open() {
    layer.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    // The report link carries the address of what is on screen.
    nav.dataset.report = reportHref(currentUrl());
    nav.querySelector('.menu-item').focus();
  }

  layer.addEventListener('click', (event) => { if (event.target === layer) close(); });
  layer.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') { event.stopPropagation(); close(); return; }
    if (event.key !== 'Tab') return;
    const focusable = [...nav.querySelectorAll('button, a[href]')];
    const first = focusable[0];
    const last = focusable.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });

  render();
  return { render, open, close, isOpen };
}
