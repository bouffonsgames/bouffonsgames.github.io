#!/usr/bin/env python3
# Ball vs Ball : le nœud du Ballon, découpé dans la planche de Gemini (1024 x 1024, quatre propositions ; la n° 2 est utilisée), sans sa ficelle, sans contour foncé, en mat.
# Range noeud0 à noeud3 (une couleur de joueur chacun) dans jeux/ball-vs-ball/sprites/ballon/.
# Usage : python3 outils/bvb_ballon_pieces.py planche_gemini.png   (numpy, opencv-python, pillow)
import sys, os
import numpy as np, cv2
from PIL import Image
ICI = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "jeux", "ball-vs-ball", "sprites", "ballon"); os.makedirs(ICI, exist_ok=True)
K=6; X0,Y0,LW,LH=-34,18,76,74   # fenêtre en unités, repère : centre de la bille, nœud vers le bas
im=np.array(Image.open(sys.argv[1]).convert("RGB")).astype(np.float32); H,W=im.shape[:2]
J=[(217,47,58),(27,120,224),(20,170,94),(232,166,24)]
D={2:(768,67,170,.62)}   # la proposition 2 de la planche : centre et rayon de sa bille, et début de la découpe
Y,X=np.mgrid[0:H,0:W]
for n,(cx,cy,R,h) in D.items():
    r,g,b=im[...,0],im[...,1],im[...,2]; blanc=(im.min(2)>232)
    obj=~blanc; x=X-cx; y=Y-cy; obj&=(np.abs(x)<R*1.06)&(y>R*h)&(y<R*1.95)&(X>6)&(X<1018)&(X>520)
    ficelle=(r-g<72)
    if n==2: obj&=~(ficelle&(x>44)&(y>R*1.13))
    o=obj.astype(np.uint8); o=cv2.morphologyEx(o,cv2.MORPH_OPEN,np.ones((3,3),np.uint8)); q,l,st,_=cv2.connectedComponentsWithStats(o); o=(l==1+np.argmax(st[1:,4])).astype(np.uint8); o=cv2.morphologyEx(o,cv2.MORPH_CLOSE,np.ones((3,3),np.uint8))
    c=im.copy(); m=cv2.erode(o,np.ones((3,3),np.uint8),iterations=3)   # le fin contour foncé disparaît : le bord reprend la couleur de l'intérieur
    for _ in range(9):
        G=cv2.dilate(m,np.ones((3,3),np.uint8)); w=cv2.blur(m.astype(np.float32),(3,3)); v=cv2.blur(c*m[...,None],(3,3))/np.maximum(w,1e-3)[...,None]; z=(G>0)&(m==0); c[z]=v[z]; m=G
    el=lambda q: cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(q,q)); u8=np.clip(c,0,255).astype(np.uint8)   # les traits foncés fins à l'intérieur disparaissent aussi (contours, fibres de la ficelle)
    rg=cv2.GaussianBlur(np.clip((c[...,0]-c[...,1]-62)/40,0,1),(0,0),1.)[...,None]; f_r=cv2.GaussianBlur(cv2.morphologyEx(u8,cv2.MORPH_CLOSE,el(9)),(0,0),1.6).astype(np.float32); f_c=cv2.GaussianBlur(cv2.medianBlur(cv2.morphologyEx(u8,cv2.MORPH_CLOSE,el(5)),5),(0,0),1.).astype(np.float32)
    c=c*(1-(rg*.85+(1-rg)*.75))+f_r*rg*.85+f_c*(1-rg)*.75
    al=cv2.GaussianBlur(cv2.erode(o,np.ones((3,3),np.uint8)).astype(np.float32),(0,0),.8)
    rouge=cv2.GaussianBlur(np.clip((c[...,0]-c[...,1]-62)/40,0,1),(0,0),.6)[...,None]; L=c@np.array([.5,.3,.2],np.float32); ref=np.median(L[(rouge[...,0]>.9)&(al>.9)])
    s=48/R*.985
    for p,col in enumerate(J):
        k=(L/ref)[...,None]; B=np.array(col,np.float32); t=np.where(k<1,B*np.maximum(k,0)**1.15,B+(255-B)*np.clip(k-1,0,1)*.62); q=c*(1-rouge)+t*rouge   # reflets adoucis
        M=np.float32([[s*K,0,(-cx*s-X0)*K],[0,s*K,(-cy*s-Y0)*K]]); pm=cv2.warpAffine(np.dstack([q*al[...,None],al*255]),M,(LW*K,LH*K),flags=cv2.INTER_CUBIC); A=np.clip(pm[...,3:]/255,0,1); pm[...,:3]=np.where(A>.004,pm[...,:3]/np.maximum(A,.004),0)
        Image.fromarray(np.clip(np.round(pm),0,255).astype(np.uint8),"RGBA").save(os.path.join(ICI, f"noeud{p}.webp"),quality=93,method=6)
