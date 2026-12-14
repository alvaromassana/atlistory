// The one short notice of the first visit.
import { h } from '../util/dom.js';
import { t } from '../core/i18n.js';
import { getPref, setPref } from '../core/prefs.js';

export function createNotice(root, open) {
  function render() {
    if (getPref('noticeSeen')) { root.hidden = true; return; }
    root.setAttribute('role', 'note');
    const dismiss = () => { setPref('noticeSeen', true); root.hidden = true; };
    const choice = (id) => h('button', { type: 'button', class: 'btn is-small', testid: 'welcome-' + id,
      onclick: () => { dismiss(); open(id); } }, t('welcome.' + id));
    root.replaceChildren(
      h('strong', null, t('welcome.title')),
      h('div', { class: 'choices' }, choice('place'), choice('year'), choice('stories')),
      h('details', null, h('summary', null, t('welcome.sources')), h('p', null, t('notice.text'))),
      h('button', { type: 'button', class: 'btn is-primary is-small', testid: 'notice-ok', onclick: dismiss }, t('notice.ok')));
    root.hidden = false;
  }
  return { render };
}
