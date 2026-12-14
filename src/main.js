// Entry point. Also exposes the test hooks (window.__atlas).
import { createApp } from './app.js';

let app = null;
let resolveReady;
let rejectReady;
const ready = new Promise((resolve, reject) => { resolveReady = resolve; rejectReady = reject; });

const when = (fn) => (...args) => ready.then(() => fn(...args));

window.__atlas = {
  ready,
  get map() { return app?.map || null; },
  state: () => app?.state() || null,
  setYear: when((y) => app.setYear(y)),
  openEntry: when((q) => app.openEntry(q)),
  clickAt: when((lon, lat) => app.clickAt(lon, lat)),
  flyTo: when((lon, lat, zoom) => app.flyTo(lon, lat, zoom)),
};

createApp().then((created) => {
  app = created;
  resolveReady(true);
}).catch((error) => {
  console.error(error);
  const loading = document.getElementById('loading');
  loading.classList.remove('is-done');
  const es = document.documentElement.lang === 'es';
  const link = document.createElement('a');
  link.href = '/read/?lang=' + (es ? 'es' : 'en');
  link.textContent = es ? 'Buscar fichas y leer historias' : 'Search records and read stories';
  link.className = 'btn is-primary';
  loading.classList.add('fallback');
  loading.replaceChildren(es ? 'No se ha podido abrir el globo.' : 'The globe could not start.', link);
  ready.catch(() => {});
  rejectReady(error);
});
