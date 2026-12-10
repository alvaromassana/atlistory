// The container of every view: bottom sheet on phones, side page on desktop.
import { h } from '../util/dom.js';
import { icon } from '../util/icons.js';
import { t } from '../core/i18n.js';

export function createPanel(root, { onClose, onBack, onResize }) {
  const back = h('button', { type: 'button', class: 'panel-btn', onclick: onBack, testid: 'panel-back' }, icon('back'));
  const spacer = h('span', { class: 'panel-spacer', 'aria-hidden': 'true' });
  const grip = h('button', { type: 'button', class: 'panel-grip', testid: 'panel-grip' });
  const close = h('button', { type: 'button', class: 'panel-btn', onclick: onClose, testid: 'panel-close' }, icon('close'));
  const body = h('div', { class: 'panel-body' });
  root.replaceChildren(h('div', { class: 'panel-bar' }, back, spacer, grip, close), body);
  let view = null;

  function setExpanded(expanded) {
    root.classList.toggle('is-expanded', expanded);
    grip.setAttribute('aria-expanded', String(expanded));
    grip.setAttribute('aria-label', t(expanded ? 'panel.shrink' : 'panel.expand'));
    onResize();
  }

  // The grip can be tapped or dragged up and down.
  let startY = null;
  let dragged = false;
  grip.addEventListener('pointerdown', (e) => { startY = e.clientY; dragged = false; grip.setPointerCapture(e.pointerId); });
  grip.addEventListener('pointerup', (e) => {
    if (startY === null) return;
    const dy = e.clientY - startY;
    startY = null;
    if (Math.abs(dy) < 30) return;
    dragged = true;
    if (dy < 0) setExpanded(true);
    else if (root.classList.contains('is-expanded')) setExpanded(false);
    else onClose();
  });
  grip.addEventListener('click', () => {
    if (dragged) { dragged = false; return; }
    setExpanded(!root.classList.contains('is-expanded'));
  });

  function labels() {
    back.setAttribute('aria-label', t('panel.back'));
    close.setAttribute('aria-label', t('panel.close'));
    grip.setAttribute('aria-label', t(root.classList.contains('is-expanded') ? 'panel.shrink' : 'panel.expand'));
    root.setAttribute('aria-label', t('panel.label'));
  }

  return {
    show(next, { canBack = false, focus = false } = {}) {
      view?.destroy?.();
      view = next;
      labels();
      body.replaceChildren(next.el);
      body.scrollTop = 0;
      root.hidden = false;
      back.hidden = !canBack;
      spacer.hidden = canBack;
      root.classList.toggle('is-story', next.mode === 'story');
      document.body.classList.add('panel-open');
      if (focus) {
        const target = () => next.el.querySelector('h2')?.focus({ preventScroll: true });
        target();
        next.ready?.then(() => { if (view === next && (document.activeElement === document.body || !document.activeElement)) target(); });
      }
    },
    hide() {
      view?.destroy?.();
      view = null;
      body.replaceChildren();
      root.hidden = true;
      root.classList.remove('is-expanded');
      document.body.classList.remove('panel-open');
    },
    view: () => view,
    isOpen: () => !root.hidden,
    /** Pixels of the screen the panel covers, for centring the globe in what is left. */
    covers() {
      if (root.hidden) return { right: 0, bottom: 0 };
      if (window.innerWidth >= 820) return { right: root.offsetWidth, bottom: 0 }; // the time bar is counted separately
      const header = document.getElementById('topbar').offsetHeight;
      const timebar = document.getElementById('timebar').offsetHeight;
      const free = window.innerHeight - header - timebar;
      const share = root.classList.contains('is-story') ? 0.52 : 0.62;
      // A fully open sheet hides the map: keep the globe where the half-open sheet leaves it.
      return { right: 0, bottom: Math.round(free * share) };
    },
  };
}
