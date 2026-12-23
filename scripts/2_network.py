"""Stationsparen, spoornet en landsgrens. Vraagt node met topojson-client en world-atlas."""
import json,math,re,heapq,collections
d=json.load(open('tt.json'));S=d['S']
def disp(s):
    n,nl,fr=s[0],s[3],s[4]
    if '/' in n: return nl or n.split('/')[0]
    return n
names=[disp(s) for s in S]
from collections import Counter
print([n for n,c in Counter(names).items() if c>1])
def al(s): return [x for x in {s[0],s[3],s[4]}|set(s[0].split('/')) if x and x!=disp(s) and '/' not in x]
low={}
for i,s in enumerate(S):
    for x in [names[i]]+al(s): low.setdefault(x.lower(),i)
FL="""Limburg:Zonhoven>Hasselt 17;Genk>Hasselt 23;Diepenbeek>Bilzen 26;Bilzen>Tongeren 22;Beverlo>Zolder 25;Alken>Sint-Truiden 21
Vlaams-Brabant:Landen>Sint-Truiden 18;Zichem>Diest 21;Zichem>Aarschot 21;Wespelaar-Tildonk>Leuven 20;Vertrijk>Ezemaal 27;Sint-Joris-Weert>Leuven 26;Schulen>Diest 22;Kortenberg>Eppegem 16;Hever>Eppegem 23;Groenendaal>Kortenberg 35;Groenendaal>Halle 23;Erps-Kwerps>Kortenberg 23;Eppegem>Asse 28
Oost-Vlaanderen:Schoonaarde>Wetteren 18;Schoonaarde>Dendermonde 24;Ronse>Oudenaarde 21;Ninove>Geraardsbergen 26;Mollem>Aalst 20;Lierde>Munkzwalm 20;Gontrode>Munkzwalm 24;Gent-Dampoort>Wetteren 24;Tielt>Deinze 22
Antwerpen:Tielen>Turnhout 25;Tielen>Herentals 27;Lier>Nijlen 22;Kontich-Lint>Sint-Katelijne-Waver 20;Geel>Mol 21;Geel>Herentals 20;Essen>Heide 19;Antwerpen-Berchem>Hoboken-Polder 16
West-Vlaanderen:Komen>Ieper 20;Blankenberge>Oostende 23;Beernem>Brugge 19"""
WA="""Luik:Rivage>Hamoir 19.2;Angleur>Nessonvaux 21.1;Dolhain-Gileppe>Pepinster 20.1;Pepinster>Spa 22.9;Rivage>Tilff 22.8;Méry>Nessonvaux 22;Eupen>Verviers-Central 25.7
Luxemburg:Grupont>Poix-Saint-Hubert 25.8;Habay>Marbehan 20.7;Sy>Barvaux 22.1;Vielsalm>Gouvy 16;Halanzy>Messancy 22.6;Marloie>Marche-en-Famenne 0;Paliseul>Bertrix 27.1
Waals-Brabant:Archennes>Wavre 22.8;Ceroux-Mousty>Villers-la-Ville 20.5;La Roche (Brabant)>Nivelles 19.3;Hoeilaart>Genval 22.4;Pécrot>Genval 20.5;La Roche (Brabant)>Blanmont 20.8;Hennuyères>Nivelles 24.7
Henegouwen:Labuissière>Landelies 21;Silly>Enghien 22.3;Godarville>Piéton 18.8;Blaton>Erbisoeul 26;Genly>Thulin 23.7;Ath>Erbisoeul 24.5;Mons>Bracquegnies 26.5
Namen:Walcourt>Philippeville 18.9;Sart-Bernard>Andenne 25.2;Lustin>Namur 22.1;Gendron-Celles>Dinant 22.5;Flawinne>Godinne 26.2;Godinne>Dinant 19.6;Rochefort-Jemelle>Houyet 28.6"""
WA=WA.replace('Marloie>Marche-en-Famenne 0','Rochefort-Jemelle>Marche-en-Famenne 19.3')
W=[];miss=[]
def f(n):
    k=n.lower()
    if k in low:return low[k]
    c=[x for x in low if x.startswith(k[:6])];miss.append((n,c))
for src,t in((0,FL),(1,WA)):
    for l in t.split('\n'):
        p,r=l.split(':',1)
        for w in r.split(';'):
            a,b=w.split('>');b,km=b.rsplit(' ',1);W.append([f(a),f(b),float(km),p,src])
print(len(W),'MISS',miss)
if miss: raise SystemExit
K=250;c=math.cos(math.radians(50.5))
xy=lambda lo,la:(round((lo-2.5)*c*K,1),round((51.55-la)*K,1))
XY=[xy(s[1],s[2]) for s in S]
L=lambda a,b:math.dist(XY[a],XY[b])
adj=collections.defaultdict(set)
for a,b in d['E']:adj[a].add(b);adj[b].add(a)
def short(a,b):
    lim=L(a,b)*1.25;q=[(0,a)];D={a:0}
    while q:
        x,u=heapq.heappop(q)
        if u==b:return True
        if x>D[u]:continue
        for v in adj[u]:
            if {u,v}=={a,b}:continue
            y=x+L(u,v)
            if y<=lim and y<D.get(v,1e9):D[v]=y;heapq.heappush(q,(y,v))
    return False
E=[]
for a,b in sorted(d['E'],key=lambda e:-L(*e)):
    if short(a,b):adj[a].discard(b);adj[b].discard(a)
    else:E.append((a,b))
print(len(E))
rail=''.join('M%g %gL%g %g'%(*XY[a],*XY[b]) for a,b in E)
import subprocess
g=json.loads(subprocess.check_output(['node','-e',"const t=require('topojson-client'),w=require('world-atlas/countries-10m.json');console.log(JSON.stringify(t.feature(w,w.objects.countries.geometries.find(g=>g.properties.name=='Belgium'))))"]))
ge=g['geometry'];po=ge['coordinates'] if ge['type']=='MultiPolygon' else [ge['coordinates']]
out=''.join('M'+'L'.join('%g %g'%xy(*p) for p in r)+'Z' for pp in po for r in pp)
json.dump(dict(rail=rail,out=out),open('net.json','w'))
json.dump([[w[0],w[1],w[3]] for w in W],open('pairs.json','w'))
json.dump([[i,S[w[0]][1:3],S[w[1]][1:3],w[2]] for i,w in enumerate(W)],open('jobs.json','w'))
json.dump([[names[w[0]],names[w[1]],w[2],w[3],w[4]] for w in W],open('w.json','w'),ensure_ascii=False)
