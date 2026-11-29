"""Draw an independent reference from the already published numeric colliders.

Uses collider footprints at walking height, not a copied source SVG or artwork.
Service positions are exact geometry coordinates; no activity-map alignment used.
"""
from pathlib import Path
import json, gzip
import numpy as np
ROOT=Path(__file__).resolve().parent.parent
meta=json.loads((ROOT/'public/maps/3d/prison-feb40ef26d1b.json').read_text())
blob=gzip.decompress((ROOT/'public/maps/3d/prison-9473bdb16a00.bin').read_bytes())
def field(k):
 s=meta[k];return np.frombuffer(blob,dtype={'i16':'<i2','u16':'<u2','u8':'u1'}[s['type']],count=s['count'],offset=s['offset'])
centres=field('box_pos').reshape(-1,3)*meta['unit']+meta['origin']
sizes=field('box_size').reshape(-1,3)/100
quats=field('box_rot').reshape(-1,4)/32767
quats/=np.linalg.norm(quats,axis=1)[:,None]
corners=np.array([[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]])/2
def hull(points):
 pts=sorted(set(map(tuple,points)))
 def cross(o,a,b):return (a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0])
 def half(p):
  out=[]
  for x in p:
   while len(out)>1 and cross(out[-2],out[-1],x)<=0:out.pop()
   out.append(x)
  return out
 return half(pts)[:-1]+half(pts[::-1])[:-1]
floor=[];walls=[]
for c,s,q in zip(centres,sizes,quats):
 local=corners*s;xyz=q[:3];pts=local+2*np.cross(xyz,np.cross(xyz,local)+q[3]*local)+c
 low,high=pts[:,1].min(),pts[:,1].max()
 if low>10.5 or high<9.5:continue
 coords=hull(np.column_stack((pts[:,0],-pts[:,2])))
 poly='<polygon points="'+' '.join(f'{x:.2f},{z:.2f}' for x,z in coords)+'"/>'
 (floor if high<10 else walls).append(poly)
source='https://robrunwikijp.com/en/places/prison/3d/'
svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="-32 -27 64 54" role="img" aria-labelledby="title desc"><title id="title">Prison escape points</title><desc id="desc">Collider footprints with two escape points E1 and E2 and tattoo spot T. North is up. This is a separate geometry reference.</desc><rect x="-32" y="-27" width="64" height="54" fill="#1d241b"/><g fill="#58604f">'+''.join(floor)+'</g><g fill="#a5ae98">'+''.join(walls)+'</g>'
for x,z,label,color in [(12.8,15.7,'E1','#d5f839'),(-11.3,2.7,'E2','#d5f839'),(9.6,1.5,'T','#a9daf5')]:
 svg+=f'<g><circle cx="{x}" cy="{-z}" r="2.5" fill="{color}" stroke="#172013" stroke-width=".3"/><text x="{x}" y="{-z+.65}" text-anchor="middle" font-family="Arial,sans-serif" font-size="1.8" font-weight="bold" fill="#172013">{label}</text></g>'
svg+='<path d="M-26-16v-6m0 0-1.3 2m1.3-2 1.3 2" stroke="#d5f839" fill="none" stroke-width=".3"/><text x="-26" y="-23.5" fill="#d5f839" text-anchor="middle" font-family="Arial" font-size="2">N</text><text x="-28" y="25" fill="#d3dbc8" font-family="Arial" font-size="1.6">E1 / E2  ESCAPE    T  TATTOO SPOT</text></svg>'
(ROOT/'public/maps/prison-exits.svg').write_text(svg,encoding='utf-8')
print(f'Drew {len(floor)} floor and {len(walls)} wall footprints; 3 exact service positions. Source: {source}')
