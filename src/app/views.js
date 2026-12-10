// Which view draws each kind of selection.
import { hereView } from '../views/here.js';
import { entryView } from '../views/entry.js';
import { chooserView } from '../views/chooser.js';

// The rest is loaded only when first opened.
const LAZY = {
  place: () => import('../views/place.js').then((m) => m.placeView),
  stories: () => import('../views/stories.js').then((m) => m.storiesView),
  story: () => import('../views/stories.js').then((m) => m.storyPlayerView),
  page: () => import('../views/pages.js').then((m) => m.pageView),
  report: () => import('../views/pages.js').then((m) => m.reportView),
  settings: () => import('../views/settings.js').then((m) => m.settingsView),
  language: () => import('../views/settings.js').then((m) => m.languageView),
};
const READY = { here: hereView, entry: entryView, chooser: chooserView };

export async function viewFactory(type) {
  if (READY[type]) return READY[type];
  return LAZY[type] ? LAZY[type]() : null;
}

/** Id of the record or territory the view is about, to highlight it on the map. */
export const selectedId = (view) => (view?.type === 'entry' ? view.id : null);
