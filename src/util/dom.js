// Tiny safe DOM builder. Data text always goes in as text nodes, never as HTML.
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key === 'testid') el.setAttribute('data-testid', value);
    else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2), value);
    else el.setAttribute(key, value === true ? '' : String(value));
  }
  return add(el, ...children);
}

export function add(el, ...children) {
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false || child === '') continue;
    el.append(child.nodeType ? child : String(child));
  }
  return el;
}

/** Only http, https and mailto links coming from data are turned into links. */
export function safeUrl(url) {
  if (typeof url !== 'string' || !url) return null;
  try {
    const u = new URL(url, location.href);
    return ['http:', 'https:', 'mailto:'].includes(u.protocol) ? u.href : null;
  } catch { return null; }
}

/** External link (opens in a new tab). Falls back to plain text if the URL is not acceptable. */
export function extLink(url, text, props = {}) {
  const href = safeUrl(url);
  if (!href) return h('span', props, text);
  return h('a', { ...props, href, target: '_blank', rel: 'noopener noreferrer' }, text);
}

export const isQ = (q) => typeof q === 'string' && /^Q\d+$/.test(q);

export const wikidataUrl = (q) => (isQ(q) ? `https://www.wikidata.org/wiki/${q}` : null);

export function debounce(fn, ms) {
  let timer;
  const wrapped = (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), ms); };
  wrapped.cancel = () => clearTimeout(timer);
  return wrapped;
}
