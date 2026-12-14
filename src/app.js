// Puts the pieces together: state from the address, interface, map, then the first picture.
import { h } from './util/dom.js';
import { clampYear } from './shared.js';
import { state, on, setYear } from './core/store.js';
import { loadLanguage, t } from './core/i18n.js';
import { getPref, onSystemMotionChange } from './core/prefs.js';
import { parseUrl, shareUrl } from './core/url.js';
import { density, entry as loadEntry } from './data/atlas.js';
import { polityByQ } from './data/query.js';
import { loadPolityNames } from './data/polity-names.js';
import { createMap } from './map/map.js';
import { bindInteractions } from './map/interact.js';
import { createCamera } from './app/camera.js';
import { createLayers } from './app/layers.js';
import { createHistory } from './app/history.js';
import { createNavigation } from './app/navigation.js';
import { bindHover } from './app/hover.js';
import { placeKind } from './data/moment.js';
import { createSettings, applyDisplayPrefs } from './app/settings.js';
import { header } from './ui/header.js';
import { searchBox } from './ui/search.js';
import { timebar } from './ui/timebar.js';
import { createLegend } from './ui/legend.js';
import { createPanel } from './ui/panel.js';
import { createMenu } from './ui/menu.js';
import { createNotice } from './ui/notice.js';
import { zoomButtons } from './ui/zoom.js';

const byId = (id) => document.getElementById(id);

/** Reads the address (and, for a shared record without a year, the record) into the state. */
async function readAddress() {
  const url = parseUrl();
  state.theme = url.theme;
  state.lang = url.lang || getPref('lang') || (/^es\b/i.test(navigator.language) ? 'es' : 'en');
  if (url.year !== null) state.year = url.year;
  state.view = history.state?.view?.geo ? { type: 'place' } : history.state?.view || url.view;
  applyDisplayPrefs();
  await loadLanguage(state.lang);
  if (url.year === null && state.view?.type === 'entry') {
    const record = await loadEntry(state.view.id);
    const borderYears = record ? await polityByQ(state.view.id) : null;
    if (record && (await placeKind(state.view.id)) !== 'country') {
      if (borderYears) {
        if (state.year < borderYears.from || state.year > borderYears.to) state.year = borderYears.from;
      } else if (record.start?.y) state.year = record.start.y;
    }
  }
  state.year = clampYear(state.year);
  return url;
}

function pageTexts() {
  byId('skip-link').textContent = t('app.skip');
}

function startMap(url, panel) {
  const aimed = url.view?.type === 'here' || url.view?.type === 'place' ? url.view : null;
  const { map, loaded } = createMap({
    container: byId('map'),
    camera: { lon: url.lon ?? aimed?.lon ?? state.camera.lon, lat: url.lat ?? aimed?.lat ?? state.camera.lat, zoom: url.zoom },
    padding: { top: byId('topbar').offsetHeight, bottom: byId('timebar').offsetHeight, left: 0, right: 0 },
  });
  map.getCanvas().setAttribute('aria-label', t('map.label'));
  return { map, loaded, camera: createCamera(map, panel) };
}

const painted = (map) => new Promise((resolve) => {
  const timeout = setTimeout(resolve, 6000);
  map.once('idle', () => { clearTimeout(timeout); resolve(); });
  map.triggerRepaint();
});

export async function createApp() {
  let failed = false;
  window.addEventListener('atlas-data-error', () => { failed = true; });
  const url = await readAddress();
  const stateNames = loadPolityNames(state.lang);
  document.title = t('app.title');
  byId('loading-text').textContent = t('app.loading');
  pageTexts();

  // Filled in as the pieces are created; the interface only calls them after that.
  let camera = null;
  let nav = null;
  let menu = null;

  // ---- interface ----
  const panel = createPanel(byId('panel'), { onClose: () => nav.close(), onBack: () => nav.back(), onResize: () => camera?.settle() });
  const bar = timebar(byId('timebar'), { getYear: () => state.year, setYear: (y, options) => setYear(y, options) });
  bar.render();
  const search = searchBox({ onSelect: (result) => nav?.openSearchResult(result) });
  const legend = createLegend(byId('legend'), { onFilter: () => { routes.replace(); layers.refresh(); }, onSelect: (r) => nav?.openRelation(r), getYear: () => state.year });
  const top = header(byId('topbar'), {
    search,
    onHome: () => { menu.close({ restoreFocus: false }); nav?.close(); },
    onMenu: () => (menu.isOpen() ? menu.close() : menu.open()),
  });
  menu = createMenu(byId('menu-layer'), { button: top.button, onPick: (id) => nav?.openPage(id), currentUrl: () => shareUrl(state) });
  const notice = createNotice(byId('notice'), id => {
    if (id === 'year') { byId('year-input').focus(); byId('year-input').select(); }
    else nav?.openPage(id);
  });

  // ---- map ----
  const routes = createHistory({ onPop: (data) => restore(data) });
  const pending = h('button', { class: 'btn data-warning', hidden: !failed, onclick: () => location.reload() }, t('data.retry'));
  document.body.append(pending);
  window.addEventListener('atlas-data-error', () => { pending.hidden = false; });
  const made = startMap(url, panel);
  const { map } = made;
  camera = made.camera;
  const rememberCamera = () => {
    const c = map.getCenter().wrap();
    state.camera = { lon: c.lng, lat: c.lat, zoom: map.getZoom() };
  };
  rememberCamera();
  map.on('moveend', () => { rememberCamera(); panel.view()?.refreshLinks?.(); routes.replace(); });
  const zoom = zoomButtons(byId('zoom'), { map });
  await Promise.all([made.loaded, stateNames]);
  const layers = createLayers(map, { legend });

  const settings = createSettings({
    layers, camera, bar,
    async redraw() {
      for (const part of [top, bar, legend, menu, notice, zoom]) part.render();
      pageTexts();
      map.getCanvas().setAttribute('aria-label', t('map.label'));
      routes.replace();
      await Promise.all([layers.redrawText(), nav.render({ move: false })]);
    },
  });
  nav = createNavigation({ map, camera, layers, panel, routes, bar, search, menu: () => menu, settings: () => settings });

  /** Back and forward buttons of the browser. */
  function restore(data) {
    const parsed = parseUrl();
    if (parsed.theme !== state.theme) { state.theme = parsed.theme; legend.render(); layers.refresh(); }
    bar.stop();
    map.stop();
    if (parsed.lon !== null && parsed.lat !== null) {
      map.jumpTo({ center: [parsed.lon, parsed.lat], zoom: parsed.zoom ?? map.getZoom() });
    } else if (data?.view?.geo) {
      map.jumpTo({ center: [data.view.lon, data.view.lat], zoom: 4.2 });
    }
    if (parsed.year !== null) setYear(parsed.year);
    state.view = data && 'view' in data ? data.view : parsed.view;
    if (parsed.lang && parsed.lang !== state.lang) settings.setLanguage(parsed.lang);
    else nav.render({ move: false });
  }

  // ---- reactions ----
  on('year', () => {
    bar.update();
    panel.view()?.onYear?.(state.year);
    routes.replace();
    layers.yearChanged();
  });
  onSystemMotionChange(() => settings.systemMotionChanged());
  // Links that leave the atlas (other sites, e-mail, licence texts) open in a new tab.
  document.addEventListener('click', (event) => {
    const a = event.target.closest?.('a[href]');
    if (!a) return;
    const url = new URL(a.getAttribute('href'), location.href);
    const outside = url.protocol === 'mailto:' || url.pathname.endsWith('.txt') || (/^https?:$/.test(url.protocol) && url.origin !== location.origin);
    if (outside) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
  }, true);
  bindHover(layers);
  // Early periods look empty: say why.
  const early = byId('early-note');
  const earlyNote = () => { early.hidden = state.year >= -1000; early.textContent = early.hidden ? '' : t('early.note'); };
  on('year', earlyNote);
  earlyNote();
  bindInteractions(map, {
    stackOf: layers.dots.stack,
    onRecord: (id, point) => nav.openRecord(id, { point }),
    onRecords: (dots, point) => nav.openChooser(dots, point),
    onPoint: (point) => nav.openHere(point),
    onSky: () => { if (state.view) nav.close(); },
  });
  document.addEventListener('keydown', (event) => {
    const typing = event.target.closest?.('input, textarea, select');
    if (event.key === 'Escape' && !event.defaultPrevented && !typing && state.view && !menu.isOpen()) nav.close();
    if (event.key === '/' && !typing) { event.preventDefault(); search.focus(); }
  });
  byId('skip-link').addEventListener('click', (event) => { event.preventDefault(); byId('year-input').focus(); });
  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => camera.settle(), 150);
  });

  // ---- first picture: territories first, then everything else ----
  bar.update();
  layers.place();
  notice.render();
  const first = layers.refresh();
  first.then(() => byId('loading').classList.add('is-done'));
  density().then((d) => bar.setDensity(d?.total || null));
  if (getPref('modern')) layers.setModern(true);
  await first;
  const shown = state.view ? nav.render({ move: url.lon === null }) : null;
  if (innerWidth >= 820 && !navigator.connection?.saveData) {
    (window.requestIdleCallback || setTimeout)(() => layers.updateSky());
  }
  await shown;
  await painted(map);
  routes.replace();

  // What the test hooks (window.__atlas) are made of.
  return {
    map,
    state: () => {
      const c = map.getCenter().wrap();
      return { year: state.year, lon: c.lng, lat: c.lat, zoom: map.getZoom(), id: state.view?.type === 'entry' ? state.view.id : null, lang: state.lang };
    },
    setYear: async (y) => {
      setYear(y);
      await layers.schedule();
      await panel.view()?.ready;
    },
    openEntry: (id) => nav.openRecord(id),
    clickAt: (lon, lat) => nav.openHere([lon, lat]),
    flyTo: (lon, lat, zoom) => camera.flyTo(lon, lat, zoom),
  };
}
