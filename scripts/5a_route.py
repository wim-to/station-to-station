"""Stippelt per stationspaar een lange en een korte wandeling uit"""
import numpy as np, json, sys, math
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra, connected_components
from multiprocessing import Pool
M=lambda n:np.load(n+'.npy',mmap_mode='r')
A,B,L,cost,mid,xy,pts,off,soft,green,big=[M(x) for x in('A','B','L','cost','mid','xy','pts','off','soft','green','big')]
mx=np.array(mid[:,0]);my=np.array(mid[:,1])
def d(p,q): return np.hypot((p[...,0]-q[0])*71000,(p[...,1]-q[1])*111200)
def route(j):
    i,a,b,km=j;T=km*1000;a=np.array(a);b=np.array(b);cr=float(d(a,b))
    lim=max(T*.95,cr*1.35)
    r=(lim-cr)/2+500;x0=min(a[0],b[0])-r/71000;x1=max(a[0],b[0])+r/71000;y0=min(a[1],b[1])-r/111200;y1=max(a[1],b[1])+r/111200
    e=np.flatnonzero((mx>x0)&(mx<x1)&(my>y0)&(my<y1));m=mid[e];e=e[d(m,a)+d(m,b)<lim]
    n,inv=np.unique(np.r_[A[e],B[e]],return_inverse=True);u,v=inv[:len(e)],inv[len(e):];N=len(n);P=xy[n]
    w=np.maximum(cost[e],.05);ln=L[e]
    # beste van parallelle randen
    lo,hi=np.minimum(u,v),np.maximum(u,v);o=np.lexsort((w,hi,lo));k=np.r_[True,(np.diff(lo[o])!=0)|(np.diff(hi[o])!=0)];o=o[k];o=o[lo[o]!=hi[o]]
    lo,hi,w,ln,e=lo[o],hi[o],w[o],ln[o],e[o]
    G=coo_matrix((np.r_[w,w],(np.r_[lo,hi],np.r_[hi,lo])),shape=(N,N)).tocsr()
    _,lab=connected_components(G,False);main=np.bincount(lab).argmax()
    def near(p):q=d(P,p)+1e9*(lab!=main);return int(q.argmin()),float(q.min())
    s,ds=near(a);t,dt=near(b)
    key={(int(p),int(q)):z for z,(p,q) in enumerate(zip(lo,hi))}
    lens=coo_matrix((np.r_[ln,ln],(np.r_[lo,hi],np.r_[hi,lo])),shape=(N,N)).tocsr()
    def tree(z,H):
        D,pr=dijkstra(H,indices=z,return_predecessors=True)
        LL=np.zeros(N);order=np.argsort(D);step=np.zeros(N);ok=pr>=0;I=np.flatnonzero(ok);step[I]=np.asarray(lens[pr[I],I]).ravel()
        # lengte langs de boom, via verdubbelen
        LL=step.copy();p=np.where(ok,pr,np.arange(N))
        while True:
            nn=p[p]
            LL2=LL+np.where(p!=np.arange(N),LL[p],0)
            if (nn==p).all(): LL=LL2;break
            LL=LL2;p=nn
        return D,LL,pr
    def mids(r,k):
        r=r[:k]+r[k:];q=np.array(r);return mid[e[q]],ln[q]
    def par(x):
        q,l=x;c=np.cumsum(l);g=np.arange(0,c[-1],120);z=np.minimum(np.searchsorted(c,g),len(q)-1);p=q[z]*[71000,111200];cc=c[z]
        D=np.hypot(p[:,None,0]-p[None,:,0],p[:,None,1]-p[None,:,1])
        return float(((D<260)&(np.abs(cc[:,None]-cc[None,:])>900)).any(1).mean())
    def edges(pr,z,v):
        r=[]
        while v!=z:
            q=int(pr[v]);r.append(key[(min(q,v),max(q,v))]);v=q
        return r
    Da,La,Pa=tree(s,G);Db,Lb,Pb=tree(t,G)
    def fin(r,pp):
        co=[P[s]];cur=s
        for z in r:
            g=np.array(pts[off[e[z]]:off[e[z]+0]+0] if False else pts[off[e[z]]:off[e[z]+1]])
            nx=int(hi[z]) if int(lo[z])==cur else int(lo[z])
            if A[e[z]]!=n[cur]: g=g[::-1]
            co+=list(g[1:]);cur=nx
        co=np.array(co);E=e[np.array(r)];l=L[E];tot=l.sum()
        gap=np.hypot(np.diff(co[:,0])*71000,np.diff(co[:,1])*111200)
        return dict(i=i,km=float(tot/1000),want=km,crow=cr/1000,soft=float(l[soft[E]].sum()/tot),green=float((l*green[E]).sum()/tot),big=float(l[big[E]].sum()/tot),par=pp,ds=ds,dt=dt,end=bool(cur==t),gap=float(gap.max()),pts=co.round(6).tolist())
    base=edges(Pa,s,t)[::-1];best=None
    if La[t]<T*.93:
        S=La+Lb;c=Da+Db;ok=np.flatnonzero((S>T*.72)&(S<T*1.06)&np.isfinite(c))
        sc=c[ok]/S[ok]+.5*np.maximum(0,.97-S[ok]/T);ok=ok[np.argsort(sc)]
        seen=set();tries=0
        for q in ok:
            g=(int(P[q,0]*71),int(P[q,1]*111))
            if g in seen: continue
            seen.add(g);tries+=1
            if tries>220: break
            r1=edges(Pa,s,int(q))[::-1];used=np.array(r1,int)
            # terugweg zonder dezelfde paden: straf gebruikte randen
            r2=edges(Pb,t,int(q))
            ov=ln[np.array(list(set(r1)&set(r2)),int)].sum() if set(r1)&set(r2) else 0
            r=r1+r2;tot=ln[np.array(r)].sum();val=w[np.array(r)].sum()/tot+.5*max(0,.97-tot/T)+2.2*par(mids(r1+r2[::1],len(r1)))
            # te dicht langs elkaar lopen telt ook
            pa=P[lo[np.array(r1)]] if r1 else P[:0]
            if best is None or val<best[0]: best=(val,r,ov)
    if best is None: best=(w[np.array(base)].sum()/ln[np.array(base)].sum(),base,0)
    out=[fin(best[1],par(mids(best[1],0)))]
    bl=ln[np.array(base)].sum()
    if 6000<bl<out[0]['km']*780: out.append(fin(base,par(mids(base,0))))
    return out
if __name__=='__main__':
    J=json.load(open('jobs.json'));pick=sys.argv[1:]
    if pick:J=[J[int(x)] for x in pick]
    with Pool(4) as p:R=[y for x in p.map(route,J,chunksize=1) for y in x]
    json.dump(R,open('routes.json' if not pick else 'test.json','w'))
    for q in R:print(q['i'],*[round(q[k],2) for k in('want','km','crow','soft','green','big','par','ds','dt','gap')],q['end'])
