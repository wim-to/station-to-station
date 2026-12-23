"""Tekent de kaart per wandeling"""
import json,math,numpy as np,shapely,pyarrow.parquet as pq,os,sys
from shapely.strtree import STRtree
from PIL import Image,ImageDraw
from multiprocessing import Pool
Image.MAX_IMAGE_PIXELS=None
K=250;c=math.cos(math.radians(50.5));OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','site','maps');os.makedirs(OUT,exist_ok=True)
C=dict(bg='#F6F3DC',meadow='#E3F3C4',field='#FBF0C6',forest='#9BDDA6',heath='#D9C6EE',wet='#BDE8D8',sand='#FFE7AE',park='#BDEBB0',town='#FFDCCB',work='#E6DDEB',water='#86CDF7')
LAY=[('lu',['farmland'],'field'),('lu',['meadow','orchard','vineyard','grass'],'meadow'),('lu',['residential','farmyard'],'town'),('lu',['industrial','commercial','retail'],'work'),('lu',['park','village_green','recreation_ground','cemetery'],'park'),('land',['grassland'],'meadow'),('land',['forest','wood','scrub'],'forest'),('land',['heath'],'heath'),('land',['wetland'],'wet'),('land',['sand','beach','dune'],'sand'),('water',['water','pond','lake','reservoir','basin','river','canal','oxbow','fishpond','stream'],'water')]
W=json.load(open('walks.json'));boxes={}
for w in W:
    a=np.array(w['pts'])[:,:2];x=(a[:,0]-2.5)*c*K;y=(51.55-a[:,1])*K;b=boxes.get(w['i']);b2=[x.min(),y.min(),x.max(),y.max()]
    boxes[w['i']]=b2 if b is None else [min(b[0],b2[0]),min(b[1],b2[1]),max(b[2],b2[2]),max(b[3],b2[3])]
B={}
for i,(x0,y0,x1,y1) in boxes.items():
    w=max(x1-x0,(y1-y0)*640/530)*1.36+1;h=w*530/640;cx,cy=(x0+x1)/2,(y0+y1)/2;B[i]=[round(float(v),2) for v in(cx-w/2,cy-h/2,w,h)]
def load(part):
    n,cl,k=part;t=pq.read_table(n+'.parquet',columns=['geometry','class'],filters=[('class','in',cl)])
    return shapely.from_wkb(t['geometry'].to_numpy(zero_copy_only=False)),k
def job(i):
    x,y,w,h=B[i];PW=2800;s=PW/w;PH=round(h*s);im=Image.new('RGB',(PW,PH),C['bg']);d=ImageDraw.Draw(im)
    q=shapely.box(2.5+x/K/c,51.55-(y+h)/K,2.5+(x+w)/K/c,51.55-y/K);m=s*K/111200
    f=lambda g:np.c_[((g[:,0]-2.5)*c*K-x)*s,((51.55-g[:,1])*K-y)*s].ravel().tolist()
    for (gs,k),T in zip(L,TR):
        for j in T.query(q):
            g=gs[j]
            for p in (g.geoms if hasattr(g,'geoms') else[g]):
                if p.geom_type=='Polygon':
                    e=f(np.asarray(p.exterior.coords))
                    if len(e)>5:d.polygon(e,fill=C[k])
                elif p.geom_type=='LineString' and k=='water':d.line(f(np.asarray(p.coords)),fill=C[k],width=max(3,int(5*m)))
    for col,cls,wd in ROADS:
        for z in(0,1) if wd>6 else (1,):
            for j in RT[col].query(q):d.line(f(np.asarray(RG[col][j].coords)),fill=col if z else '#E9CFA6',width=max(2,int(wd*m))+(0 if z else 5),joint='curve')
    im.resize((1400,PH//2),Image.LANCZOS).save(f'{OUT}/{i}.webp',quality=62,method=4);return os.path.getsize(f'{OUT}/{i}.webp')
if __name__=='__main__':
    L=[load(p) for p in LAY];TR=[STRtree(g) for g,_ in L]
    ROADS=[('#DDBE8E',['path','track','footway','bridleway'],4),('#FFFFFF',['residential','unclassified','living_street','service'],6),('#FFFFFE',['tertiary','secondary'],16),('#FFE08A',['primary','trunk','motorway'],24)]
    RG={};RT={}
    for col,cls,_ in ROADS:
        t=pq.read_table('seg.parquet',columns=['geometry','class'],filters=[('class','in',cls)]);RG[col]=shapely.from_wkb(t['geometry'].to_numpy(zero_copy_only=False));RT[col]=STRtree(RG[col])
    ids=sorted(B) if len(sys.argv)<2 else list(map(int,sys.argv[1:]))
    import multiprocessing as mp
    with mp.get_context('fork').Pool(3) as p:z=p.map(job,ids,chunksize=1)
    json.dump(B,open('boxes.json','w'));print(len(z),sum(z)/1e6,'MB')
