// Top bar: brand, search and the menu button.
import { h } from '../util/dom.js';
import { icon } from '../util/icons.js';
import { t } from '../core/i18n.js';

export function header(root, { search, onHome, onMenu }) {
  const brand = h('a', { class: 'brand', href: './', onclick: (e) => { e.preventDefault(); onHome(); } },
    icon('brand'), h('span', { class: 'brand-name' }, 'Atlistory'));
  const button = h('button', {
    type: 'button', class: 'icon-btn', id: 'menu-button', testid: 'menu-button', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', onclick: onMenu,
  }, icon('menu'));
  root.replaceChildren(brand, search.el, button);
  function render() {
    brand.setAttribute('aria-label', t('header.home'));
    button.setAttribute('aria-label', t('header.menu'));
    button.title = t('header.menu');
    search.render();
  }
  render();
  return { render, button };
}
