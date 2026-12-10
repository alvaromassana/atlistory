// The one short notice of the first visit.
import { h } from '../util/dom.js';
import { t } from '../core/i18n.js';
import { getPref, setPref } from '../core/prefs.js';

export function createNotice(root) {
  function render() {
    if (getPref('noticeSeen')) { root.hidden = true; return; }
    root.setAttribute('role', 'note');
    root.replaceChildren(
      h('p', null, t('notice.text')),
      h('button', { type: 'button', class: 'btn is-primary is-small', testid: 'notice-ok', onclick: () => { setPref('noticeSeen', true); root.hidden = true; } }, t('notice.ok')));
    root.hidden = false;
  }
  return { render };
}
