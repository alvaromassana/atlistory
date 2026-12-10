// Pointing at a country or a place in any list marks it on the map, without opening it.
// Rows say what they are with data-q (a Wikidata id) and/or data-lon + data-lat.
import { state } from '../core/store.js';
import { entry } from '../data/atlas.js';
import { polityByQ } from '../data/query.js';
import { isQ } from '../util/dom.js';

const SELECTOR = '[data-q], [data-lon]';

const nameOf = (row) => (row.querySelector('.rec-name .link-btn, .search-option-name, .polity-name, .link-btn, a') || row).textContent.trim();

/** Where the row is, and the id of the territory to outline if that very state is on the map. */
async function locate(row, borders) {
  const q = isQ(row.dataset.q) ? row.dataset.q : null;
  const given = row.dataset.lon !== undefined ? [Number(row.dataset.lon), Number(row.dataset.lat)] : null;
  const drawn = q && borders.active()
    .filter((f) => f.properties.q === q && f.properties.lp)
    .sort((a, b) => (b.properties.a || 0) - (a.properties.a || 0))[0];
  if (given) return { point: given, q: drawn ? q : null };
  if (!q) return null;
  if (drawn) return { point: drawn.properties.lp, q };
  const record = await entry(q);
  // A person is not a place.
  if (record?.k === 'person') return null;
  const point = record?.coords || (await polityByQ(q))?.lp;
  return point ? { point, q: null } : null;
}

export function bindHover(layers) {
  let hovered = null;
  let sequence = 0;
  async function mark(row) {
    const mine = ++sequence;
    const spot = row ? await locate(row, layers.borders).catch(() => null) : null;
    if (mine !== sequence) return;
    layers.hover(spot && { ...spot, name: nameOf(row) }, state.view);
  }
  function point(row) {
    if (row === hovered) return;
    hovered = row;
    mark(row);
  }
  const rowOf = (event) => event.target.closest?.(SELECTOR) || null;
  document.addEventListener('pointerover', (event) => { if (event.pointerType !== 'touch') point(rowOf(event)); });
  document.addEventListener('focusin', (event) => { if (event.target.matches?.(':focus-visible')) point(rowOf(event)); });
  for (const type of ['pointerout', 'focusout']) document.addEventListener(type, (event) => {
    if (hovered && !hovered.contains(event.relatedTarget)) point(null);
  });
  // A click usually replaces the list under the pointer: drop the mark with it.
  document.addEventListener('click', () => point(null), true);
}
