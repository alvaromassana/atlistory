// Non-linear time scale: recent centuries get more room. Positions go from 0 to 1.
import { toAstro, fromAstro, clampYear, MIN_YEAR, MAX_YEAR } from '../shared.js';

const ANCHORS = [
  [MIN_YEAR, 0], [-2000, 0.07], [-1000, 0.13], [-500, 0.19], [1, 0.26], [500, 0.33], [1000, 0.41],
  [1300, 0.48], [1500, 0.56], [1700, 0.65], [1800, 0.73], [1900, 0.82], [1950, 0.89], [2000, 0.96], [MAX_YEAR, 1],
].map(([y, p]) => [toAstro(y), p]);

export function yearToPos(year) {
  const y = toAstro(year);
  for (let i = 1; i < ANCHORS.length; i++) {
    const [y1, p1] = ANCHORS[i];
    if (y <= y1) {
      const [y0, p0] = ANCHORS[i - 1];
      return Math.max(0, p0 + ((y - y0) / (y1 - y0)) * (p1 - p0));
    }
  }
  return 1;
}

export function posToYear(position) {
  const p = Math.max(0, Math.min(1, position));
  for (let i = 1; i < ANCHORS.length; i++) {
    const [y1, p1] = ANCHORS[i];
    if (p <= p1) {
      const [y0, p0] = ANCHORS[i - 1];
      return clampYear(fromAstro(Math.round(y0 + ((p - p0) / (p1 - p0)) * (y1 - y0))));
    }
  }
  return MAX_YEAR;
}

/** Size of one "previous / next / play" step: finer where there is more detail. */
export function stepFor(year) {
  if (year >= 1000) return 1;
  if (year >= 1) return 5;
  if (year >= -1000) return 10;
  return 50;
}

/** Year labels under the scale. Lower rank wins when there is no room for all. */
export const TICKS = [
  { year: -3000, edge: 'is-first', rank: 1 }, { year: -2000, rank: 8 }, { year: -1000, rank: 7 }, { year: 1, rank: 2 },
  { year: 500, rank: 9 }, { year: 1000, rank: 3 }, { year: 1500, rank: 4 }, { year: 1800, rank: 5 }, { year: 1900, rank: 10 },
  { year: 2000, edge: 'is-last', rank: 6 },
];
