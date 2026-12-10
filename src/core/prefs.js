// Preferences kept in localStorage. Nothing else is ever stored.
const KEY = 'atlistory.prefs';
const DEFAULTS = { lang: null, textScale: 1, motion: null, voice: '', rate: 1, modern: false, noticeSeen: false };

let values = { ...DEFAULTS };
try { values = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* private mode */ }

export const getPref = (key) => values[key];

export function setPref(key, value) {
  values[key] = value;
  try { localStorage.setItem(KEY, JSON.stringify(values)); } catch { /* private mode */ }
}

const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');

export function reducedMotion() {
  if (values.motion === 'reduce') return true;
  if (values.motion === 'full') return false;
  return motionQuery.matches;
}

export function onSystemMotionChange(fn) { motionQuery.addEventListener('change', fn); }
