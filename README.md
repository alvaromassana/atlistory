# Atlistory

**An interactive atlas of world history.** Pick a year, click anywhere on the globe and read who ruled there, what happened nearby and what was happening elsewhere at the same time. Every record shows its source.

Live: **https://atlistory.websalia.com**

Free, no accounts, no cookies and no ads. The only request that leaves the site is an anonymous visit count to our own self-hosted [Umami](https://umami.is) (no cookies, no IP stored); the Content-Security-Policy enforces it, and the counter only runs on atlistory.websalia.com, so your local copy sends nothing. English and Spanish.

## What's inside

- ~93,000 entries (battles, wars, treaties, people, monuments, disasters, voyages...) from 3400 BC to today.
- Historical borders by period, modern countries, rivers and lakes.
- Guided stories and a "meanwhile in the world" view for any place and year.

Parts of the software, the interface texts, the guided stories and the "In short" summaries were written with the help of AI. It has not been reviewed in full by a historian: check the sources before relying on anything, and tell us when something is wrong.

## Run it locally

It's a static site: plain ES modules, no build step.

```bash
git clone https://github.com/alvaromassana/atlistory.git
cd atlistory
# the data (~130 MB compressed, 424 MB unpacked) lives in the GitHub release, not in git
curl -L -o data.tar.zst https://github.com/alvaromassana/atlistory/releases/download/data-2026-12-03/atlistory-data-2026-12-03.tar.zst
tar --zstd -xf data.tar.zst      # creates ./data
python3 -m http.server 8000 --bind 127.0.0.1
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

The pipeline that builds `data/` from the sources below is not in this repository yet.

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
