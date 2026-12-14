// Colours of the map. Territory washes only tell neighbours apart: they carry no meaning.
export const MAP = {
  ocean: '#2b4c63',
  oceanGlow: '#7da4b4',
  land: '#e7d6ae',
  ink: '#3b2a19',
  water: '#4a748a',
  paper: '#f6ecd2',
  brass: '#c8a052',
};

export const WASH = ['#b8603c', '#5a8a6e', '#b58a28', '#5f77ac', '#a0587a', '#46908f',
  '#8a6a42', '#7d9143', '#8466a6', '#c07a45', '#a85560', '#487aa0'];

/** Dot colour by group of record kind. Same treatment for every side of anything. */
export const KIND_GROUPS = [
  { id: 'conflict', color: '#7c3524', kinds: ['war', 'battle', 'siege', 'revolt'] },
  { id: 'agreement', color: '#1f6b66', kinds: ['treaty'] },
  { id: 'people', color: '#5b4490', kinds: ['born', 'died'] },
  { id: 'founding', color: '#a87812', kinds: ['founded', 'monument', 'organisation', 'party'] },
  { id: 'creation', color: '#a0346a', kinds: ['work', 'invention'] },
  { id: 'culture', color: '#5d7d2c', kinds: ['culture'] },
  { id: 'travel', color: '#1f5c96', kinds: ['voyage'] },
  { id: 'nature', color: '#6d6458', kinds: ['disaster', 'epidemic'] },
  { id: 'other', color: '#33261a', kinds: ['event'] },
];

export function matchesTheme(item, theme) {
  if (!theme) return true;
  if (theme === 'borders') return false;
  const group = KIND_GROUPS.find(g => g.kinds.includes(item.k));
  return (group?.id || (item.k === 'union' ? 'agreement' : 'other')) === theme;
}

export const kindColor = (kind) => (KIND_GROUPS.find((g) => g.kinds.includes(kind)) || KIND_GROUPS.at(-1)).color;

export const RELATION_COLORS = { war: '#a23b25', treaty: '#147a6c', voyage: '#1f5aa8', union: '#75438f' };
