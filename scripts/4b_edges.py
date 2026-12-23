"""Wandelnetwerk zonder prive- en verboden wegen"""
import pyarrow.parquet as pq, pyarrow.compute as pc, pyarrow as pa, numpy as np, shapely, pickle, sys
from multiprocessing import Pool
DROP={'motorway','trunk'}
def ok(a):
    deny=allow=False
    for r in a or []:
        w=r['when'] or {};k={x for x,v in w.items() if v};m=w.get('mode') or []
        if r['access_type']=='denied':
            if 'heading' in k or 'vehicle' in k or 'during' in k: continue
            if not m or 'foot' in m: deny=True
        else:
            if 'foot' in m and not(k-{'mode'}): allow=True
            elif not m and ({'recognized','using'}&k): deny=True
    return allow or not deny, allow
def work(n):
    f=pq.ParquetFile('seg2.parquet');t=f.read_row_group(n)
    geo=shapely.from_wkb(t['geometry'].to_numpy(zero_copy_only=False))
    cl=t['class'].to_pylist();sc=t['subclass'].to_pylist();ar=t['access_restrictions'].to_pylist();co=t['connectors'].to_pylist();sf=t['road_surface'].to_pylist()
    out=[]
    for i in range(len(cl)):
        if cl[i] in DROP: continue
        o,al=ok(ar[i])
        if not o or not co[i]: continue
        if sc[i] in('driveway','parking_aisle') and not al: continue
        g=np.asarray(geo[i].coords)
        u=(sf[i] or [{}])[0].get('value') if sf[i] else None
        s=np.r_[0,np.cumsum(np.hypot(np.diff(g[:,0])*71000,np.diff(g[:,1])*111200))];L=s[-1]
        if L<=0: continue
        c=sorted(co[i],key=lambda x:x['at'])
        for a,b in zip(c,c[1:]):
            x,y=a['at']*L,b['at']*L
            if y-x<.01: continue
            m=(s>x+.05)&(s<y-.05)
            pt=lambda q:(np.interp(q,s,g[:,0]),np.interp(q,s,g[:,1]))
            p=np.vstack([pt(x),g[m],pt(y)]).astype('f8')
            out.append((a['connector_id'],b['connector_id'],y-x,cl[i],sc[i],u,al,p))
    return out
if __name__=='__main__':
    t=pq.read_table('seg.parquet');b=t['bbox'];f=lambda n:pc.struct_field(b,n)
    # ruim om België, zonder verre buurlanden
    t=t.filter(pc.is_valid(t['class']))
    pq.write_table(t.select(['geometry','class','subclass','connectors','access_restrictions','road_surface']),'seg2.parquet',row_group_size=60000)
    n=pq.ParquetFile('seg2.parquet').num_row_groups
    ids={};A=[];B=[];L=[];C=[];S=[];U=[];F=[];pts=[];off=[0]
    with Pool(4) as p:
        for r in p.imap(work,range(n)):
            for a,b_,l,c,s,u,al,q in r:
                A.append(ids.setdefault(a,len(ids)));B.append(ids.setdefault(b_,len(ids)));L.append(l);C.append(c);S.append(s or '');U.append(u or '');F.append(al);pts.append(q.astype('f8'));off.append(off[-1]+len(q))
    np.savez('edges.npz',A=np.array(A),B=np.array(B),L=np.array(L,'f4'),C=np.array(C),S=np.array(S),U=np.array(U),F=np.array(F),pts=np.concatenate(pts),off=np.array(off));print(len(A),len(ids))
