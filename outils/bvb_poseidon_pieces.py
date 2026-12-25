"""Ball vs Ball : découpe la planche mate de Poséidon (fond vert : couronne, canon à eau, harpon, tentacule).

Usage : python3 outils/bvb_poseidon_pieces.py planche.webp
Sortie : jeux/ball-vs-ball/sprites/poseidon/{couronne,canon,harpon,longue}{0..3}.webp, une version par couleur de joueur (rouge, bleu, vert, or).
La tentacule du dessin est courbée et courte : on en reprend la coupe (dos, ventre) et une ventouse, remontées sur une longue bande droite que poseidon.js plie.
"""
import sys,pathlib
import numpy as np,cv2
from PIL import Image
if len(sys.argv)!=2:sys.exit(__doc__)
SORTIE=pathlib.Path(__file__).resolve().parent.parent/"jeux"/"ball-vs-ball"/"sprites"/"poseidon"
im=np.asarray(Image.open(sys.argv[1]).convert("RGB"));a=im.astype(np.float32)
v=a[...,1]-np.maximum(a[...,0],a[...,2]);fond=float(np.median(v[:40]));al=np.clip(1-(v-6)/(fond*.86-6),0,1)
G=lambda z,s:cv2.GaussianBlur(z.astype(np.float32),(0,0),s)
n,lab,st,_=cv2.connectedComponentsWithStats((al>.5).astype(np.uint8));g=[i for i in range(1,n) if st[i,4]>3000];
ded=cv2.erode((al>.98).astype(np.uint8),np.ones((5,5),np.uint8));_,pr=cv2.distanceTransformWithLabels(1-ded,cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL);ys,xs=np.nonzero(ded);t=np.zeros(pr.max()+1,int);t[pr[ys,xs]]=np.arange(len(ys));k=t[pr];p=im[ys[k],xs[k]]
for _ in range(6):p=cv2.bilateralFilter(p,11,17,7)
p=p.astype(np.float32)
# reflets durs : on rabat ce qui dépasse trop du voisinage, puis on fond
def adoucir(p,m,s=9,garde=.42):
    L=p@np.array([.3,.59,.11],np.float32);b=G(L*m,s)/(G(m,s)+1e-3);e=np.clip(L-b-6,0,None);k=G(np.where(e>0,(b+6+e*garde)/np.maximum(L,1),1),1.6);return p*k[...,None]
m=p.mean(2,keepdims=True);p=np.clip(m+(p-m)*1.04,0,255)
C=np.array([[238,38,56],[31,134,242],[20,189,104],[247,174,12]],np.float32)
def teinte(p,q,force=1.16,s0=14):
    r,g_,b=p[...,0],p[...,1],p[...,2];w=np.minimum(g_,b);rouge=np.clip((r-np.maximum(g_,b)-s0)/30,0,1)*np.clip((46-(g_-b))/22,0,1);f=(r-w)/200*force;c=C[q];mc=c.min();out=(w-8)[...,None]+(mc-38)*np.clip(f,0,1)[...,None]+f[...,None]*(c-mc);return np.clip(p+(out-p)*(rouge*(.62 if q==0 else 1))[...,None],0,255)
def sauver(n,rgb,A,e=1.):
    i=Image.fromarray(np.dstack([rgb,A*255]).clip(0,255).astype(np.uint8),"RGBA").convert("RGBa");i=i.resize((round(i.width*e),round(i.height*e)),Image.LANCZOS).convert("RGBA");i=i.crop(i.getchannel("A").point(lambda v:255*(v>20)).getbbox()) if n.startswith("couronne") else i;i.save(SORTIE/f"{n}.webp",quality=92,method=6)
yy,xx=np.mgrid[:1024,:1024].astype(np.float32)
par=lambda x0,y0:[i for i in g if abs(st[i,0]-x0)<25 and abs(st[i,1]-y0)<25][0]
cr,ca,ha,te=par(77,94),par(546,104),par(78,438),par(80,748)
# couronne : le dessous visible est retiré, le bas suit la bille
x,y,w,h,_=st[cr];bas=y+h-15-22*np.sqrt(np.clip(1-((xx-278)/170)**2,0,1));A=al*(cv2.dilate((lab==cr).astype(np.uint8),np.ones((3,3))))*np.clip(bas-yy+.5,0,1)
for q in range(4):sauver(f"couronne{q}",teinte(p,q)[y-2:y+h+2,x-2:x+w+2],A[y-2:y+h+2,x-2:x+w+2],.9)
for nom,i,e in(("canon",ca,.72),("harpon",ha,.62)):
    x,y,w,h,_=st[i];s=np.s_[y-3:y+h+3,x-3:x+w+3];pass
    for q in range(4):sauver(f"{nom}{q}",teinte(p,q)[s],(al*cv2.dilate((lab==i).astype(np.uint8),np.ones((3,3))))[s],e)
# ================= tentacule : coupe moyenne du dessin (dos, ventre) + une ventouse, remontées sur une longue bande droite
x,y,w,h,_=st[te];M_=(lab==te);sand=(a[...,1]-a[...,2]>14)&(p[...,1]>140)&(p[...,1]-p[...,2]>14)&(cv2.erode(M_.astype(np.uint8),np.ones((9,9),np.uint8))>0);sand=cv2.dilate(sand.astype(np.uint8),np.ones((3,9),np.uint8))>0
cols=[];
for X in range(120,820,3):
    ysn=np.nonzero(M_[:,X])[0];top,bot=ysn[0],ysn[-1]
    # bas du ventre : là où il n'y a pas de ventouse
    if sand[bot-45:bot,X].any():continue
    v_=np.linspace(top+1,bot-1,120);cols.append(np.stack([np.interp(v_,np.arange(1024),p[:,X,c]) for c in range(3)],1))
cols=np.array(cols);
prof=np.median(np.array(cols),0)
prof=cv2.GaussianBlur(prof.astype(np.float32)[:,None],(1,9),2.2)[:,0]

VENT=(297,876,25,17)
K=4;LG,EP=620,44;Wd,Hd=LG*K,EP*K;YY,XX=np.mgrid[:Hd,:Wd].astype(np.float32);XX/=K;YY=YY/K-EP/2
dist=np.clip(LG-5-XX,0,None);W=np.where(dist>210,11.6,1.9+9.7*(np.minimum(dist,210)/210)**.72)
bout=np.clip(1-((XX-(LG-5))/1.9)**2,0,1);W=np.where(XX>LG-5,1.9*np.sqrt(bout),W);A=np.clip((W-np.abs(YY))*K+.5,0,1)*(W>.05)
v_=np.clip((YY/np.maximum(W,.1)+1)/2,0,1)*(len(prof)-1);i0=np.minimum(v_.astype(int),len(prof)-2);f=(v_-i0)[...,None];B=prof[i0]*(1-f)+prof[i0+1]*f
vv=np.abs(YY)/np.maximum(W,.1);B=B*(1-.20*np.clip((vv-.72)/.28,0,1)**1.6)[...,None]   # bords à peine plus sombres : le volume
# ventouse : celle du dessin (283,876), détourée en ellipse
cxv,cyv,rxv,ryv=(int(x) for x in VENT);q0=p[cyv-ryv-4:cyv+ryv+5,cxv-rxv-4:cxv+rxv+5]
Yv,Xv=np.mgrid[:q0.shape[0],:q0.shape[1]].astype(np.float32);ev=np.sqrt(((Xv-rxv-4)/rxv)**2+((Yv-ryv-4)/ryv)**2);mv=np.clip((1-ev)*rxv/1.5+.5,0,1)
X0=14.
while X0<LG-14:
    w0=float(np.interp(X0,XX[0],W[0]));rr=w0*.43
    if rr<1.1:break
    y0=w0*.52;sx=rr*K;sy=sx*.86;qx,qy=int(np.ceil(sx*1.5)),int(np.ceil(sy*1.5));cx,cy=X0*K,(y0+EP/2)*K;ix,iy=int(cx),int(cy);yy_,xx_=np.mgrid[iy-qy:iy+qy+1,ix-qx:ix+qx+1].astype(np.float32);ux,uy=(xx_-cx)/sx,(yy_-cy)/sy
    bl=max(1,rxv/sx);src=cv2.GaussianBlur(q0,(0,0),bl*.45) if bl>1.2 else q0;im_=cv2.remap(src,ux*rxv+rxv+4,uy*ryv+ryv+4,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE);e_=np.sqrt(ux*ux+uy*uy)
    s_=np.s_[iy-qy:iy+qy+1,ix-qx:ix+qx+1];om=np.clip(1.32-np.sqrt(ux**2+(uy-.10)**2),0,.32)/.32*.34;B[s_]*=(1-om)[...,None]*np.array([1,1,1])+om[...,None]*np.array([.62,.42,.42]);mm=np.clip((1-e_)*sx/1.4+.5,0,1)[...,None];B[s_]=B[s_]*(1-mm)+im_*mm;X0+=rr*2.62+2.6
for q in range(4):sauver(f"longue{q}",teinte(B,q),A,.75)
