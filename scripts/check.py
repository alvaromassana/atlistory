"""Check the files the server will actually use. Run with Python 3.10+."""
from pathlib import Path
from collections import Counter
import json
import re
import sys
import xml.etree.ElementTree as ET
from html import unescape
from urllib.parse import urlsplit, parse_qs

root = Path(sys.argv[1])
data = root / 'data'


def check(ok, error):
    if not ok:
        raise ValueError(error)


def read(path):
    return json.loads(path.read_text())


meta = read(data / 'meta.json')
names = {}
prec = {}
images = 0
for path in (data / 'entries').glob('*.json'):
    for q,r in read(path).items():
        check(int(q[1:])%4096 == int(path.stem), q)
        year = (r.get('start') or {}).get('y',0)
        check(not (r['k']=='person' and year>1945 and r.get('pending')), 'Unreviewed '+q)
        names[q] = r['name']
        prec[q] = (r.get('start') or {},r.get('end') or {})
        if r.get('image'):
            file = root / r['image']['file']
            check(file.is_file() and file.stat().st_size>0,file)
            images += 1
check(len(names)==meta['counts']['entries']==92989 and images==1777,'Entry or image count')
check('Q130311' not in names and 'Q908933' not in names and 'Q2831' in names,'Editorial filter')
check(names['Q87648388']['es']=='Pandemia de COVID-19 en Nueva Caledonia','New Caledonia')
check(prec['Q2249661'][0]['y']==1811,'New Granada year')
found = corrected = 0
for kind in ['search','places']:
    for key in read(data / kind / 'index.json'):
        for row in read(data / kind / (key+'.json')):
            if row.get('q') == 'Q2249661':
                check(row['y']==1811,'New Granada search')
                corrected += 1
            if row.get('q') == 'Q87648388':
                check(row['ns']==names[row['q']]['es'],'Alias')
                found += 1
            check(row.get('q') not in ('Q130311','Q908933'), 'Withheld search result')
check(corrected==5,'New Granada aliases')
check(found>0,'Missing search control')
density = read(data / 'density.json')
unique = set()
precision = Counter()
for bucket,cells in density['cells'].items():
    directory = data / 'items' / bucket
    check(set(read(directory/'index.json')['cells'])==set(cells),bucket)
    for cell,count in cells.items():
        rows = read(directory/(cell+'.json'))
        check(count==len(rows),cell)
        for row in rows:
            key = row['i'],row['k'],row['y']
            if key in unique:
                continue
            unique.add(key)
            date = prec[row['i']][row['k']=='died']
            if date.get('prec') in ('decade','century','millennium') and date['y']==row['y']:
                check(row.get('prec')==date['prec'],key)
                precision[row['prec']] += 1
check(len(unique)==meta['counts']['items']==81585,'Point count')
steps = 0
for item in read(data/'stories/index.json'):
    story=read(data/'stories'/(item['id']+'.json'))
    check(len(story['steps'])==item['steps'],item)
    for step in story['steps']:
        check(step['entries'] and all(q in names for q in step['entries']),item)
        check(step['sources'] and all(step['title'].get(l) and step['text'].get(l) for l in ['es','en']),item)
        steps += 1
check(steps==66,'Tour steps')
urls = [e.text for e in ET.parse(root/'sitemap.xml').iterfind('.//{*}loc')]
check(len(set(urls))==len(urls)==12011,'Sitemap size')
quotes = 0
titles = set()
for url in urls:
    u=urlsplit(url)
    check(u.scheme=='https' and u.hostname=='atlistory.websalia.com',url)
    path=root/u.path.lstrip('/')/'index.html'
    html=path.read_text()
    check('noindex' not in html and 'atlistory.lab.' not in html and 'data-website-id=' in html,path)
    if u.path=='/':
        continue
    check(f'rel="canonical" href="{url}"' in html and '/assets/icon.svg' in html,path)
    for lang in ['en','es']:
        other=('/es' if lang=='es' else '')+u.path.removeprefix('/es')
        check(f'hreflang="{lang}" href="https://atlistory.websalia.com{other}"' in html,path)
    if '/e/' not in u.path:
        continue
    q=path.parent.name
    check(q in names and '?id='+q+'&amp;lang=' in html,path)
    key=('/es/' in u.path,re.search('<title>(.*?)</title>',html)[1])
    check(key not in titles,'Duplicate title '+str(key))
    titles.add(key)
    if '<blockquote' in html:
        cite=re.search('<blockquote [^>]+cite="([^"]+)"',html)[1]
        revision=parse_qs(urlsplit(unescape(cite)).query).get('oldid')
        check(revision and revision[0].isdigit() and f'href="{cite}"' in html,path)
        quotes += 1
check(quotes==9850 and len(titles)==12000,'Quote or page count')
print(len(names),'records,',images,'images,',len(unique),'points,',dict(precision),'approximate dates,',
      steps,'tour steps,',len(urls),'URLs,',quotes,'revision links')
