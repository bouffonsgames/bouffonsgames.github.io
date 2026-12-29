# Map Désert de Ball vs Ball, à partir de l'image finale de Gemini (outils/map-desert/desert-final.webp, agrandie par outils/agrandir_x4.py).
# Recale l'image sur le modèle commun à toutes les maps (bord de 32 sur les 4 côtés) et efface les contours foncés des murs (demandé).
# Pour une autre map : changer X0, X1, Y0, Y1, le pied des murs dans l'image. Usage : python3 outils/bvb_map_desert.py
import cv2,numpy as np
from PIL import Image
S=np.asarray(Image.open('outils/map-desert/desert-final.webp').convert('RGB')).astype(np.float32)/255; Z=S.shape[0]/1024; N=S.shape[0]
X0,X1,Y0,Y1=49,975,49,975   # en pixels sur 1024
# contours des murs : un trait foncé et fin est remplacé par la pierre qui l'entoure ; les grandes ombres ne bougent pas
def sans_traits(im,t): return cv2.GaussianBlur(cv2.morphologyEx(im,cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(t,t))),(0,0),1.6)
x=np.arange(N)/Z; U,W=np.meshgrid(x,x); d=np.minimum.reduce([U-X0,X1-U,W-Y0,Y1-W]); coin=np.hypot(np.minimum(U-X0,X1-U),np.minimum(W-Y0,Y1-W))
mur=np.clip((4-d)/2,0,1); mur=np.maximum(mur,np.clip((34-coin)/6,0,1))
c=np.where(np.minimum(U-X0,X1-U)<np.minimum(W-Y0,Y1-W),np.abs(W-(Y0+Y1)/2),np.abs(U-(X0+X1)/2)); mur=np.maximum(mur,np.clip((13-d)/3,0,1)*np.clip((c-66)/3,0,1)*np.clip((158-c)/3,0,1))[...,None]   # les piliers dépassent un peu
F=sans_traits(S,15); trait=np.clip((F.mean(2,keepdims=True)-S.mean(2,keepdims=True)-.015)/.05,0,1); S=S*(1-trait*mur*.88)+F*trait*mur*.88
S=np.clip(S+(S-cv2.GaussianBlur(S,(0,0),2))*.25,0,1).astype(np.float32)
C=32
def carte(T):
    V=T+2*C; px=round(V*2.909); u=(np.arange(px)+.5)/px*V
    m=lambda a,b:np.interp(u,[0,C,C+T,V],[1,a,b,1023])*Z
    gx,gy=np.meshgrid(m(X0,X1),m(Y0,Y1)); o=cv2.remap(S,gx.astype(np.float32),gy.astype(np.float32),cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE).clip(0,1)
    U,W=np.meshgrid(u,u); d=np.minimum.reduce([U-C,C+T-U,W-C,C+T-W]); o*=1-.20*(np.exp(-(np.clip(d,0,None)/8)**2)*np.clip((d+3)/4,0,1))[...,None]   # ombre douce au pied des murs, au lieu d'un trait
    return Image.fromarray((o.clip(0,1)*255).astype(np.uint8))
if __name__=="__main__":
    for T in (640,736,832): carte(T).save(f"jeux/ball-vs-ball/maps/desert-{T}.webp",quality=89,method=6)
