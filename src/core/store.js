// Shared application state and a very small event bus.
import { clampYear } from '../shared.js';

export const DEFAULT_YEAR = 1500;

export const state = {
  year: DEFAULT_YEAR,
  lang: 'en',
  camera: { lon: 12, lat: 30, zoom: null },
  view: null,          // what the panel shows, e.g. { type: 'entry', id: 'Q1' }
  privateCamera: false, // true once the browser location was used: the position stays out of the URL
};

const bus = new Map();

export function on(name, fn) {
  if (!bus.has(name)) bus.set(name, new Set());
  bus.get(name).add(fn);
  return () => bus.get(name).delete(fn);
}

export function emit(name, data) {
  for (const fn of bus.get(name) || []) {
    try { fn(data); } catch (error) { console.error(error); }
  }
}

export function setYear(year, options = {}) {
  const next = clampYear(Number(year));
  if (!Number.isFinite(next) || next === state.year) return false;
  state.year = next;
  emit('year', { year: next, ...options });
  return true;
}
