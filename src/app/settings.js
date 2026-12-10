// Applying display preferences and changing the language.
import { state } from '../core/store.js';
import { loadLanguage, LANGS } from '../core/i18n.js';
import { getPref, setPref, reducedMotion } from '../core/prefs.js';
import { loadPolityNames } from '../data/polity-names.js';

export function applyDisplayPrefs() {
  document.documentElement.style.setProperty('--text-scale', getPref('textScale') || 1);
  document.documentElement.classList.toggle('reduce-motion', reducedMotion());
  document.documentElement.classList.toggle('big-text', (getPref('textScale') || 1) >= 1.15);
}

/** `redraw()` repaints every part of the interface that has text. */
export function createSettings({ layers, camera, bar, redraw }) {
  return {
    set(key, value) {
      setPref(key, value);
      if (key === 'textScale') {
        applyDisplayPrefs();
        layers.redrawText();
        setTimeout(() => { bar.render(); camera.settle(); }, 50);
      }
      if (key === 'motion') { applyDisplayPrefs(); layers.updateSky(); }
      if (key === 'modern') layers.setModern(value);
    },
    async setLanguage(code) {
      if (!LANGS.includes(code)) return;
      setPref('lang', code);
      state.lang = code;
      await Promise.all([loadLanguage(code), loadPolityNames(code)]);
      await redraw();
    },
    systemMotionChanged() {
      applyDisplayPrefs();
      layers.updateSky();
    },
  };
}
