// Cached fetching. A missing file (404) is "no data"; a broken or partly written file is retried later.
const cache = new Map();

async function request(url, read) {
  const path = url.startsWith('data/') ? '/' + url + '?edition=20261214' : url;
  const response = await fetch(path);
  if (response.status === 404 && !/^data[\/](?:density|polities|drawn|entries[\/]|borders[\/]|items[\/]|stories[\/]index|geo[\/])/.test(url)) return null;
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return read(response);
}

function cached(url, read, strict = false) {
  if (!cache.has(url)) {
    cache.set(url, request(url, read).then(value => {
      if (value === null && strict) throw new Error('Missing index');
      return value;
    }).catch((error) => {
      console.warn('Could not read', url, error.message);
      cache.delete(url);
      if (strict) throw error;
      window.dispatchEvent(new Event('atlas-data-error'));
      return null;
    }));
  }
  return cache.get(url);
}

export const requiredList = async url => {
  const data = await cached(url, r => r.json(), true);
  if (!Array.isArray(data)) { cache.delete(url); throw new Error('Invalid index'); }
  return data;
};
export const getJson = (url) => cached(url, (r) => r.json());
export const forget = (url) => cache.delete(url);
export const getText = (url) => cached(url, (r) => r.text());
