"""Haalt paden, landgebruik en water op. Argumenten: seg lu land water"""
import pyarrow.parquet as pq, pyarrow as pa, pyarrow.compute as pc, json, sys
from concurrent.futures import ThreadPoolExecutor
from s3 import S
s=S(); B=(2.5,49.45,6.45,51.55)
J=[('groups_segment.json','theme=transportation/type=segment',['bbox','geometry','subtype','class','subclass','connectors','access_restrictions','road_surface','names'],'seg'),
('groups_land_use.json','theme=base/type=land_use',['bbox','geometry','subtype','class'],'lu'),
('groups_land_use.json','theme=base/type=land',['bbox','geometry','subtype','class'],'land'),
('groups_land_use.json','theme=base/type=water',['bbox','geometry','subtype','class'],'water')]
def one(a):
    p,k,c=a
    for z in range(5):
        try:
            t=pq.ParquetFile(s.open_input_file(p),pre_buffer=True).read_row_group(k,columns=c,use_threads=False);break
        except Exception as e: err=e
    else: raise err
    b=t['bbox'];f=lambda n:pc.struct_field(b,n)
    m=pc.and_(pc.and_(pc.less_equal(f('xmin'),B[2]),pc.greater_equal(f('xmax'),B[0])),pc.and_(pc.less_equal(f('ymin'),B[3]),pc.greater_equal(f('ymax'),B[1])))
    return t.filter(m)
for g,t,c,n in J:
    if n not in sys.argv[1:]: continue
    q=[(p,k[0],c) for p,r in json.load(open(g))[t] for k in r]
    with ThreadPoolExecutor(16) as e: R=list(e.map(one,q))
    T=pa.concat_tables(R)
    if n=='seg': T=T.filter(pc.equal(T['subtype'],'road'))
    pq.write_table(T,n+'.parquet',compression='zstd'); print(n,T.num_rows,flush=True)
