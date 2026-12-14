import { h } from './util/dom.js';
import { loadLanguage, t } from './core/i18n.js';
import { getPref } from './core/prefs.js';
import { copyText } from './ui/share.js';

export const params = new URLSearchParams(location.search);
const requested = params.get('lang');
export const lang = ['es', 'en'].includes(requested) ? requested : getPref('lang') || (/^es\b/i.test(navigator.language) ? 'es' : 'en');
export const tr = (es, en) => lang === 'es' ? es : en;
export const work = document.querySelector('#work');
export const status = document.querySelector('#status');
export const button = (text, onclick, props) => h('button', { type: 'button', onclick, ...props }, text);
export const link = (href, text) => h('a', { href }, text);
export const atlas = (query, text) => link('/?' + new URLSearchParams({ lang, ...query }), text);
export const copy = () => button(t('action.share'), () => copyText(location.href), { class: 'primary', testid: 'copy' });
export function retry() {
  status.replaceChildren(button(t('data.retry'), () => location.reload()));
}
export async function setup(id) {
  window.addEventListener('atlas-data-error', retry);
  await loadLanguage(lang);
  document.title = t('menu.' + id) + ' · Atlistory';
  document.querySelector('h1').textContent = t('menu.' + id);
  document.querySelector('nav').replaceChildren(atlas({}, 'Atlistory'),
    ...['read','compare','classroom'].filter(key => key !== id).map(key => link('/' + key + '/?lang=' + lang, t('menu.' + key))),
    link(tr('/es/maps/', '/maps/'), tr('Mapas históricos','Historical maps')),
    button(tr('English','Español'), () => {
      const url = new URL(location.href);
      url.searchParams.set('lang', tr('en','es'));
      location.assign(url);
    }));
}
