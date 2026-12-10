// "Display and accessibility" and "Language".
import { h } from '../util/dom.js';
import { icon } from '../util/icons.js';
import { t, getLang } from '../core/i18n.js';
import { getPref, reducedMotion } from '../core/prefs.js';
import { voicesFor, speak, canSpeak } from '../ui/speech.js';
import { heading, section } from './common.js';

export const TEXT_SIZES = [1, 1.15, 1.3, 1.5];
const RATES = [0.8, 1, 1.2];

function check(label, checked, onChange, testid) {
  const input = h('input', { type: 'checkbox', testid, onchange: (e) => onChange(e.target.checked) });
  input.checked = checked;
  return h('label', { class: 'check' }, input, h('span', null, label));
}

function choices(legend, values, current, label, onPick, testid) {
  const buttons = values.map((value) => h('button', {
    type: 'button', class: 'btn is-small', 'aria-pressed': String(value === current), testid: `${testid}-${value}`,
    onclick: (e) => {
      onPick(value);
      e.currentTarget.parentElement.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
    },
  }, label(value)));
  return h('fieldset', { class: 'segmented' }, h('legend', null, legend), buttons);
}

function voiceSection(ctx, cleanups) {
  if (!canSpeak()) return section(t('settings.voice'), h('p', { class: 'muted' }, t('settings.noVoice')));
  const select = h('select', { class: 'select-input', testid: 'voice-select', onchange: (e) => ctx.setSetting('voice', e.target.value) });
  const fill = () => {
    const voices = voicesFor(getLang());
    select.replaceChildren(h('option', { value: '' }, t('settings.voiceDefault')),
      ...voices.map((v) => h('option', { value: v.voiceURI }, `${v.name} (${v.lang})`)));
    select.value = getPref('voice');
    if (select.selectedIndex < 0) select.value = '';
  };
  fill();
  window.speechSynthesis.addEventListener('voiceschanged', fill);
  cleanups.push(() => window.speechSynthesis.removeEventListener('voiceschanged', fill));
  return section(t('settings.voice'),
    h('label', { class: 'field' }, h('span', null, t('settings.voiceChoose')), select),
    choices(t('settings.rate'), RATES, getPref('rate'), (r) => t(`settings.rate.${r === 1 ? 'normal' : r < 1 ? 'slow' : 'fast'}`), (r) => ctx.setSetting('rate', r), 'rate'),
    h('button', { type: 'button', class: 'btn is-small', onclick: () => speak([{ text: t('settings.sample') }]) }, icon('sound'), h('span', null, t('settings.test'))));
}

export function settingsView(descriptor, ctx) {
  const cleanups = [];
  const el = h('div', { class: 'view', testid: 'settings' },
    heading(t('menu.display')),
    choices(t('settings.textSize'), TEXT_SIZES, getPref('textScale'), (v) => `${Math.round(v * 100)}%`, (v) => ctx.setSetting('textScale', v), 'text-size'),
    check(t('settings.lessMotion'), reducedMotion(), (v) => ctx.setSetting('motion', v ? 'reduce' : 'full'), 'less-motion'),
    check(t('settings.modern'), !!getPref('modern'), (v) => ctx.setSetting('modern', v), 'modern-borders'),
    h('p', { class: 'muted' }, t('settings.modernNote')),
    voiceSection(ctx, cleanups),
    h('p', { class: 'source-footer' }, t('settings.stored')));
  return { el, ready: Promise.resolve(), destroy: () => cleanups.forEach((fn) => fn()) };
}

export function languageView(descriptor, ctx) {
  const el = h('div', { class: 'view', testid: 'language' },
    heading(t('menu.language')),
    h('div', { class: 'actions' }, [['en', 'English'], ['es', 'Español']].map(([code, name]) => h('button', {
      type: 'button', class: 'btn', lang: code, 'aria-pressed': String(getLang() === code), testid: `lang-${code}`, onclick: () => ctx.setLanguage(code),
    }, name))),
    h('p', { class: 'muted' }, t('language.note')));
  return { el, ready: Promise.resolve() };
}
