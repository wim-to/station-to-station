"""Kosten per wegstuk: paden en groen zijn goedkoop, drukke wegen duur"""
# zet alles om naar losse .npy zodat elk proces ze kan delen (mmap)
import numpy as np
from PIL import Image; Image.MAX_IMAGE_PIXELS=None
z=np.load('edges.npz');C=z['C'];S=z['S'];U=z['U'];F=z['F'];L=z['L'];pts=z['pts'];off=z['off']
G=np.array(Image.open('green.png'));Wt=np.array(Image.open('water.png'))
ix=np.clip(((pts[:,0]-2.4)*2840).astype(int),0,G.shape[1]-1);iy=np.clip(((51.6-pts[:,1])*4448).astype(int),0,G.shape[0]-1)
g=G[iy,ix].astype('f4');w=Wt[iy,ix].astype('f4')
n=np.diff(off);gs=np.add.reduceat(g>=3,off[:-1])/n;op=np.add.reduceat(g>=1,off[:-1])/n;ws=np.add.reduceat(w,off[:-1])/n
base={'path':1.,'track':1.,'bridleway':1.,'footway':1.05,'steps':1.2,'pedestrian':1.3,'cycleway':1.45,'living_street':1.6,'service':1.8,'residential':2.0,'unclassified':1.9,'unknown':1.8,'tertiary':3.4,'secondary':6,'primary':9}
c=np.array([base.get(x,2.5) for x in C],'f4')
soft=np.isin(C,['path','track','bridleway'])|((C=='footway')&~np.isin(S,['sidewalk','crosswalk']))
c[(S=='sidewalk')|(S=='crosswalk')]=2.0
c[(U=='paved')&(C=='track')]=1.25
c[F&(c>2)]*=.8
c*=1-.22*gs; c*=1-.08*op; c*=1-.12*np.minimum(ws,1)
off1=soft&(U!='paved')
np.save('cost',(c*L).astype('f4'));np.save('L',L);np.save('A',z['A']);np.save('B',z['B']);np.save('pts',pts);np.save('off',off)
np.save('soft',off1);np.save('green',gs.astype('f4'));np.save('big',np.isin(C,['tertiary','secondary','primary']))
np.save('mid',pts[(off[:-1]+off[1:])//2])
N=max(z['A'].max(),z['B'].max())+1;xy=np.zeros((N,2));xy[z['A']]=pts[off[:-1]];xy[z['B']]=pts[off[1:]-1];np.save('xy',xy)
print('ok',soft.mean(),gs.mean())
