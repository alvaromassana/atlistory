// Wikipedia openings carry pronunciation notes in phonetic symbols. They are left out of what we show
// (and the credit under the quotation says so); every other word stays as written.

// Phonetic letters, stress and length marks.
const IPA = '[\\u0250-\\u02AF\\u02C8\\u02CC\\u02D0]';
const BRACKETED = new RegExp(`\\[[^\\][]*${IPA}[^\\][]*\\]`, 'g');
const SLASHED = new RegExp(`/[^/()]*${IPA}[^/()]*/`, 'g');
const MARKED = new RegExp(IPA);
const NOTE = /pronunciation|pronounced|pronunciación|pronunciad[oa]|\blisten\b|ⓘ/i;
// "Repubblica Italiana pronunciado …": what comes before the note stays.
const AFTER_NAME = /\s+(?:pronounced|pronunciad[oa])\b.*$/i;
// What is left of a part once its symbols are gone: a lone connective or an empty label.
const HOLLOW = /^(?:|or|o|and|y|also|US|UK|IPA|AFI|[\p{L} ]+:)$/iu;

const strip = (text) => text.replace(BRACKETED, '').replace(SLASHED, '').replace(/[\u200B\u2060\uFEFF]/g, '');

function parenthesis(whole, space, inner) {
  if (!MARKED.test(inner) && !NOTE.test(inner)) return whole;
  const parts = strip(inner).split(/([;,])/);
  let out = '';
  for (let i = 0; i < parts.length; i += 2) {
    const part = parts[i].replace(/\s+/g, ' ').trim().replace(AFTER_NAME, '').trim();
    if (NOTE.test(part) || HOLLOW.test(part)) continue;
    out += out ? `${parts[i - 1]} ${part}` : part;
  }
  return out ? `${space}(${out})` : '';
}

// Debris of a broken template in the source: "Error: {{Lang…", "&&&&&08022".
const DEBRIS = /Error: ?\{\{|&{3,}/;
const dropDebris = (text) => (DEBRIS.test(text)
  ? text.split('\n').map((line) => line.split(/(?<=[.!?])\s+(?=\p{Lu})/u).filter((s) => !DEBRIS.test(s)).join(' ')).filter(Boolean).join('\n')
  : text);

export function clean(text) {
  const source = dropDebris(String(text ?? ''));
  if (!MARKED.test(source) && !NOTE.test(source)) return source;
  const plain = strip(source.replace(/( ?)\(((?:[^()]|\([^()]*\))*)\)/g, parenthesis))
    .replace(/\(\s*[;,]\s*/g, '(')
    .replace(/ {2,}/g, ' ')
    .replace(/ ([,.;:])/g, '$1');
  // Only spacing changed: nothing was left out, so show the text as it came.
  return plain.replace(/\s+/g, '') === source.replace(/\s+/g, '') ? source : plain;
}
