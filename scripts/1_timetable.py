"""NMBS-GTFS naar tt.json. Gebruik: 1_timetable.py <gtfs-map> <stations.csv van iRail>"""
import csv,json,collections,sys,unicodedata,re
G=sys.argv[1].rstrip('/')+'/'  # map met de uitgepakte GTFS van https://data.gtfs.be
def rd(f): return csv.DictReader(open(G+f,encoding='utf-8-sig'))
routes={r['route_id']:r for r in rd('routes.txt')}
rail={k for k,r in routes.items() if r['route_type'] in('100','101','102','103','106','109','2')}
dates={'20270119':'week','20270123':'za','20270124':'zo'}
cnt=collections.Counter(); act=collections.defaultdict(set)
for r in rd('calendar_dates.txt'):
    if r['exception_type']=='1' and r['date']>='20270115':
        cnt[r['date']]+=1
        if r['date'] in dates: act[dates[r['date']]].add(r['service_id'])
trips={}
for t in rd('trips.txt'):
    if t['route_id'] in rail:
        ds=[d for d in('week','za','zo') if t['service_id'] in act[d]]
        if ds: trips[t['trip_id']]=(ds,routes[t['route_id']]['route_short_name'],t['trip_headsign'])
print({d:sum(d in v[0] for v in trips.values()) for d in('week','za','zo')})
st=collections.defaultdict(list)
def m(s): h,mi,_=s.split(':'); return int(h)*60+int(mi)
for r in rd('stop_times.txt'):
    if r['trip_id'] in trips: st[r['trip_id']].append((int(r['stop_sequence']),r['stop_id'].split('_')[0].lstrip('S'),m(r['arrival_time']),m(r['departure_time']),r['pickup_type'],r['drop_off_type']))
stops={}
for s in rd('stops.txt'):
    k=s['stop_id'].split('_')[0].lstrip('S')
    if '_' not in s['stop_id']: stops.setdefault(k,s)
tr=collections.defaultdict(dict)
for t in rd('translations.txt'): 
    v=list(t.values()); tr[t.get('field_value') or t.get('record_id') or t.get('trans_id')][t.get('language') or t.get('lang')]=t['translation']
irail={r['URI'][-7:]:r for r in csv.DictReader(open(sys.argv[2]))}
used=collections.Counter(x[1] for v in st.values() for x in v)
be=sorted(k for k in used if k.startswith('88'))
idx={k:i for i,k in enumerate(be)}
S=[]
for k in be:
    s=stops[k]; ir=irail.get(k,{})
    fr=s['stop_name']; nl=ir.get('alternative-nl') or ''
    S.append([ir.get('name') or fr,round(float(s['stop_lon']),4),round(float(s['stop_lat']),4),nl,ir.get('alternative-fr') or '',max(3,int(ir.get('official_transfer_time') or 300)//60)])
# runtime patterns
pat={};P=[];T={'week':[],'za':[],'zo':[]};heads=[];hi={}
edges=collections.Counter()
for tid,v in st.items():
    v=sorted(x for x in v if x[1] in idx)
    if len(v)<2: continue
    ds,cat,head=trips[tid]; b=v[0][3]
    seq=[]
    for n,(q,k,a,d,pu,do) in enumerate(v): seq+= [idx[k],a-b if n else 0,d-a if n else 0,(pu=='1')+2*(do=='1')]
    for x,y in zip(v,v[1:]): edges[tuple(sorted((idx[x[1]],idx[y[1]])))]+=1
    key=(cat,tuple(seq))
    if key not in pat: pat[key]=len(P);P.append([cat]+seq)
    for d in ds:T[d].append((b,pat[key]))
for d in T:
    a=sorted(set(T[d])); out=[];p=0
    for b,k in a: out+=[b-p,k];p=b
    T[d]=out
# flags: encode sparse
PP=[]
for p in P:
    s=p[1:];PP.append([p[0],s[0::4],s[1::4],s[2::4],''.join(map(str,s[3::4])).strip('0') and s[3::4] or 0])
json.dump(dict(S=S,P=PP,T=T,E=list(edges)),open('tt.json','w'),ensure_ascii=False,separators=(',',':'))
print(len(S),len(P),len(edges)); print(sorted(cnt.items())[:35])
print([s[:5] for s in S if s[3] or s[4]][:12])
