"""Raster van groen en water"""
# groen- en waterraster, 25 m
import pyarrow.parquet as pq, pyarrow.compute as pc, numpy as np, shapely
from PIL import Image, ImageDraw
X0,Y1,X1,Y0=2.4,51.6,6.5,49.4; sx=71000/25; sy=111200/25
W=int((X1-X0)*sx);H=int((Y1-Y0)*sy)
im=Image.new('L',(W,H),0);d=ImageDraw.Draw(im)
def P(g,v):
    for p in (g.geoms if hasattr(g,'geoms') else [g]):
        if p.geom_type=='Polygon':
            c=np.asarray(p.exterior.coords)
            d.polygon(np.c_[(c[:,0]-X0)*sx,(Y1-c[:,1])*sy].ravel().tolist(),fill=v)
        elif 'Line' in p.geom_type:
            c=np.asarray(p.coords); d.line(np.c_[(c[:,0]-X0)*sx,(Y1-c[:,1])*sy].ravel().tolist(),fill=v,width=5)
def go(f,cls,v):
    t=pq.read_table(f+'.parquet',columns=['geometry','class'],filters=[('class','in',cls)])
    for g in shapely.from_wkb(t['geometry'].to_numpy(zero_copy_only=False)):P(g,v)
    print(f,cls,t.num_rows,flush=True)
go('lu',['meadow','farmland','orchard','vineyard','grass'],1)
go('lu',['residential','industrial','commercial','retail','farmyard'],0)
go('lu',['park','village_green','nature_reserve','recreation_ground'],3)
go('land',['forest','wood','scrub','heath','wetland','sand','beach','dune','grassland'],4)
im.save('green.png',compress_level=1)
im=Image.new('L',(W,H),0);d=ImageDraw.Draw(im)
go('water',['river','canal','lake','reservoir','oxbow'],1)
im.save('water.png',compress_level=1)
