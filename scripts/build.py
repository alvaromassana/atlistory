"""Build a static edition from a pristine 2026-12-03 data directory. Python 3.10+."""
from pathlib import Path
from collections import Counter
import json
import re
import shutil
import sys
from pages import generate

ROOT = Path(__file__).resolve().parents[1]
src, public = (Path(arg).resolve() for arg in sys.argv[1:])
if public.exists() or public.is_relative_to(src):
    sys.exit('Choose a new output directory outside the data source')
data = public / 'data'


def load(path):
    return json.loads(path.read_text(encoding='utf8'))


def write(path, obj):
    path.write_text(json.dumps(obj, ensure_ascii=False, separators=(',', ':')), encoding='utf8')


def check(ok, message):
    if not ok:
        raise ValueError(message)


def names(es, en):
    return dict(es=es, en=en)


def tours(entries):
    folder = data / 'stories'
    links = load(ROOT / 'tours/links.json')
    index = load(folder / 'index.json')
    stories = []
    for item in index:
        story = load(folder / (item['id'] + '.json'))
        for step, ids in zip(story['steps'], links[story['id']], strict=True):
            step['entries'] = ids
        stories.append(story)
    for line in (ROOT / 'tours/routes.txt').read_text().splitlines():
        if line.startswith('#'):
            slug, es, en = line[1:].split('|')
            story = dict(id=slug, title=names(es, en), steps=[])
            stories.append(story)
            continue
        year, lon, lat, qs, es, en = line.split('|')
        ids = qs.split()
        record = entries[ids[0]]
        title = dict(record['name'])
        if ids[0] == 'Q192050':
            title['es'] = 'El atentado de Sarajevo'
        story['steps'].append(dict(y=int(year), center=[float(lon),float(lat)], zoom=3.5,
            entries=ids, title=title, text=names(es, en), sources=record['sources'][:3]))
    for story in stories:
        for step in story['steps']:
            check(step['entries'] and all(q in entries for q in step['entries']), step['title'])
            check(step.get('sources') and step['y'] and -3400 <= step['y'] <= 2026, step['title'])
        write(folder / (story['id'] + '.json'), story)
    write(folder / 'index.json', [dict(id=s['id'], title=s['title'], steps=len(s['steps']),
        summary=s.get('summary') or {lang: ' · '.join(
            step['title'].get(lang) or step['title']['en'] for step in (s['steps'][0],s['steps'][-1]))
            for lang in ('es','en')}) for s in stories])
    return stories


def publish():
    meta = load(src / 'meta.json')
    check(meta['generatedAt'].startswith('2026-12-03'), 'Review source changes before building')
    entries = {}
    for path in (src / 'entries').glob('*.json'):
        entries.update(load(path))
    check(len(entries) == meta['counts']['entries'] == 93158, 'Incomplete source')
    hold = {q for q, r in entries.items() if r['k'] == 'person'
            and (r.get('start') or {}).get('y',0) > 1945 and r.get('pending')}
    check(len(hold) == 169 and 'Q130311' in hold and 'Q2831' not in hold, 'Check editorial exceptions')
    for q in hold:
        check(not entries[q].get('image'), q)
        entries.pop(q)
    correction = entries['Q87648388']
    check(correction['place']['q'] == 'Q33788' and any(
        s['url'].endswith('/Pandemia_de_COVID-19_en_Nueva_Caledonia') for s in correction['sources']), 'Recheck Q87648388')
    wrong = correction['name']['es']
    correct = 'Pandemia de COVID-19 en Nueva Caledonia'
    check('H5N8' in wrong, 'Unexpected source name')
    correction['name']['es'] = correct
    public.mkdir(parents=True)
    for name in ('assets','content','i18n','src','styles','vendor','read','compare','classroom'):
        shutil.copytree(ROOT / name, public / name)
    for name in ('index.html','manifest.webmanifest'):
        shutil.copy2(ROOT / name, public / name)
    shutil.copytree(src, data)
    pattern = re.compile(r'\b(?:' + '|'.join(sorted(hold)) + r')\b')
    def clean(x):
        if isinstance(x, list):
            return [clean(v) for v in x if not (isinstance(v,dict) and (v.get('q') in hold or v.get('i') in hold))
                    and not (isinstance(v,str) and v in hold)]
        if isinstance(x, dict):
            if x.get('q') in hold or x.get('i') in hold:
                return None
            return {k: clean(v) for k,v in x.items() if k not in hold}
        return x
    density = load(data / 'density.json')
    kinds = Counter()
    seen = set()
    for path in data.rglob('*.json'):
        folder = path.relative_to(data).parts[0]
        raw = path.read_text()
        text = raw.replace(wrong,correct)
        changed = text != raw
        flagged = pattern.search(text)
        rows = folder in ('search','items') and path.name != 'index.json'
        if not (changed or flagged or rows or (folder == 'entries' and 'Q2249661' in raw)):
            continue
        obj = json.loads(text)
        if flagged:
            obj = clean(obj)
            check(not pattern.search(json.dumps(obj)), path)
            changed = True
        if folder == 'entries':
            # The saved Spanish Wikipedia revision 176292666 and drawn.json agree on 1811.
            if 'Q2249661' in obj:
                rec = obj['Q2249661']
                check(rec['start']['y']==181 and rec['end']['y']==1816 and
                      load(src/'drawn.json')['Q2249661']['from']==1811, 'Recheck New Granada')
                rec['start']['y'] = 1811
                changed = True
            entries.update(obj)
        if rows:
            for row in obj:
                if row.get('q') == 'Q2249661':
                    check(row['y']==181, 'Recheck New Granada search')
                    row['y'] = 1811
                    changed = True
                rec = entries.get(row.get('i') or row.get('q'))
                if not rec:
                    continue
                date = rec.get('end' if row['k']=='died' else 'start') or {}
                if date.get('prec') in ('decade','century','millennium') and row.get('y') == date.get('y'):
                    row['prec'] = date['prec']
                    changed = True
            if folder == 'items' and path.stem != 'top':
                bucket = path.parent.name
                density['cells'][bucket][path.stem] = len(obj)
                for row in obj:
                    key = (row['i'],row['k'],row['y'])
                    if key not in seen:
                        kinds[row['k']] += 1
                        seen.add(key)
        if changed:
            write(path,obj)
    density['total'] = {k:sum(c.values()) for k,c in density['cells'].items()}
    check(sum(density['total'].values()) >= sum(kinds.values()) > 80000, 'Invalid density')
    write(data / 'density.json', density)
    meta['counts'].update(entries=len(entries), entryKinds=Counter(r['k'] for r in entries.values()),
                          items=sum(kinds.values()), itemKinds=kinds)
    meta['edition'] = '2026-12-14'
    write(data / 'meta.json', meta)
    stories = tours(entries)
    print(len(entries), 'entries,', sum(kinds.values()), 'points,', len(stories), 'stories,',
          sum(len(s['steps']) for s in stories), 'steps')
    generate(public, entries, stories)


if __name__ == '__main__':
    publish()
