// Cached fetching. A missing file (404) is "no data"; a broken or partly written file is retried later.
const cache = new Map();

async function request(url, read) {
  const response = await fetch(url);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return read(response);
}

function cached(url, read) {
  if (!cache.has(url)) {
    cache.set(url, request(url, read).catch((error) => {
      console.warn('Could not read', url, error.message);
      cache.delete(url);
      return null;
    }));
  }
  return cache.get(url);
}

export const getJson = (url) => cached(url, (r) => r.json());
export const forget = (url) => cache.delete(url);
export const getText = (url) => cached(url, (r) => r.text());
