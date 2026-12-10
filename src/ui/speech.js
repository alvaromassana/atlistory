// Read aloud with the browser's own voices (speechSynthesis). Nothing is sent anywhere by us.
import { getPref } from '../core/prefs.js';
import { getLang, t } from '../core/i18n.js';
import { toast } from './toast.js';

const synth = window.speechSynthesis;
export const canSpeak = () => !!synth && typeof window.SpeechSynthesisUtterance === 'function';

let session = 0;
let onEnd = null;

// macOS and iOS list joke and robot voices first ("Albert", "Bells"...): never pick them.
const NOVELTY = /^(albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|fred|junior|ralph|kathy|grandma|grandpa|eddy|flo|reed|rocko|sandy|shelley)\b/i;
const KNOWN = { en: /^(samantha|daniel|karen|moira|serena|kate|allison|ava|tessa)\b|google (us|uk) english|microsoft .*natural/i, es: /^(m[oó]nica|jorge|paulina|marisol|juan)\b|google español|microsoft .*natural/i };
export const voicesFor = (lang) => (synth ? synth.getVoices().filter((v) => v.lang.toLowerCase().startsWith(lang) && !NOVELTY.test(v.name)) : []);

function bestVoice(lang) {
  const region = lang === 'es' ? /es[-_]ES/i : /en[-_](US|GB)/i;
  const score = (v) => (/premium|enhanced|natural|neural/i.test(v.name) ? 100 : 0) + (KNOWN[lang]?.test(v.name) ? 50 : 0)
    + (v.localService ? 10 : 0) + (v.default ? 5 : 0) + (region.test(v.lang) ? 3 : 0);
  return voicesFor(lang).sort((a, b) => score(b) - score(a))[0];
}

/** Removes what makes no sense aloud: pronunciation guides, reference marks, addresses. */
export const speakable = (text) => String(text)
  .replace(/\([^()]*[\u0250-\u02ff][^()]*\)/g, '')
  .replace(/\[[^\]]*\]/g, '')
  .replace(/https?:\/\/\S+/g, '')
  .replace(/[\u200b\u2060\ufeff]/g, '')
  .replace(/\s+/g, ' ')
  .trim();

/** Long texts are cut into sentences: some browsers stop in the middle otherwise. */
function chunks(text) {
  const out = [];
  for (const sentence of String(text).split(/(?<=[.!?;:])\s+/)) {
    if (out.length && out.at(-1).length + sentence.length < 180) out[out.length - 1] += ` ${sentence}`;
    else out.push(sentence);
  }
  return out.filter((s) => s.trim());
}

export function stopSpeaking() {
  session++;
  synth?.cancel();
  onEnd?.();
  onEnd = null;
}

/** Tells the person why nothing is being read: phones are strict about speech and fail without a word. */
function explain(reason) {
  toast(t(`speech.${reason}`), 6000);
}

/**
 * parts: [{ text, lang }]. done() is called when it finishes, is stopped or fails.
 * failed(reason) is called, after done(), when the device did not speak: 'blocked', 'unavailable' or 'silent'.
 * The first sentence is spoken inside the tap itself, without waiting for the list of voices: iPhones only
 * let speech start from a tap, and some phones load their voices late.
 */
export function speak(parts, done, failed = explain) {
  if (!canSpeak()) return false;
  stopSpeaking();
  const mine = ++session;
  onEnd = done;
  const queue = parts.flatMap((p) => chunks(speakable(p.text || '')).map((text) => ({ text, lang: p.lang || getLang() })));
  const voiceOf = new Map(); // one voice per language for the whole text, so it does not change halfway
  let started = false;
  let watchdog = 0;

  const fail = (reason) => {
    if (mine !== session) return;
    clearTimeout(watchdog);
    session++;
    synth.cancel();
    const end = onEnd;
    onEnd = null;
    end?.();
    failed?.(reason);
  };

  const next = () => {
    if (mine !== session) return;
    const part = queue.shift();
    if (!part) { clearTimeout(watchdog); onEnd?.(); onEnd = null; return; }
    const utterance = new SpeechSynthesisUtterance(part.text);
    if (!voiceOf.has(part.lang)) {
      voiceOf.set(part.lang, voicesFor(part.lang).find((v) => v.voiceURI === getPref('voice')) || bestVoice(part.lang) || null);
    }
    const preferred = voiceOf.get(part.lang);
    if (preferred) utterance.voice = preferred;
    utterance.lang = preferred?.lang || (part.lang === 'es' ? 'es-ES' : 'en-GB');
    utterance.rate = getPref('rate') || 1;
    utterance.onstart = () => { started = true; clearTimeout(watchdog); };
    utterance.onend = next;
    utterance.onerror = (event) => {
      if (mine !== session || event.error === 'interrupted' || event.error === 'canceled') return;
      // Before anything was heard the device refused; later, one sentence failing should not stop the rest.
      if (!started) fail(event.error === 'not-allowed' ? 'blocked' : 'unavailable');
      else next();
    };
    synth.speak(utterance);
  };

  watchdog = setTimeout(() => { if (!started) fail('silent'); }, 3500);
  next();
  return true;
}

window.addEventListener('pagehide', () => synth?.cancel());
