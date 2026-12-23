"""Hoogte (Copernicus DEM in dem/), dorpen en vereenvoudigde lijnen"""
import json,numpy as np,tifffile,math,re,unicodedata
R=json.load(open('routes.json'));N=json.load(open('w.json'));P=json.load(open('places.json'))
D={}
def dem(lo,la):
    k=(int(la),int(lo))
    if k not in D:D[k]=tifffile.imread('dem/%d%d.tif'%k)
    a=D[k];h,w=a.shape;x=(lo-k[1])*w-.5;y=(k[0]+1-la)*h-.5;x=min(max(x,0),w-1.001);y=min(max(y,0),h-1.001);i,j=int(y),int(x);u,v=y-i,x-j
    return float(a[i,j]*(1-u)*(1-v)+a[i,j+1]*(1-u)*v+a[i+1,j]*u*(1-v)+a[i+1,j+1]*u*v)
def rdp(p,t):
    k=np.zeros(len(p),bool);k[[0,-1]]=1;st=[(0,len(p)-1)]
    while st:
        a,b=st.pop()
        if b-a<2:continue
        d=p[b]-p[a];q=p[a+1:b]-p[a];n=np.hypot(*d)
        h=np.hypot(q[:,0],q[:,1]) if n<1e-6 else np.abs(d[0]*q[:,1]-d[1]*q[:,0])/n
        i=h.argmax()
        if h[i]>t:i+=a+1;k[i]=1;st+=[(a,i),(i,b)]
    return np.flatnonzero(k)
slug=lambda s:re.sub('[^a-z0-9]+','-',unicodedata.normalize('NFD',s).encode('ascii','ignore').decode().lower()).strip('-')
PX=np.array([[p[3]*71000,p[4]*111200] for p in P]);out=[];cnt={}
for r in R:
    a=np.array(r['pts']);xy=a*[71000,111200];dd=np.diff(a,axis=0)*np.c_[111320*np.cos(np.radians(a[1:,1])),np.full(len(a)-1,111195.)];s=np.r_[0,np.cumsum(np.hypot(*dd.T))];L=s[-1]
    g=np.arange(0,L,50);lo=np.interp(g,s,a[:,0]);la=np.interp(g,s,a[:,1]);z=np.array([dem(x,y) for x,y in zip(lo,la)])
    # DSM bevat bomen en daken: laag percentiel en dan afvlakken
    q=np.array([np.percentile(z[max(0,i-3):i+4],25) for i in range(len(z))]);q=np.convolve(np.pad(q,4,'edge'),np.ones(9)/9,'valid')
    up=0;ref=q[0]
    for v in q:
        if v>ref+4:up+=v-ref;ref=v
        elif v<ref-4:ref=v
    k=rdp(xy,4);ele=np.interp(s[k],g,q)
    n=N[r['i']];via=[];last=-9
    m=np.argmin(np.hypot(PX[:,None,0]-xy[None,k,0],PX[:,None,1]-xy[None,k,1]),axis=1);d=np.hypot(PX[:,0]-xy[k][m,0],PX[:,1]-xy[k][m,1])
    c=[(s[k][m[i]],i) for i in np.flatnonzero(d<750) if P[i][5]!='hamlet' and 900<s[k][m[i]]<L-900]
    first=r['i'] not in cnt;cnt[r['i']]=1
    out.append(dict(i=r['i'],id=slug(n[0])+'-'+slug(n[1])+('' if first else '-kort'),kort=not first,km=round(L/1000,1),up=int(round(up,-1)),soft=round(r['soft']*100),green=round(r['green']*100),via=[[P[i][0],P[i][1],P[i][2]] for _,i in sorted(c)][:6],
      pts=[[round(float(x),5),round(float(y),5),round(float(e),1)] for (x,y),e in zip(a[k],ele)],prof=[int(round(v)) for v in np.interp(np.linspace(0,L,60),g,q)]))
json.dump(out,open('walks.json','w'),ensure_ascii=False)
print(len(out),sum(len(w['pts']) for w in out),len({w['id'] for w in out}))
for w in out[:3]+out[60:66]+out[-3:]:print(w['id'],w['km'],w['up'],w['soft'],w['green'],[v[0] for v in w['via']],min(w['prof']),max(w['prof']))
