"""Generate bilingual reference pages and map guides. No external requests."""
from html import escape as esc
from pathlib import Path
from urllib.parse import urlsplit, urlencode
import json
import re

BASE = 'https://atlistory.websalia.com'
ROOT = Path(__file__).resolve().parents[1]
GUIDES = [
    ('europe-1800',1800,10,48,3,'Europa','Europe','napoleon',
     'Localiza Francia y recorre el Rin. ¿Qué territorios se interponen entre París y Viena? Adelanta el mapa hasta 1815 para comparar los límites de los Estados.',
     'Locate France and trace the Rhine. Which territories lie between Paris and Vienna? Move ahead to 1815 to compare state boundaries.',1815),
    ('iberia-1492',1492,-4,39,4,'España y la península ibérica','Spain and the Iberian Peninsula','iberia',
     'Localiza Granada y los puertos andaluces. Compara los límites del reino nazarí en 1482 con el final de la guerra de Granada. Las divisiones del mapa representan territorios históricos aproximados.',
     'Locate Granada and the Andalusian ports. Compare the Nasrid kingdom in 1482 with the end of the Granada War. The map shows approximate historical territories.',1482),
    ('rome-117',117,23,39,2.6,'El Imperio romano','The Roman Empire','rome',
     'Busca las costas del Mediterráneo al final del reinado de Trajano. Compara Oriente y Occidente tres siglos después. Las fronteras antiguas se reconstruyen con fuentes fragmentarias.',
     'Find the Mediterranean shores at the end of Trajan’s reign. Compare East and West three centuries later. Ancient borders are reconstructed from fragmentary sources.',410),
    ('europe-1914',1914,15,49,3,'Europa','Europe','ww1',
     'Busca Sarajevo y sigue el Danubio. Compara la extensión de Austria-Hungría con el mapa de 1919 y consulta el armisticio y el Tratado de Versalles por separado.',
     'Find Sarajevo and follow the Danube. Compare Austria-Hungary with the 1919 map and examine the armistice and the Treaty of Versailles separately.',1919)
]


def link(url, label):
    if not url or not url.startswith(('https://','http://','/','mailto:')):
        return esc(label)
    return f'<a href="{esc(url)}">{esc(label)}</a>'


def date(value, es):
    if not value:
        return ''
    y = value['y']
    digits = abs(y)
    prec = value.get('prec')
    suffix = (' a. C.' if es else ' BCE') if y < 0 else ''
    if prec in ('century','millennium'):
        unit = 100 if prec == 'century' else 1000
        name = ('Siglo' if es else 'Century') if unit == 100 else ('Milenio' if es else 'Millennium')
        return f'{name} {(digits-1)//unit+1}{suffix}'
    if prec == 'decade':
        return (f'Década de {digits//10*10}' if es else f'{digits//10*10}s') + suffix
    return str(digits) + suffix


def generate(public, entries, stories):
    template = (ROOT / 'index.html').read_text()
    analytics = next(line for line in template.splitlines() if 'data-website-id=' in line)
    pages = (ROOT / 'scripts/pages.txt').read_text().splitlines()
    if len(set(pages)) != 6000 or not set(pages) <= entries.keys():
        raise ValueError('Missing reference pages')
    urls = ['/']
    for lang in ['es','en']:
        es = lang == 'es'
        def tr(spanish,english):
            return spanish if es else english
        def name(obj):
            return obj.get(lang) or obj.get('en') or obj.get('es') or ''
        prefix = tr('/es','')
        other = tr('','/es')
        labels = json.loads((public / f'i18n/{lang}.json').read_text())
        def page(path, title, description, body):
            url = prefix + path
            dest = public / url.lstrip('/')
            dest.mkdir(exist_ok=True, parents=True)
            urls.append(url)
            (dest/'index.html').write_text(f'''<!doctype html>
<html lang="{lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{esc(title)} · Atlistory</title><meta name="description" content="{esc(description)}">
<link rel="canonical" href="{BASE}{url}">
<link rel="alternate" hreflang="en" href="{BASE}{path}">
<link rel="alternate" hreflang="es" href="{BASE}/es{path}">
<link rel="icon" href="/assets/icon.svg"><link rel="stylesheet" href="/styles/reader.css">
{analytics}</head><body><main class="article">
<nav>{link('/?lang='+lang,'Atlistory')} {link(prefix+'/maps/',tr('Mapas','Maps'))} {link('/read/?lang='+lang,tr('Buscar','Search'))} {link(other+path,tr('English','Español'))}</nav>
<h1>{esc(title)}</h1>{body}
<footer>{tr('Información reunida de fuentes abiertas. Puede contener errores.','Compiled from open sources. Errors are possible.')}
{link('/?page=legal&lang='+lang,tr('Aviso legal','Legal notice'))} · {link('/?page=privacy&lang='+lang,tr('Privacidad','Privacy'))} · {link('https://www.websalia.com','Websalia')}</footer>
</main></body></html>''')
        catalogue = []
        used_titles = set()
        for q in pages:
            r = entries[q]
            label = name(r['name']) or q
            dates = list(dict.fromkeys(filter(None,[date(r.get(k),es) for k in ('start','end')])))
            place = name((r.get('place') or {}).get('name') or {})
            kind = labels['kind.'+r['k']]
            title = ' · '.join(filter(None,[label,', '.join(dates),place if place != label else '']))
            if title in used_titles:
                title += ' · ' + q
            used_titles.add(title)
            path = f'/e/{q}/'
            catalogue.append([q,title])
            body = f'<p class="eyebrow">{esc(kind)} · {q}</p>'
            if r.get('pending') or r.get('open'):
                body += '<p>'+esc(labels['entry.open' if r.get('open') else 'entry.pending'])+'</p>'
            if (r.get('start') or {}).get('y',0) < -3400:
                body += '<p>'+esc(labels['entry.beforeMap'])+'</p>'
            body += '<p>'+link('/?id='+q+'&lang='+lang,tr('Abrir en el atlas','Open in the atlas'))+'</p>'
            summary = public / f'data/curated/{q}.json'
            intro = ''
            if summary.exists() and not r.get('open'):
                curated = json.loads(summary.read_text())
                intro = name(curated['summary'])
                credits = ' · '.join(link(s['url'],s['name']) for s in curated['sources'])
                body += '<p>'+esc(intro)+'</p><small>'+esc(labels['short.ai'])+' '+credits+'</small>'
            img = r.get('image')
            if img and not r.get('open') and not r.get('pending'):
                if not re.fullmatch(r'data/img/[\w.%-]+',img['file']) or not (public/img['file']).exists():
                    raise ValueError(q)
                credit = link(img.get('page'),img.get('author') or 'Wikimedia Commons')
                rights = link(img.get('licenseUrl'),img.get('license') or '')
                body += f'<figure><img alt="{esc(label)}" src="/{img["file"]}" loading="lazy"><figcaption>{credit} · {rights}</figcaption></figure>'
            wiki = r.get('wiki') or {}
            for code in dict.fromkeys([lang,'en','simple','es']):
                w = wiki.get(code)
                if not w or not w.get('extract') or r.get('open') or r.get('pending'):
                    continue
                text = ' '.join(w['extract'].split())
                excerpt = text if len(text)<=640 else text[:640].rsplit(' ',1)[0]+' […]'
                source = w['url']
                rev = w.get('revid')
                if rev:
                    u = urlsplit(source)
                    source = 'https://' + u.netloc + '/w/index.php?' + urlencode(dict(title=w['title'].replace(' ','_'),oldid=int(rev)))
                credit = tr('Versión usada','Quoted revision') if rev else tr('Artículo actual','Current article')
                speech = 'es' if code=='es' else 'en'
                body += f'<blockquote lang="{speech}" cite="{esc(source)}">{esc(excerpt)}</blockquote>'
                body += f'<small>Wikipedia ({code}), {esc(w["title"])} · {link(source,credit)} · {link("https://creativecommons.org/licenses/by-sa/4.0/","CC BY-SA 4.0")}</small>'
                break
            sources = ''.join('<li>'+link(s['url'],s['name'])+' '+esc(s.get('license') or '')+'</li>' for s in r['sources'])
            body += f'<h2>{labels["entry.sources"]}</h2><ul>{sources}</ul>'
            body += f'<h2>{tr("Cómo citar","How to cite")}</h2><p>Atlistory (2026). <em>{esc(title)}</em>. {BASE}{prefix}{path}</p>'
            body += link('mailto:info@websalia.com?subject=Atlistory%20'+q,tr('Avisar de un error','Report an error'))
            desc = tr(f'{kind}. Consulta {title} en el atlas histórico con sus fuentes y referencias.',f'{kind}. Explore {title} in the historical atlas with sources and references.')
            page(path, title, intro[:156] if intro else desc, body)
        (public / f'read/{lang}.json').write_text(json.dumps(catalogue,ensure_ascii=False))
        contents = ''
        for slug,year,x,y,z,spanish,english,tour,es_text,en_text,second in GUIDES:
            title = tr(spanish,english)+' · '+str(year)
            path = '/maps/'+slug+'/'
            story = next(s for s in stories if s['id']==tour)
            desc = tr(es_text,en_text)
            contents += '<h2>'+link(prefix+path,title)+'</h2><p>'+desc+'</p>'
            steps = ''.join('<li>'+link('/?story='+tour+'&step='+str(i)+'&lang='+lang,
                date(dict(y=s['y']),es)+' · '+name(s['title']))+'</li>' for i,s in enumerate(story['steps'],1))
            actions = link(f'/?lang={lang}&y={year}&lon={x}&lat={y}&z={z}',tr('Abrir mapa','Open map'))
            compare = link(f'/compare/?lang={lang}&a={x},{y}&y={year}&to={second}&z={z}',tr('Comparar con ','Compare with ')+str(second))
            page(path,title,desc,f'<p>{desc}</p><nav>{actions} {compare}</nav><h2>{esc(name(story["title"]))}</h2><ol>{steps}</ol>'+link('/?page=sources&lang='+lang,labels['entry.sources']))
        page('/maps/',tr('Mapas históricos','Historical maps'),tr('Explora territorios por año y compara sus fronteras.','Explore territories by year and compare borders.'),contents)
    (public / 'robots.txt').write_text('User-agent: *\nAllow: /\n\nSitemap: '+BASE+'/sitemap.xml\n')
    (public / 'sitemap.xml').write_text('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+
        ''.join(f'<url><loc>{BASE}{u}</loc></url>\n' for u in urls)+'</urlset>\n')
