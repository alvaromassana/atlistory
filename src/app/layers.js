// Keeps the map layers (and the halo and rings) in step with the year and the selection.
import { state } from '../core/store.js';
import { reducedMotion } from '../core/prefs.js';
import { bordersLayer } from '../map/borders-layer.js';
import { dotsLayer } from '../map/dots-layer.js';
import { relationsLayer } from '../map/relations-layer.js';
import { overlays } from '../map/overlays.js';
import { screenCircle } from '../map/globe.js';
import { yearToPos } from '../ui/timescale.js';

export function createLayers(map, { legend }) {
  const borders = bordersLayer(map);
  const dots = dotsLayer(map);
  const relations = relationsLayer(map);
  const extra = overlays(map);
  let selectedId = null;

  async function drawRelations() {
    const result = await relations.show(state.year, selectedId);
    legend.setRelations(result);
  }

  /** Redraws everything that depends on the year or the selection. */
  async function refresh() {
    const results = await Promise.allSettled([borders.show(state.year, selectedId), dots.show(state.year, selectedId), drawRelations()]);
    for (const r of results) if (r.status === 'rejected') console.warn(r.reason);
  }

  // While the year is being dragged, redraw at most every 120 ms (and always the last value).
  let timer = 0;
  let waiting = [];
  let last = 0;
  function schedule() {
    return new Promise((resolve) => {
      waiting.push(resolve);
      if (timer) return;
      timer = setTimeout(() => {
        timer = 0;
        last = performance.now();
        const resolvers = waiting;
        waiting = [];
        refresh().then(() => resolvers.forEach((r) => r()));
      }, Math.max(0, 120 - (performance.now() - last)));
    });
  }

  // Dots depend on what is in view once zoomed in.
  let moveTimer = 0;
  map.on('moveend', () => {
    clearTimeout(moveTimer);
    moveTimer = setTimeout(() => dots.show(state.year, selectedId), 150);
  });

  // ---- sky and halo ----
  const halo = document.getElementById('halo');
  let sky = null;
  let skyLoading = false;
  function place() {
    const circle = screenCircle(map);
    const size = circle.r * 2.64;
    halo.style.width = halo.style.height = `${size}px`;
    halo.style.transform = `translate(${circle.x - size / 2}px, ${circle.y - size / 2}px)`;
    halo.classList.add('is-on');
    const c = map.getCenter();
    sky?.place(circle);
    sky?.pan(c.lng, c.lat);
  }
  map.on('move', place);
  map.on('resize', place);

  async function updateSky() {
    const wanted = !reducedMotion();
    if (wanted && !sky && !skyLoading) {
      skyLoading = true;
      try {
        const { createSky } = await import('../scene/sky.js');
        sky = await createSky(document.getElementById('sky'));
        sky?.setTurn(yearToPos(state.year));
      } catch (error) { console.warn('No sky:', error.message); }
      skyLoading = false;
    }
    sky?.setEnabled(!reducedMotion());
    place();
  }

  return {
    // A ring and the name on what is pointed at (an arrow at the edge if it is out of sight), the outline
    // of the territory if it is one, and from the "here" panel also a line towards it.
    hover(spot, view) {
      extra.setHover(spot?.point || null, spot?.name);
      borders.highlight(spot?.q || null);
      if (view?.type === 'here') extra.setStoryLine(spot ? [[view.lon, view.lat], spot.point] : null);
    },
    refresh,
    schedule,
    place,
    updateSky,
    setSelection(id) {
      if (id === selectedId) return Promise.resolve();
      selectedId = id;
      return refresh();
    },
    yearChanged() {
      sky?.setTurn(yearToPos(state.year));
      return schedule();
    },
    /** Redraw texts after a language or text size change. */
    async redrawText() {
      borders.redrawLabels();
      await refresh();
    },
    borders,
    dots,
    relations,
    ...extra,
  };
}
