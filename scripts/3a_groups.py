"""Zoekt in Overture Maps welke blokken Belgie raken. Argumenten: themas"""
import pyarrow.parquet as pq, pyarrow.fs as fs, json, sys
from concurrent.futures import ThreadPoolExecutor
from s3 import S
s=S(); B=(2.5,49.45,6.45,51.55); out={}
def g(p):
    for a in range(4):
        try:
            m=pq.ParquetFile(s.open_input_file(p)).metadata;break
        except Exception as e: err=e
    else: return p,None,str(err)[:80]
    ix={m.schema.column(i).path:i for i in range(m.num_columns)}
    r=[]
    for k in range(m.num_row_groups):
        q=m.row_group(k);st={c:q.column(ix['bbox.'+c]).statistics for c in('xmin','xmax','ymin','ymax')}
        if st['xmin'].min<=B[2] and st['xmax'].max>=B[0] and st['ymin'].min<=B[3] and st['ymax'].max>=B[1]: r.append((k,q.num_rows,q.total_byte_size))
    return p,r,None
for t in sys.argv[1:]:
    f=[x.path for x in s.get_file_info(fs.FileSelector('overturemaps-us-west-2/release/2026-12-16.0/'+t)) if x.size]
    with ThreadPoolExecutor(24) as e: R=list(e.map(g,f))
    out[t]=[(p,r) for p,r,_ in R if r]
    print(t,'err',[x for x in R if x[2]][:2],'groups',sum(len(r) for p,r in out[t]),'rows',sum(q[1] for p,r in out[t] for q in r),flush=True)
json.dump(out,open('groups_%s.json'%sys.argv[1].split('=')[-1],'w'))
