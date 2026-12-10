// Map labels drawn on a canvas and registered as images, so no glyph server is needed.
// MapLibre then declutters them like any other icon.
import { getPref } from '../core/prefs.js';
import { MAP } from './palette.js';

const SERIF = '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif';
const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

const STYLES = {
  polityBig: { font: `600 {size}px ${SERIF}`, size: 15, color: '#2f2013', spacing: 0.6, wrap: 15, halo: 'rgba(246,236,210,0.92)' },
  polity: { font: `600 {size}px ${SERIF}`, size: 13.5, color: '#2f2013', spacing: 0.2, wrap: 15, halo: 'rgba(246,236,210,0.92)' },
  record: { font: `500 {size}px ${SANS}`, size: 13, color: '#22180e', spacing: 0, wrap: 20, lines: 2, halo: 'rgba(250,243,224,0.95)' },
  relation: { font: `600 {size}px ${SANS}`, size: 13, color: '#241a10', spacing: 0, wrap: 24, plate: true },
};

function wrapText(text, max, most = 3) {
  const lines = [''];
  for (const word of String(text).split(/\s+/)) {
    const line = lines.at(-1);
    if (!line) lines[lines.length - 1] = word;
    else if (`${line} ${word}`.length <= max) lines[lines.length - 1] = `${line} ${word}`;
    else lines.push(word);
  }
  if (lines.length > most) { lines.length = most; lines[most - 1] = `${lines[most - 1]}…`; }
  return lines.map((l) => (l.length > max + 8 ? `${l.slice(0, max + 6)}…` : l));
}

const canvas = document.createElement('canvas');
const ctx = canvas.getContext('2d', { willReadFrequently: true });

function draw(text, style, ratio, stripe) {
  const scale = getPref('textScale') || 1;
  const size = style.size * scale;
  const lines = wrapText(text, style.wrap, style.lines);
  const lineHeight = size * 1.12;
  const font = style.font.replace('{size}', size);
  const setFont = () => { ctx.font = font; ctx.letterSpacing = `${style.spacing}px`; };
  setFont();
  const pad = style.plate ? 8 : 4;
  const width = Math.ceil(Math.max(...lines.map((l) => ctx.measureText(l).width)) + pad * 2 + (style.plate ? 4 : 0));
  const height = Math.ceil(lines.length * lineHeight + pad * 2 - (style.plate ? 4 : 0));
  canvas.width = Math.ceil(width * ratio);
  canvas.height = Math.ceil(height * ratio);
  ctx.scale(ratio, ratio);
  setFont();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (style.plate) {
    ctx.fillStyle = 'rgba(247,238,214,0.95)';
    ctx.strokeStyle = stripe || MAP.ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(1, 1, width - 2, height - 2, 7);
    ctx.fill();
    ctx.stroke();
  }
  const top = (height - lines.length * lineHeight) / 2;
  lines.forEach((line, i) => {
    const y = top + lineHeight * (i + 0.55);
    if (style.halo) {
      ctx.strokeStyle = style.halo;
      ctx.lineWidth = 3.5;
      ctx.lineJoin = 'round';
      ctx.strokeText(line, width / 2, y);
    }
    ctx.fillStyle = style.color;
    ctx.fillText(line, width / 2, y);
  });
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

const LIMIT = 700; // label images kept; the least recently used go first
const recent = new Set();

function register(map, id, text, styleName, stripe) {
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  map.addImage(id, draw(text, STYLES[styleName], ratio, stripe), { pixelRatio: ratio });
}

/** Returns the id of the image for this label, creating it the first time. */
export function labelImage(map, text, styleName, stripe = '') {
  const id = `label|${styleName}|${getPref('textScale') || 1}|${stripe}|${text}`;
  recent.delete(id);
  recent.add(id);
  if (!map.hasImage(id)) register(map, id, text, styleName, stripe);
  if (recent.size > LIMIT) {
    for (const old of recent) {
      if (recent.size <= LIMIT * 0.8) break;
      recent.delete(old);
      if (map.hasImage(old)) map.removeImage(old);
    }
  }
  return id;
}

/** If the map still asks for a label that was dropped, draw it again. */
export function restoreMissingLabels(map) {
  map.on('styleimagemissing', ({ id }) => {
    const [kind, styleName, , stripe, ...text] = String(id).split('|');
    if (kind === 'label' && STYLES[styleName] && !map.hasImage(id)) register(map, id, text.join('|'), styleName, stripe);
  });
}

/** Small arrow head, used only on voyage lines. Points north before rotation. */
export function addArrowImage(map, color) {
  const ratio = 2;
  canvas.width = canvas.height = 16 * ratio;
  ctx.scale(ratio, ratio);
  ctx.beginPath();
  ctx.moveTo(8, 1.5);
  ctx.lineTo(14, 13);
  ctx.lineTo(8, 10);
  ctx.lineTo(2, 13);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.strokeStyle = MAP.paper;
  ctx.lineWidth = 1.2;
  ctx.fill();
  ctx.stroke();
  map.addImage('arrow', ctx.getImageData(0, 0, canvas.width, canvas.height), { pixelRatio: ratio });
}
