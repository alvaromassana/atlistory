# Atlistory

**An interactive atlas of world history.** Pick a year, click anywhere on the globe and read who ruled there, what happened nearby and what was happening elsewhere at the same time. Every record shows its source.

Live: **https://atlistory.websalia.com**

Free, no accounts, no cookies and no ads. The only request that leaves the site is an anonymous visit count to our own self-hosted [Umami](https://umami.is) (no cookies, no IP stored); the Content-Security-Policy enforces it, and the counter only runs on atlistory.websalia.com, so your local copy sends nothing. English and Spanish.

## What's inside

- ~93,000 entries (battles, wars, treaties, people, monuments, disasters, voyages...) from 3400 BC to today.
- Historical borders by period, modern countries, rivers and lakes.
- 13 guided stories, a reading mode, adjustable local timelines and thematic filters.
- Compare places or dates, and share classroom routes without accounts.

Parts of the software, the interface texts, the guided stories and the "In short" summaries were written with the help of AI. It has not been reviewed in full by a historian: check the sources before relying on anything, and tell us when something is wrong.

## Run it locally

Serve the generated folder at the root of a static HTTP server. The reproducible edition uses Python 3.10+ and the original data archive. Choose a new output directory for each build.

```bash
git clone https://github.com/alvaromassana/atlistory.git
cd atlistory
# the data (~130 MB compressed, 424 MB unpacked) lives in the GitHub release, not in git
curl -L -o data.tar.zst https://github.com/alvaromassana/atlistory/releases/download/data-2026-12-03/atlistory-data-2026-12-03.tar.zst
echo '286e488bc3918213863f68893fa6e78e04fbf26fa4948ab58bc3941e3af93f8b  data.tar.zst' | sha256sum -c -
mkdir original
tar --zstd -xf data.tar.zst -C original
python3 -B scripts/build.py original/data public
python3 -B scripts/check.py public
python3 -m http.server 8000 --bind 127.0.0.1 --directory public
```

Then open http://127.0.0.1:8000.

## Layout

| Path | What |
|---|---|
| `index.html` | entry point |
| `src/` | the app (MapLibre GL for the map, three.js for the globe) |
| `styles/`, `assets/` | CSS and icons |
| `i18n/` | interface strings (en, es) |
| `content/` | about, sources, neutrality rules, legal pages |
| `vendor/` | MapLibre GL and three.js, with their licences |
| `data/` | generated data (download from the release) |

The publication scripts start from the frozen release. The upstream Wikimedia extraction pipeline is separate and is not included. Do not serve the original archive directly. The edition applies editorial holds, corrects the Spanish title of Q87648388 and the start year of Q2249661, propagates date precision and builds bilingual pages, reading indexes, guided tours and a sitemap. The original source is unchanged. Review the hold rules, counts, edition stamp and guide references before using a new release.

Tour stops are in `tours/routes.txt`. Each line contains a historical year, longitude, latitude, Wikidata IDs and the Spanish and English narratives. `tours/links.json` supplies the records for the original tours. The static subset in `scripts/pages.txt` preserves historical URLs.

## Sources

| Source | Licence | Used for |
|---|---|---|
| [Wikidata](https://www.wikidata.org/) | CC0 1.0 | names, dates, places, relations between items, coordinates |
| [Wikipedia (English)](https://en.wikipedia.org/) | CC BY-SA 4.0 | lead sections (shortened where marked) and the sides listed in infoboxes |
| [Wikipedia (Simple English)](https://simple.wikipedia.org/) | CC BY-SA 4.0 | lead sections (shortened where marked) |
| [Wikipedia (Español)](https://es.wikipedia.org/) | CC BY-SA 4.0 | lead sections (shortened where marked) |
| [Wikimedia Commons](https://commons.wikimedia.org/) | Per file (public domain, CC0, CC BY, CC BY-SA) | pictures, resized; author and licence are shown with each one |
| [Cliopatria (Seshat Global History Databank) v0.2.2, commit 04b4e06b](https://github.com/Seshat-Global-History-Databank/cliopatria) | CC BY 4.0 | modified: simplified, rounded, split by period, years adjusted |
| [Natural Earth](https://www.naturalearthdata.com/) | Public domain | land, rivers, lakes and modern countries, simplified |

## Licences

- **Code** (`src/`, `styles/`, `index.html`): MIT, see [LICENSE](LICENSE).
- **Data** (`data/` in the release): CC BY-SA 4.0, because it includes Wikipedia text. Each source keeps its own terms (table above) and every picture carries its own author and licence. See [DATA-LICENSE.md](DATA-LICENSE.md).
- **Vendor libraries**: their own licences, in `vendor/`.

## Found a mistake?

Open an issue, or write to info@websalia.com. The site also has a "report an error" button on every record.

Made by [Websalia](https://www.websalia.com).

## Testing the edition

Run `node tests/core.test.mjs` with Node 22 or later. These tests deliberately fail some downloads to verify recovery. With the built site running locally and Playwright installed, run the browser checks from the repository root.

```bash
export ATLAS_URL=http://127.0.0.1:8000
for suite in atlas private compare classroom reader; do
  node tests/browser.cjs "$suite" || exit 1
done
ENGINE=webkit WIDTH=393 node tests/browser.cjs atlas
```

The location test supplies synthetic coordinates. The browser checks intercept analytics, sharing and clipboard writes. They do not send reports.
