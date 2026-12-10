// The time bar: year label, typed year, play, previous/next, draggable scale and density strip.
import { BUCKETS, addYears, clampYear, MIN_YEAR, MAX_YEAR } from '../shared.js';
import { h } from '../util/dom.js';
import { icon } from '../util/icons.js';
import { t } from '../core/i18n.js';
import { parseYear, yearText, shortYear } from '../text/dates.js';
import { yearToPos, posToYear, stepFor, TICKS } from './timescale.js';
import { toast } from './toast.js';

export function timebar(root, { getYear, setYear }) {
  let parts = null;
  let totals = null;
  let playing = 0;

  const step = (direction) => {
    const year = getYear();
    // Look at the neighbour so the step is symmetrical at era limits.
    const size = stepFor(direction < 0 ? addYears(year, -1) : year);
    setYear(addYears(year, direction * size));
  };

  function stop() {
    if (!playing) return;
    clearInterval(playing);
    playing = 0;
    paintPlay();
  }

  function togglePlay() {
    if (playing) return stop();
    if (getYear() >= MAX_YEAR) setYear(MIN_YEAR);
    playing = setInterval(() => {
      if (getYear() >= MAX_YEAR || document.hidden) return stop();
      step(1);
    }, 900);
    paintPlay();
  }

  function paintPlay() {
    if (!parts) return;
    const label = t(playing ? 'time.pause' : 'time.play');
    parts.play.replaceChildren(icon(playing ? 'pause' : 'play'));
    parts.play.setAttribute('aria-label', label);
    parts.play.title = label;
    parts.year.setAttribute('aria-live', playing ? 'off' : 'polite');
  }

  function iconButton(name, labelKey, onClick, testid) {
    return h('button', { type: 'button', class: 'icon-btn', 'aria-label': t(labelKey), title: t(labelKey), onclick: onClick, testid }, icon(name));
  }

  function submit(event) {
    event.preventDefault();
    const value = parts.input.value;
    if (!value.trim()) return;
    const parsed = parseYear(value);
    if (!parsed) {
      parts.input.setAttribute('aria-invalid', 'true');
      toast(t('time.invalid'));
      return;
    }
    stop();
    parts.input.removeAttribute('aria-invalid');
    parts.input.value = '';
    if (parsed.clamped) toast(t('time.clamped', { from: yearText(MIN_YEAR), to: yearText(MAX_YEAR) }));
    setYear(parsed.year);
    parts.input.blur();
  }

  function drag(track) {
    let active = false;
    const move = (event) => {
      const box = track.getBoundingClientRect();
      setYear(posToYear((event.clientX - box.left) / box.width), { scrubbing: true });
    };
    track.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      stop();
      active = true;
      track.setPointerCapture(event.pointerId);
      move(event);
      parts.handle.focus({ preventScroll: true });
      event.preventDefault();
    });
    const end = () => { active = false; };
    track.addEventListener('pointermove', (event) => {
      if (!active) return;
      // The release can happen outside the bar or the window and never reach us: ask the mouse.
      if (!(event.buttons & 1)) { end(); return; }
      move(event);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) track.addEventListener(type, end);
    window.addEventListener('pointerup', end);
    window.addEventListener('blur', end);
  }

  function key(event) {
    const year = getYear();
    const small = event.shiftKey ? 10 : 1;
    const moves = {
      ArrowLeft: () => addYears(year, -small), ArrowDown: () => addYears(year, -small),
      ArrowRight: () => addYears(year, small), ArrowUp: () => addYears(year, small),
      PageDown: () => addYears(year, -100), PageUp: () => addYears(year, 100),
      Home: () => MIN_YEAR, End: () => MAX_YEAR,
    };
    if (!moves[event.key]) return;
    event.preventDefault();
    stop();
    setYear(clampYear(moves[event.key]()));
  }

  function drawDensity() {
    const canvas = parts?.density;
    if (!canvas) return;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    const ctx = canvas.getContext('2d');
    ctx.scale(ratio, ratio);
    if (!totals) return;
    // Records per pixel, on a logarithmic height.
    const bars = BUCKETS.map((b) => {
      const x0 = yearToPos(b.from) * width;
      const x1 = yearToPos(b.to) * width;
      return { x0, x1: Math.max(x1, x0 + 1), v: Math.log1p((totals[b.id] || 0) / Math.max(1, x1 - x0)) };
    });
    const max = Math.max(...bars.map((b) => b.v), 0.001);
    ctx.fillStyle = 'rgba(200,160,82,0.42)';
    for (const bar of bars) {
      if (!bar.v) continue;
      const hh = Math.max(2, (bar.v / max) * (height - 3));
      ctx.fillRect(bar.x0, height - hh - 1, Math.max(1, bar.x1 - bar.x0 - 0.6), hh);
    }
  }

  /** Hides the tick labels that would run into each other at this width. Edges and round years first. */
  function fitTicks() {
    if (!parts) return;
    const labels = [...parts.ticks.children];
    const order = [...labels].sort((a, b) => Number(a.dataset.rank) - Number(b.dataset.rank));
    const taken = [];
    for (const label of labels) label.style.visibility = '';
    for (const label of order) {
      const box = label.getBoundingClientRect();
      if (taken.some((other) => box.left < other.right + 8 && box.right > other.left - 8)) label.style.visibility = 'hidden';
      else taken.push(box);
    }
  }

  function update() {
    if (!parts) return;
    const year = getYear();
    const text = yearText(year);
    const [number, ...era] = text.split(' ');
    parts.year.replaceChildren(number, ...(era.length ? [h('small', null, ` ${era.join(' ')}`)] : []));
    parts.handle.style.left = `${yearToPos(year) * 100}%`;
    parts.handle.setAttribute('aria-valuenow', String(year));
    parts.handle.setAttribute('aria-valuetext', text);
  }

  function render() {
    const handle = h('button', {
      type: 'button', class: 'tb-handle', role: 'slider', 'aria-label': t('time.slider'),
      'aria-valuemin': MIN_YEAR, 'aria-valuemax': MAX_YEAR, onkeydown: key, testid: 'year-slider',
    });
    const density = h('canvas', { class: 'tb-density', 'aria-hidden': 'true' });
    const track = h('div', { class: 'tb-track', title: t('time.density') }, density, h('div', { class: 'tb-rail', 'aria-hidden': 'true' }), handle);
    const play = h('button', { type: 'button', class: 'icon-btn', onclick: togglePlay, testid: 'play-button' });
    const input = h('input', {
      id: 'year-input', class: 'tb-input', type: 'text', inputmode: 'text', autocomplete: 'off', spellcheck: 'false',
      enterkeyhint: 'go', maxlength: 24, placeholder: t('time.placeholder'), 'aria-label': t('time.inputLabel'), testid: 'year-input',
      oninput: (e) => e.target.removeAttribute('aria-invalid'),
    });
    const year = h('div', { class: 'tb-year', testid: 'year-label', 'aria-live': 'polite' });
    const ticks = h('div', { class: 'tb-ticks', 'aria-hidden': 'true' }, TICKS.map((tick) => {
      const label = h('span', { class: `tb-tick ${tick.edge || ''}`, 'data-rank': tick.rank }, tick.year === 1 ? yearText(1) : shortYear(tick.year));
      label.style.left = `${yearToPos(tick.year) * 100}%`;
      return label;
    }));
    parts = { handle, density, track, play, input, year, ticks };
    root.setAttribute('aria-label', t('time.label'));
    root.replaceChildren(
      h('div', { class: 'tb-controls' },
        iconButton('prev', 'time.previous', () => { stop(); step(-1); }, 'prev-button'),
        play,
        iconButton('forward', 'time.next', () => { stop(); step(1); }, 'next-button')),
      year,
      h('form', { class: 'tb-form', onsubmit: submit },
        input, h('button', { type: 'submit', class: 'tb-go', testid: 'year-go', 'aria-label': t('time.go'), title: t('time.go') }, icon('next'))),
      h('div', { class: 'tb-scale' }, track, ticks),
    );
    drag(track);
    observer.disconnect();
    observer.observe(track);
    paintPlay();
    update();
    requestAnimationFrame(redraw);
  }

  const redraw = () => { drawDensity(); fitTicks(); };
  const observer = new ResizeObserver(redraw);
  observer.observe(root);
  return { render, update, stop, setDensity(value) { totals = value; drawDensity(); }, isPlaying: () => !!playing };
}
