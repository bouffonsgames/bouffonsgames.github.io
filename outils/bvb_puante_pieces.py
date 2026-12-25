#!/usr/bin/env python3
# Ball vs Ball : la cheminée de la Balle puante, découpée dans l'image de Gemini (fond blanc, 1024 x 1024, anneau rouge, hublot vide), et ses bouffées de fumée.
# Range tour0 à tour3 (une couleur de joueur chacune), vitre, bouffee0 et bouffee1 dans jeux/ball-vs-ball/sprites/puante/.
# Usage : python3 outils/bvb_puante_pieces.py image_gemini.webp   (numpy, opencv-python, pillow)
import sys, os
sys.dont_write_bytecode = True
import bvb_chrono_pieces as B
from bvb_chrono_pieces import *
B.ICI = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "jeux", "ball-vs-ball", "sprites", "puante"); os.makedirs(B.ICI, exist_ok=True)
VERT = rampe("#56a552", "#8acb74", "#cdf0b4")
def bouffee():
    for v, L in enumerate(([(0, 4, 27), (-21, 8, 18), (20, 9, 19), (-9, -14, 20), (13, -13, 18), (0, 20, 18)], [(0, 0, 26), (-19, -7, 18), (-16, 14, 17), (8, 18, 19), (21, 2, 19), (10, -16, 19)])):
        t = Toile(100, 100, 50, 50, 3); m = t.masque(*[arc(x, y, r, r) for x, y, r in L]); m = cv2.GaussianBlur(m, (0, 0), 3.2 * t.k); m = np.clip((m - .5) * 1.25 + .5, 0, 1)
        t.peindre(m, VERT, 22, .7)
        t.sauver(f"bouffee{v}")
bouffee()
PX=13.6; K=7
im=np.array(Image.open(sys.argv[1]).convert("RGB")).astype(np.float32); H,W=im.shape[:2]; print(W,H,im[3,3])
proche=(im.min(2)>205).astype(np.uint8); n,lab=cv2.connectedComponents(proche); fond=np.isin(lab,np.unique(np.r_[lab[0],lab[-1],lab[:,0],lab[:,-1]])[1:] if proche[0,0]==0 else np.unique(np.r_[lab[0][proche[0]>0],lab[-1][proche[-1]>0]]))
obj=(~fond).astype(np.uint8); n,l,st,_=cv2.connectedComponentsWithStats(obj); obj=(l==1+np.argmax(st[1:,4])).astype(np.uint8)
sur=cv2.erode(obj,np.ones((3,3),np.uint8),iterations=2); a=cv2.GaussianBlur(cv2.erode(obj,np.ones((3,3),np.uint8)).astype(np.float32),(0,0),.9)
c=im.copy(); m=sur.copy()   # les bords reprennent la couleur de l'intérieur : aucun liseré blanc
for _ in range(8):
    g=cv2.dilate(m,np.ones((3,3),np.uint8)); w=cv2.blur(m.astype(np.float32),(3,3)); q=cv2.blur(c*m[...,None],(3,3))/np.maximum(w,1e-3)[...,None]; z=(g>0)&(m==0); c[z]=q[z]; m=g
rouge=np.clip((c[...,0]-np.maximum(c[...,1],c[...,2])-25)/45,0,1); rouge[330:]=0; rouge=cv2.GaussianBlur(rouge,(0,0),.7)[...,None]
L=c@np.array([.5,.3,.2],np.float32); ref=np.median(L[rouge[...,0]>.9])
J=[None,(27,120,216),(18,167,91),(228,160,20)]
def sortie(rgb,al,nom):
    x0,y0=512-33*PX,452-22*PX; w,h=66,59; M=np.float32([[K/PX,0,-x0*K/PX],[0,K/PX,-y0*K/PX]]); pm=np.dstack([rgb*al[...,None],al*255])
    pm=cv2.GaussianBlur(pm,(0,0),.75); o=cv2.warpAffine(pm,M,(w*K,h*K),flags=cv2.INTER_LINEAR); A=o[...,3:]/255; o[...,:3]=np.where(A>.003,o[...,:3]/np.maximum(A,.003),0)
    Image.fromarray(np.clip(np.round(o),0,255).astype(np.uint8),"RGBA").save(os.path.join(B.ICI, nom + ".webp"),quality=93,method=6); print(nom,o.shape)
for p in range(4):
    r=c
    if p:
        k=(L/ref)[...,None]; b=np.array(J[p],np.float32); t=np.where(k<1,b*k**1.1,b+(255-b)*np.clip(k-1,0,1)*.8); r=c*(1-rouge)+t*rouge
    sortie(r,a,f"tour{p}")
# vitre : ombre du cadre et voile doux, par-dessus le poison
P=np.array([[443,574],[581,574],[605,598],[605,654],[581,678],[443,678],[419,654],[419,598]],np.int32); v=np.zeros((H,W),np.uint8); cv2.fillPoly(v,[P],255,cv2.LINE_AA); v=v/255.
d=cv2.distanceTransform((v>.5).astype(np.uint8),cv2.DIST_L2,5); o=np.clip(1-d/20,0,1)**1.5*.6; Y,X=np.mgrid[0:H,0:W]; s=cv2.GaussianBlur((((X-468)/26)**2+((Y-600)/9)**2<1).astype(np.float32),(0,0),6)*.45
al=(o+s*(1-o))*v; rgb=np.where((s>o)[...,None],np.float32([235,255,230]),np.float32([14,28,18])); sortie(rgb.astype(np.float32),al.astype(np.float32),"vitre")
