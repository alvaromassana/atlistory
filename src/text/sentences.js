// Neutral template sentences. They only arrange what the source data says.
import { t, pick, has } from '../core/i18n.js';
import { formatDate, whenPhrase, sameDate, yearText } from './dates.js';

const SPANS = new Set(['culture', 'war', 'voyage', 'disaster', 'epidemic', 'revolt', 'siege', 'battle', 'event', 'union']);

export const kindLabel = (kind) => (has(`kind.${kind}`) ? t(`kind.${kind}`) : t('kind.event'));

export function entrySentence(entry, { polity } = {}) {
  const parts = [];
  const place = entry.place ? pick(entry.place.name) : '';
  if (entry.k === 'person') {
    if (entry.start) parts.push(t('sentence.born', { when: whenPhrase(entry.start) }));
    if (entry.end) parts.push(t('sentence.died', { when: whenPhrase(entry.end) }));
    if (!parts.length) parts.push(t('sentence.person'));
  } else if (entry.k === 'polity') {
    parts.push(t(!polity ? 'sentence.group' : polity.grouping ? 'sentence.grouping' : 'sentence.polity'));
    if (polity) parts.push(t('sentence.polityBorders', { from: yearText(polity.from), to: yearText(polity.to) }));
  } else if (entry.k === 'place') {
    parts.push(entry.start ? t('sentence.placeFounded', { when: whenPhrase(entry.start) }) : t('sentence.place'));
  } else if (['invention', 'work', 'monument', 'organisation', 'party'].includes(entry.k)) {
    parts.push(entry.start ? t(`sentence.${entry.k}`, { when: whenPhrase(entry.start) }) : t('sentence.undated', { what: t(`sentence.kind.${entry.k}`) }));
    // Where something was found is not where it came from: a discovery's place is only in the facts below.
    if (place && entry.k !== 'invention') parts.push(t('sentence.at', { place }));
  } else if (entry.k === 'community' || entry.k === 'other') {
    parts.push(t(`sentence.${entry.k}`));
  } else if (entry.k === 'founded') {
    parts.push(entry.start ? t('sentence.founded', { when: whenPhrase(entry.start) }) : t('sentence.undated', { what: t('sentence.kind.founded') }));
    if (place) parts.push(t('sentence.at', { place }));
  } else {
    const kind = has(`sentence.kind.${entry.k}`) ? entry.k : 'event';
    const what = t(`sentence.kind.${kind}`);
    const spans = SPANS.has(kind) && entry.start && entry.end && !sameDate(entry.start, entry.end) && entry.start.y !== entry.end.y;
    if (spans) parts.push(t('sentence.span', { what, from: formatDate(entry.start), to: formatDate(entry.end) }));
    else if (entry.start) parts.push(t('sentence.dated', { what, when: whenPhrase(entry.start) }));
    else parts.push(t('sentence.undated', { what }));
    if (place) parts.push(t('sentence.at', { place }));
  }
  // "…in 1343 a. C." ends with its own point: no second one.
  return parts.join(' ').replace(/\.\.(?!\.)/g, '.');
}
