"""Maakt site/data/timetable.json en site/data/walks.json uit de tussenbestanden."""
import json, math, re, sys, os, unicodedata
SITE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'site', 'data')
K = 250; C = math.cos(math.radians(50.5))
xy = lambda lo, la: (round((lo - 2.5) * C * K, 1), round((51.55 - la) * K, 1))
tt = json.load(open('tt.json')); net = json.load(open('net.json'))
EN = {'Brussel': 'Brussels', 'Centraal': 'Central', 'Zuid': 'South', 'Noord': 'North', 'Kapellekerk': 'Chapel', 'Luxemburg': 'Luxembourg'}
def names(s):
    n = s[0]; p = n.split('/')
    if len(p) > 1: nl, fr = s[3] or p[0], s[4] or p[-1]
    else: nl, fr = s[3] or n, s[4] or n
    en = '-'.join(EN.get(x, x) for x in nl.split('-')) if nl.startswith('Brussel') else (nl if len(p) > 1 else n)
    return [nl, fr, en]
N = [names(s) for s in tt['S']]
alias = [sorted({x for x in [s[0], *s[0].split('/')] if x} - set(n)) for s, n in zip(tt['S'], N)]
json.dump(dict(names=N, alias=alias, xy=[xy(s[1], s[2]) for s in tt['S']], chg=[s[5] for s in tt['S']], P=tt['P'], T=tt['T'], rail=net['rail'], out=net['out']),
          open(f'{SITE}/timetable.json', 'w'), ensure_ascii=False, separators=(',', ':'))
def enc(vals):
    out = []; p = 0
    for v in vals:
        d = v - p; p = v; d = ~(d << 1) if d < 0 else d << 1
        while d >= 32: out.append(chr((32 | (d & 31)) + 63)); d >>= 5
        out.append(chr(d + 63))
    return ''.join(out)
W = json.load(open('walks.json')); J = json.load(open('pairs.json')); B = json.load(open('boxes.json')); P = json.load(open('places.json'))
loc = lambda p: p[0] if not (p[1] or p[2]) else [p[1] or p[0], p[2] or p[0], p[0]]
OF = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'official.json')))
ws = []
for w in W:
    a, b, prov = J[w['i']]; pts = w['pts']
    ws.append(dict(id=w['id'], of=OF.get(str(w['i']), ''), a=a, b=b, p=prov, m=w['i'], km=w['km'], up=w['up'], down=max(0, int(round(w['up'] - (w['prof'][-1] - w['prof'][0]), -1))), soft=w['soft'], green=w['green'],
                   via=[loc(v) for v in w['via']], prof=w['prof'], lo=enc([round(p[0] * 1e5) for p in pts]), la=enc([round(p[1] * 1e5) for p in pts]), el=enc([round(p[2]) for p in pts])))
maps = {}
rank = {'city': 0, 'town': 1, 'village': 2, 'hamlet': 3}
for i, (x, y, w, h) in B.items():
    c = []
    for p in sorted(P, key=lambda p: (rank[p[5]], -(p[7] or 0))):
        px, py = xy(p[3], p[4])
        px = (p[3] - 2.5) * C * K; py = (51.55 - p[4]) * K
        if p[5] != 'hamlet' and x + w * .04 < px < x + w * .9 and y + h * .05 < py < y + h * .95 and all(abs(q[1] - px) > w * .16 or abs(q[2] - py) > h * .055 for q in c):
            c.append([loc(p), round(px, 2), round(py, 2), rank[p[5]]])
        if len(c) > 15: break
    maps[i] = dict(b=[x, y, w, h], pl=c)
json.dump(dict(walks=ws, maps=maps), open(f'{SITE}/walks.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(ws), len(maps))
