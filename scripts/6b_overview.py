"""Overzichtskaart"""
# overzicht van België uit het groenraster
import os,json,numpy as np,math,re,subprocess
from PIL import Image,ImageDraw;Image.MAX_IMAGE_PIXELS=None
K=250;c=math.cos(math.radians(50.5));G=np.array(Image.open('green.png'));Wt=np.array(Image.open('water.png'))
s=6;W,H=640*s,530*s;x=(np.arange(W)+.5)/s;y=(np.arange(H)+.5)/s
ix=((2.5+x/K/c)-2.4)*2840;iy=(51.6-(51.55-y/K))*4448
ok=(ix>=0)&(ix<G.shape[1]);ix=np.clip(ix,0,G.shape[1]-1).astype(int);iy=np.clip(iy,0,G.shape[0]-1).astype(int)
g=G[iy][:,ix];w=Wt[iy][:,ix]
rgb=np.zeros((H,W,3),'u1');rgb[:]=(238,243,205);rgb[g==1]=(224,241,193);rgb[g==3]=(189,235,176);rgb[g==4]=(150,217,163);rgb[w>0]=(134,205,247)
out=json.load(open('net.json'))['out']
M=Image.new('L',(W,H),0);d=ImageDraw.Draw(M)
for r in out.split('Z'):
    if not r:continue
    p=[tuple(float(v)*s for v in q.split()) for q in r[1:].split('L')];d.polygon(p,fill=255)
im=Image.fromarray(rgb);im.putalpha(M);im.resize((640*3,530*3),Image.LANCZOS).save(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','site','maps','be.webp'),quality=60,method=5)
