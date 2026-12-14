// Several records under one click: let the person choose.
import { h } from '../util/dom.js';
import { t, formatNumber, getLang } from '../core/i18n.js';
import { formatCoords } from '../util/geometry.js';
import { heading, recordList } from './common.js';
import { byYear } from '../data/query.js';

export function chooserView(descriptor, ctx) {
  const items = descriptor.dots.map((d) => ({ i: d.id, k: d.k, y: d.y, prec: d.prec, n: d.name, p: d.at || [descriptor.lon, descriptor.lat] }));
  const el = h('div', { class: 'view', testid: 'chooser' },
    heading(t('chooser.title', { n: formatNumber(items.length) })),
    h('p', { class: 'view-sub' }, formatCoords([descriptor.lon, descriptor.lat], getLang())),
    recordList(items.sort(byYear), ctx, { distance: false, size: 20 }),
    h('div', { class: 'actions' }, h('button', {
      type: 'button', class: 'btn', onclick: () => ctx.openHere([descriptor.lon, descriptor.lat]),
    }, t('chooser.here'))));
  return { el, ready: Promise.resolve(), point: [descriptor.lon, descriptor.lat], pinVariant: 'pin-here' };
}
