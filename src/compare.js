import { h } from './util/dom.js';
import { t, recordName } from './core/i18n.js';
import { addYears, clampYear, MIN_YEAR, MAX_YEAR } from './shared.js';
import { formatDate, yearText } from './text/dates.js';
import { createMap } from './map/map.js';
import { bordersLayer } from './map/borders-layer.js';
import { placePicker } from './ui/place-picker.js';
import { disputedAt, politiesAt, itemsNear, byRank, yearWindow } from './data/query.js';
import { loadPolityNames, polityName } from './data/polity-names.js';
import { work, setup, tr, button, atlas, params, lang, retry, copy } from './workspace.js';

function point(key, fallback) {
  const values = params.get(key)?.split(',').map(Number);
  return values?.length === 2 && Math.abs(values[0]) <= 180 && Math.abs(values[1]) <= 85 ? values : fallback;
}
const year = (key, fallback) => clampYear(Number(params.get(key)) || fallback);
const zoom = key => Math.min(7, Math.max(.3, Number(params.get(key)) || 3.2));
const coordinate = p => p.map(n => Number(n.toFixed(4))).join(',');

async function start() {
  await setup('compare');
  let places = params.get('mode') === 'places';
  const first = point('a', places ? [2.17,41.39] : [15,49]);
  const second = point('b', [-99.131,19.435]);
  const years = [year('y', places ? 1492 : 1914), year('to',1919)];
  const names = [params.get('name') || (places && !params.has('a') ? 'Barcelona' : ''), params.get('name2') || (!params.has('b') ? 'Tenochtitlan' : '')];
  const maps = h('div', { class: 'maps' });
  const panels = h('div', { class: 'grid' });
  const picker = h('div', { class: 'grid' });
  const split = h('input', { type: 'range', min: 0, max: 100, value: 50, 'aria-label': tr('Deslizar la división','Move divider'), oninput: e => maps.style.setProperty('--split', e.target.value + '%') });
  const mode = h('select', { 'aria-label': t('menu.compare'), testid: 'mode' },
    h('option', { value: 'years', selected: !places }, tr('Un lugar en dos fechas','One place, two dates')),
    h('option', { value: 'places', selected: places }, tr('Dos lugares en el mismo año','Two places, one year')));
  const overlay = button(tr('Superponer','Overlay'), () => { maps.classList.toggle('split'); layout(); }, { testid: 'overlay' });
  const inputs = years.map((y,i) => h('input', { type: 'number', min: MIN_YEAR, max: MAX_YEAR, value: y, testid: 'date-'+i,
    onchange: e => {
      const field = e.target;
      years[i] = clampYear(field.valueAsNumber || years[i]);
      field.value = years[i];
      refresh();
    } }));
  const later = h('label', null, tr('Hasta','To'), inputs[1]);
  const example = button('Barcelona / Tenochtitlan · 1492', () => location.assign('/compare/?mode=places&lang='+lang));
  work.append(h('div', { class: 'tools' }, mode, h('label', null, tr('Año','Year'), inputs[0]), later, overlay, copy()),
    h('p', { class: 'muted' }, tr('Usa años negativos para antes de Cristo. Mueve el mapa para consultar el punto central. Las fronteras son aproximadas.',
      'Use negative years for BCE. Pan to explore the centre point. Borders are approximate.')), picker, maps, split, panels,
    h('p', { class: 'tools' }, example, button(tr('Europa · 1914 y 1919','Europe · 1914 and 1919'), () => location.assign('/compare/?lang='+lang)),
      atlas({ page:'sources' }, t('entry.sources'))));
  const boxes = [0,1].map(i => {
    const globe = h('div', { class: 'globe', testid: 'map-'+i });
    const text = h('article', { class: 'card', 'aria-live': 'polite' });
    const search = placePicker({ onPick: p => {
      names[i] = recordName(p);
      boxes[i].map.jumpTo({ center:p.p, zoom:4 });
      refresh();
    } });
    picker.append(search);
    maps.append(globe);
    panels.append(text);
    return { globe, text, search };
  });
  const pending = boxes.map(({ globe }, i) => {
    const [lon,lat] = i && places ? second : first;
    const made = createMap({ container:globe, camera:{ lon, lat, zoom:zoom(i && places ? 'z2' : 'z') },
      padding:{ top:0,bottom:0,left:0,right:0 } });
    boxes[i].map = made.map;
    return made.loaded;
  });
  await Promise.all([...pending,loadPolityNames(lang)]);
  let syncing = false;
  let timer;
  let serial = 0;
  function sync(i) {
    if (places || syncing) return;
    syncing = true;
    const map = boxes[i].map;
    try { boxes[1-i].map.jumpTo({ center:map.getCenter(), zoom:map.getZoom() }); }
    finally { syncing = false; }
  }
  function save() {
    const query = new URLSearchParams({ lang, mode:mode.value, y:years[0], to:years[1] });
    boxes.forEach(({ map },i) => {
      if (i && !places) return;
      query.set(i ? 'b':'a',coordinate(map.getCenter().wrap().toArray()));
      query.set(i ? 'z2':'z',map.getZoom().toFixed(2));
      if (names[i]) query.set(i ? 'name2':'name',names[i].slice(0,100));
    });
    if (maps.classList.contains('split')) query.set('split',split.value);
    history.replaceState(null,'','?'+query);
  }
  async function describe({ map, text, borders },i,token) {
    const p = map.getCenter().wrap().toArray();
    const y = years[places ? 0 : i];
    const radius = yearWindow(y);
    const disputed = await disputedAt(p);
    if (serial !== token) return;
    const [states,events] = await Promise.all([politiesAt(p,y,{disputed:!!disputed,nearest:!disputed}),
      itemsNear(p,addYears(y,-radius),addYears(y,radius),300), borders.show(y)]);
    if (serial !== token) return;
    const rulers = states.rulers.map(polityName).join(', ');
    const title = names[places ? i : 0] || coordinate(p);
    boxes[i].search.querySelector('input').placeholder = title;
    const facts = events.sort(byRank).slice(0,6);
    map.getCanvas().setAttribute('aria-label', title + ' · ' + yearText(y));
    text.replaceChildren(h('h2', null, title + ' · ' + yearText(y)),
      h('p', null, states.nearKm != null && tr('Territorio cercano según el mapa. ','Nearby territory on the map. '), rulers || tr('Sin atribución territorial fiable en este punto.','No reliable territorial attribution at this point.')),
      h('p', { class:'muted' }, tr('En 300 km, hasta ','Within 300 km, up to ') + radius + tr(' años antes o después',' years either side')),
      facts.length ? h('ul',null,facts.map(item => h('li',null,atlas({ id:item.i, y:item.y },formatDate(item)+' · '+recordName(item))))) : t('common.noRecords'),
      h('p',null,atlas({here:coordinate(p),y,z:map.getZoom().toFixed(2)},tr('Consultar punto y fuentes','Explore point and sources'))));
  }
  function refresh() {
    clearTimeout(timer);
    save();
    const token = ++serial;
    boxes.forEach((box,i) => describe(box,i,token).catch(retry));
  }
  boxes.forEach((box,i) => {
    box.borders = bordersLayer(box.map);
    box.map.getCanvas().setAttribute('aria-label', t('map.label').split('.')[0] + ' ' + (i+1));
    box.map.on('movestart', ({ originalEvent }) => { if (originalEvent && !syncing) names[places ? i : 0] = ''; });
    box.map.on('dragstart', () => { names[places ? i : 0] = ''; });
    box.map.on('move', () => sync(i));
    box.map.on('moveend', () => {
      if (syncing) return;
      clearTimeout(timer);
      timer = setTimeout(refresh,160);
    });
  });
  function layout() {
    if (places) maps.classList.remove('split');
    split.hidden = !maps.classList.contains('split');
    overlay.setAttribute('aria-pressed',String(!split.hidden));
    later.hidden = overlay.hidden = places;
    boxes[1].search.hidden = !places;
    boxes.forEach(({search},i) => {
      const field = search.querySelector('input');
      search.querySelector('label span').textContent = places ?
        (i ? tr('Segundo lugar', 'Second place') : tr('Primer lugar', 'First place')) : t('place.label');
      field.placeholder = names[i] || t('place.placeholder');
    });
    boxes.forEach(box => box.map.resize());
    sync(0);
    refresh();
  }
  mode.onchange = () => {
    places = mode.value === 'places';
    if (places) {
      names[1] = 'Tenochtitlan';
      boxes[1].search.querySelector('input').value = '';
      boxes[1].map.jumpTo({center:[-99.131,19.435]});
    }
    layout();
  };
  split.addEventListener('change',save);
  if (!places && params.has('split')) {
    split.value = params.get('split');
    maps.style.setProperty('--split',split.value+'%');
    maps.classList.add('split');
  }
  layout();
}
start().catch(() => {
  work.replaceChildren(h('p',null,tr('No se han podido abrir ambos mapas.','Both maps could not be opened.')),
    h('a',{ href:'/read/?lang='+lang },t('menu.read')));
  retry();
});
