// The border source draws states generalised, so near a line it can put a point on the wrong side of it.
// From this year on, today's borders (Natural Earth) are exact enough to tell: where the state drawn at a
// point is not the country of today there, no state is named. Earlier years have no such reference.
export const REFERENCE_FROM = 2012;

/**
 * True when the state(s) drawn at a point are not the country there today.
 * `country` is a country of the Natural Earth layer ({ q, s }: s is its sovereign state), `same` maps ids of
 * border records to the id of the same state in that layer.
 */
export function drawnDisagrees(rulers, country, same = {}) {
  if (!country?.q || !rulers.length) return false;
  const wanted = new Set([country.q, country.s].filter(Boolean));
  return !rulers.some((r) => wanted.has(r.q) || wanted.has(same[r.q]));
}
