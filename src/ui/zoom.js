// Zoom in and zoom out buttons.
import { h } from '../util/dom.js';
import { icon } from '../util/icons.js';
import { t } from '../core/i18n.js';
import { reducedMotion } from '../core/prefs.js';

export function zoomButtons(root, { map }) {
  let target = null; // where the running zoom is heading, so quick presses add up
  const step = (delta) => {
    const from = target ?? map.getZoom();
    const next = Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(), from + delta));
    const still = reducedMotion();
    map.easeTo({ zoom: next, duration: still ? 0 : 280, essential: !still });
    target = next; // set after: starting a move ends the running one, which clears it
  };
  const button = (name, testid, delta) => h('button', { type: 'button', class: 'icon-btn', testid, onclick: () => step(delta) }, icon(name));
  const plus = button('plus', 'zoom-in', 1);
  const minus = button('minus', 'zoom-out', -1);
  root.replaceChildren(plus, minus);

  function update() {
    plus.disabled = map.getZoom() >= map.getMaxZoom() - 0.01;
    minus.disabled = map.getZoom() <= map.getMinZoom() + 0.01;
  }
  function render() {
    for (const [el, key] of [[plus, 'zoom.in'], [minus, 'zoom.out']]) {
      el.setAttribute('aria-label', t(key));
      el.title = t(key);
    }
    root.setAttribute('role', 'group');
    root.setAttribute('aria-label', t('zoom.label'));
    update();
  }
  map.on('moveend', () => { target = null; update(); });
  map.on('zoomend', update);
  render();
  return { render };
}
