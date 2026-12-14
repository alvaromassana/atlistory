// Browser history and the address bar.
import { state } from '../core/store.js';
import { buildSearch, privatePoint } from '../core/url.js';

export function createHistory({ onPop }) {
  let depth = history.state?.depth || 0;
  let chain = !!history.state?.chain; // was another view on screen before this one?
  let timer = 0;
  let last = 0;

  // Private views only live in this tab's memory. Browsers can persist history.state to disk.
  const privateViews = new Map();
  function write(method) {
    const sensitive = privatePoint(state);
    const safe = state.view?.type === 'entry' ? { type: 'entry', id: state.view.id } : { type: 'place' };
    const data = { depth, chain, view: sensitive ? safe : state.view };
    try {
      history[method](data, '', buildSearch(state));
      if (sensitive) privateViews.set(depth, state.view);
      else privateViews.delete(depth);
    } catch (error) { console.warn(error.message); }
    last = performance.now();
  }

  /** Keeps the address current. Throttled: browsers limit how often it can change. */
  function replace() {
    if (timer) return;
    timer = setTimeout(() => { timer = 0; write('replaceState'); }, Math.max(0, 400 - (performance.now() - last)));
  }

  function flush() {
    if (!timer) return;
    clearTimeout(timer);
    timer = 0;
    write('replaceState');
  }

  window.addEventListener('popstate', (event) => {
    clearTimeout(timer);
    timer = 0;
    depth = event.state?.depth || 0;
    chain = !!event.state?.chain;
    onPop(privateViews.has(depth) ? { ...event.state, view: privateViews.get(depth) } : event.state);
  });

  return {
    replace,
    flush,
    /** A new screen: Back returns to the one before. */
    push(previousView) {
      const next = state.view;
      if (timer) { // save the latest year and camera on the screen being left
        state.view = previousView;
        flush();
        state.view = next;
      }
      depth++;
      chain = !!previousView && !!state.view;
      write('pushState');
    },
    canBack: () => depth > 0 && chain,
    back() { history.back(); },
  };
}
