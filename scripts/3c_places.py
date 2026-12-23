"""Plaatsnamen"""
import pyarrow.parquet as pq, pyarrow as pa, pyarrow.compute as pc, pyarrow.fs as fs, json
from concurrent.futures import ThreadPoolExecutor
import shapely
from s3 import S
s=S();B=(2.5,49.45,6.45,51.55);o=[]
def g(x):
    f=pq.ParquetFile(s.open_input_file(x.path));m=f.metadata;ix={m.schema.column(i).path:i for i in range(m.num_columns)};r=[]
    for k in range(m.num_row_groups):
        q=lambda c:m.row_group(k).column(ix['bbox.'+c]).statistics
        if q('xmin').min<=B[2] and q('xmax').max>=B[0] and q('ymin').min<=B[3] and q('ymax').max>=B[1]: r.append(k)
    if not r:return None
    t=f.read_row_groups(r,columns=['bbox','geometry','names','subtype','class','country','population']);b=t['bbox'];h=lambda n:pc.struct_field(b,n)
    return t.filter(pc.and_(pc.and_(pc.greater(h('xmin'),B[0]),pc.less(h('xmin'),B[2])),pc.and_(pc.greater(h('ymin'),B[1]),pc.less(h('ymin'),B[3]))))
F=[x for x in s.get_file_info(fs.FileSelector('overturemaps-us-west-2/release/2026-12-16.0/theme=divisions/type=division')) if x.size]
with ThreadPoolExecutor(8) as e:T=pa.concat_tables([t for t in e.map(g,F) if t is not None])
import collections;print(collections.Counter(zip(T['subtype'].to_pylist(),T['class'].to_pylist(),T['country'].to_pylist())).most_common(14))
for r in T.select(['geometry','names','subtype','class','country','population']).to_pylist():
    if r['class'] in('city','town','village','hamlet') and r['names']:
        p=shapely.from_wkb(r['geometry']);c=dict(r['names'].get('common') or []);o.append([r['names']['primary'],c.get('nl'),c.get('fr'),round(p.x,5),round(p.y,5),r['class'],r['country'],r['population']])
json.dump(o,open('places.json','w'),ensure_ascii=False);print(len(o),o[:3])
