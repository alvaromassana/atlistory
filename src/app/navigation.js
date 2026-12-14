// What the panel shows, and the actions that change it (open a record, "here", a page...).
import { state, setYear } from '../core/store.js';
import { t, pick } from '../core/i18n.js';
import { shareUrl, CONTENT_PAGES, privatePoint } from '../core/url.js';
import { bucketOf } from '../shared.js';
import { relations as loadRelations } from '../data/atlas.js';
import { polityByQ, statePoint } from '../data/query.js';
import { placeKind } from '../data/moment.js';
import { relationPoints } from '../map/relations-layer.js';
import { viewFactory, selectedId } from './views.js';
import { stopSpeaking } from '../ui/speech.js';

const isMobile = () => window.innerWidth < 820;
const keyboardUser = () => !!document.activeElement?.matches?.(':focus-visible');

export function createNavigation({ map, camera, layers, panel, routes, bar, search, menu, settings }) {
  let token = 0;

  /** The camera move that goes with a screen when nothing more specific was asked. */
  function frame(descriptor, view, move) {
    if (descriptor.type === 'here' || descriptor.type === 'chooser') {
      if (move) camera.reveal(view.point, { force: isMobile() }); else camera.settle();
    } else if (descriptor.type === 'entry') {
      if (view.point && move) camera.reveal(view.point); else camera.settle();
    } else if (descriptor.type !== 'story') camera.settle(); // stories move the camera themselves
  }

  /** Once a record has loaded: title, pin and, if not done yet, a look at it. */
  async function showRecord(descriptor, view, mine, move) {
    const { record } = view.data;
    document.title = `${pick(record.name)} · Atlistory`;
    // States are highlighted by their outline; everything else gets a pin.
    const isState = record.k === 'polity';
    const point = isState ? await statePoint(descriptor.id, state.year) : view.point || record.coords;
    if (mine !== token) return;
    layers.setPin(isState ? null : point);
    if (move && point && (isState || !view.point)) await camera.reveal(point);
  }

  /**
   * Draws the panel for state.view. Resolves when its content is there.
   * `go` is a camera move that goes with this screen; it replaces the automatic one
   * (two moves started one after the other would cancel each other).
   */
  async function render({ focus = false, move = true, go = null } = {}) {
    const mine = ++token;
    const descriptor = state.view;
    stopSpeaking();
    // Stories draw their own path; any other screen starts without one.
    if (descriptor?.type !== 'story') layers.setStoryLine(null);
    if (!descriptor) {
      const was = panel.isOpen();
      panel.hide();
      layers.setPin(null);
      document.title = t('app.title');
      await layers.setSelection(null);
      if (was) await camera.settle();
      return;
    }
    let factory;
    try { factory = await viewFactory(descriptor.type); }
    catch {
      if (mine === token) {
        routes.flush();
        window.dispatchEvent(new Event('atlas-data-error'));
      }
      return;
    }
    if (mine !== token) return;
    if (!factory) { state.view = null; await render(); return; }
    const view = factory(descriptor, { ...actions, restoring: !move });
    panel.show(view, { canBack: routes.canBack(), focus });
    search.close();
    layers.setPin(view.point, view.pinVariant);
    const selection = layers.setSelection(selectedId(descriptor));
    if (go) go();
    else frame(descriptor, view, move);

    await view.ready;
    if (mine !== token) return;
    if (descriptor.type === 'entry' && view.data) await showRecord(descriptor, view, mine, move && !go);
    else document.title = t('app.title');
    await selection;
  }

  /** Changes what the panel shows and records it in the history. */
  function navigate(descriptor, options = {}) {
    const previous = state.view;
    if (!previous && !descriptor) return Promise.resolve();
    routes.flush();
    state.view = descriptor;
    // Clicking from point to point replaces the screen instead of piling them up.
    const swap = descriptor?.type === 'here' && previous?.type === 'here';
    if (swap) routes.replace(); else routes.push(previous);
    if (Number.isFinite(options.year) && setYear(options.year)) routes.flush();
    return render(options);
  }

  const close = () => navigate(null);
  const back = () => (routes.canBack() ? routes.back() : close());

  function openRecord(id, hint = {}, { go, year = hint.year } = {}) {
    if (state.view?.type === 'entry' && state.view.id === id) {
      if (Number.isFinite(year)) setYear(year);
      go?.();
      return panel.view()?.ready || Promise.resolve();
    }
    bar.stop();
    const from = state.view?.type === 'story' ? { step: state.view.step, total: state.view.total } : null;
    return navigate({ type: 'entry', id, from, name: hint.name, point: hint.point }, { focus: keyboardUser(), go, year });
  }

  function openHere([lon, lat], year) {
    bar.stop();
    menu().close({ restoreFocus: false });
    return navigate({ type: 'here', lon, lat, geo: state.privateCamera }, { focus: keyboardUser(), year });
  }

  function openChooser(dots, [lon, lat]) {
    const list = dots.slice(0, 40).map(({ id, k, y, prec, name, at }) => ({ id, k, y, prec, name, at }));
    return navigate({ type: 'chooser', lon, lat, dots: list });
  }

  function openPlace(descriptor, { fly = false } = {}) {
    if (fly && !descriptor.geo) descriptor = { ...descriptor, manual: true };
    const go = descriptor.lon !== undefined && (fly || descriptor.geo) ? () => camera.flyTo(descriptor.lon, descriptor.lat, 4.2) : null;
    return navigate({ type: 'place', ...descriptor }, { focus: true, go });
  }

  /** `id` is a menu entry: a content page or one of the tools. */
  function openPage(id) {
    bar.stop();
    if (['compare', 'read', 'classroom'].includes(id)) {
      location.assign('/' + id + '/?lang=' + state.lang + '&y=' + state.year);
      return;
    }
    const descriptor = CONTENT_PAGES.includes(id) ? { type: 'page', page: id }
      : id === 'place' && state.view?.type !== 'place' ? { type: 'place' }
      : { type: id };
    return navigate(descriptor, { focus: true });
  }

  function openRelation(relation) {
    const points = relationPoints(relation);
    return openRecord(relation.q, { name: pick(relation.n) }, { go: points.length > 1 ? () => camera.fit(points) : null });
  }

  async function showOnMap(id, record, polity) {
    // A country of today keeps the year on screen; a state only moves it when the year is outside its own.
    const country = (await placeKind(id)) === 'country';
    const from = polity?.from ?? record.start?.y;
    const to = polity?.to ?? record.end?.y ?? record.start?.y;
    if (!country && Number.isFinite(from) && (state.year < from || state.year > (to ?? from))) setYear(from);
    if (record.k === 'person' && record.coords && record.deathCoords) {
      layers.setStoryLine([record.coords, record.deathCoords]);
      return camera.fit([record.coords, record.deathCoords]);
    }
    const relation = (await loadRelations(bucketOf(state.year).id)).find((r) => r.q === id);
    const points = relation ? relationPoints(relation) : [];
    if (points.length > 1) return camera.fit(points);
    const isState = record.k === 'polity' || !!polity;
    const point = isState ? (await statePoint(id, state.year)) || record.coords : record.coords || polity?.lp;
    if (point) await camera.flyTo(point[0], point[1], isState ? 3 : 4.5);
  }

  async function openSearchResult(result) {
    if (result.type === 'year') { setYear(result.year); return; }
    if (result.type === 'place') {
      const p = result.place;
      openPlace({ lon: p.p[0], lat: p.p[1], name: result.name, q: p.q }, { fly: true });
      return;
    }
    // A state is shown in a year for which there are borders of it; a country of today in the year on screen.
    const country = result.q ? (await placeKind(result.q)) === 'country' : false;
    const drawn = result.type === 'polity' ? result : result.q ? await polityByQ(result.q) : null;
    const isState = result.type === 'polity' || result.k === 'polity' || !!drawn;
    const years = isState ? drawn : null;
    let year = state.year;
    if (!country && years && (state.year < years.from || state.year > years.to)) year = years.from;
    else if (!country && !isState && Number.isFinite(result.y)) year = result.y;
    const point = isState && result.q ? await statePoint(result.q, year) : result.p || years?.lp;
    const zoom = isState ? 3 : Math.max(map.getZoom(), 3.2);
    const go = point ? () => camera.flyTo(point[0], point[1], zoom) : null;
    if (result.q) openRecord(result.q, { name: result.name, point: isState ? undefined : point }, { go, year });
    else go?.();
  }

  /** Everything a view may ask the application to do. */
  const actions = {
    year: () => state.year,
    setYear: (y) => setYear(y),
    openRecord,
    openHere,
    openPlace,
    openPage,
    openStory: (id) => navigate({ type: 'story', id, step: 0 }),
    back,
    updateStoryStep: (step, total, paused = false) => { if (state.view?.type === 'story') { state.view = { ...state.view, step, total, paused }; routes.replace(); } },
    flyTo: (lon, lat, zoom) => camera.flyTo(lon, lat, zoom),
    showOnMap,
    setStoryLine: (line) => layers.setStoryLine(line),
    shareUrl: (overrides) => shareUrl(state, overrides),
    privatePoint: (view) => privatePoint(state, view),
    usePrivatePosition: () => { state.privateCamera = true; },
    setSetting: (key, value) => settings().set(key, value),
    setLanguage: (code) => settings().setLanguage(code),
  };

  return { render, navigate, close, back, openRecord, openHere, openChooser, openPlace, openPage, openRelation, openSearchResult };
}
