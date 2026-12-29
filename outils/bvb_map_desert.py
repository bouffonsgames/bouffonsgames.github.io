# Map Désert de Ball vs Ball, à partir d'une image de Gemini (outils/map-desert, agrandie ×4 par ESRGAN).
# Nettoie l'image, enlève l'étiquette, puis la remet sur le modèle commun à toutes les maps : bord de 32 sur les 4 côtés,
# coins d'environ 50, ornement au milieu de chaque côté, motif rond au centre. Usage : python3 outils/bvb_map_desert.py
import cv2,numpy as np
from PIL import Image
def kuwahara(im,r,q=8,n=8):   # grandes touches lisses, bords nets
    k=2*r+1; yy,xx=np.mgrid[-r:r+1,-r:r+1]; ang=np.arctan2(yy,xx); d=np.hypot(xx,yy)/r; num=np.zeros_like(im);den=np.zeros(im.shape[:2]+(1,),np.float32)
    for i in range(n):
        a=(ang-i*2*np.pi/n+np.pi)%(2*np.pi)-np.pi; m=np.exp(-(a/(np.pi/n*1.1))**2)*np.exp(-2*d*d)*(d<=1); m=(m/m.sum()).astype(np.float32)
        mu=cv2.filter2D(im,-1,m); v=cv2.filter2D(im*im,-1,m)-mu*mu; p=1/(1+(np.sqrt(np.clip(v.sum(2,keepdims=True),0,None))*30)**q); num+=mu*p; den+=p
    return num/np.maximum(den,1e-12)
Z=4; S=np.asarray(Image.open('outils/map-desert/desert-x4.webp').convert('RGB')).astype(np.float32)/255
S=kuwahara(S,4); S=np.clip(S+(S-cv2.GaussianBlur(S,(0,0),2.2))*.55,0,1)
# étiquette du haut : remplacée par l'entrée du bas, retournée, un peu plus sombre comme le reste du mur du haut
y=np.arange(0,66*Z); bas=S[np.clip(517*Z-y,0,S.shape[0]-1)]*np.array([.90,.88,.86],np.float32); X=np.arange(S.shape[1])/Z
w=(np.clip((X-198.4)/1.2,0,1)*np.clip((318.2-X)/1.2,0,1))[None,:,None]*np.clip((64-y/Z)/6,0,1)[:,None,None]; S[:66*Z]=S[:66*Z]*(1-w)+bas*w
C=32
def carte(T):
    V=T+2*C; px=round(V*2.909); u=(np.arange(px)+.5)/px*V; e=16   # e : place laissée aux pans coupés des coins
    k=int(px*5/V)|1; ker=np.hanning(k+2)[1:-1]; ker/=ker.sum(); lis=lambda m:np.convolve(np.r_[m[0]-(m[1]-m[0])*np.arange(k,0,-1),m,m[-1]+(m[-1]-m[-2])*np.arange(1,k+1)],ker,'same')[k:-k]
    droit=lambda a:lis(np.interp(u,[0,C,C+T,V],[13,a,456,500])); coins=lambda a:lis(np.interp(u,[0,C,C+e,96,V-96,C+T-e,C+T,V],[13,a,a+24,a+(96-C)*(456-a)/T,456-(96-C)*(456-a)/T,432,456,500]))
    pres=np.clip((84-np.minimum(u,V-u))/34,0,1); pres=pres*pres*(3-2*pres)   # les pans coupés ne sont resserrés que près des coins
    gx=droit(57)[None,:]*(1-pres[:,None])+coins(57)[None,:]*pres[:,None]; gy=droit(60)[:,None]*(1-pres[None,:])+coins(60)[:,None]*pres[None,:]
    o=cv2.remap(S.astype(np.float32),(gx*Z).astype(np.float32),(gy*Z).astype(np.float32),cv2.INTER_CUBIC).clip(0,1)
    # sol un peu plus sombre et plus calme que les murs, pour bien voir les billes
    U,W=np.meshgrid(u,u); d=np.minimum.reduce([U-C,C+T-U,W-C,C+T-W]); m=np.clip((d+1)/5,0,1)[...,None]
    f=cv2.GaussianBlur(o,(0,0),px/90); sol=(f+(o-f)*.8)*np.array([.88,.80,.70]); o=o*(1-m)+sol*m
    pied=np.exp(-(np.clip(d,0,None)/8)**2)*np.clip((d+3)/3,0,1); o*=1-.22*pied[...,None]
    return Image.fromarray((o.clip(0,1)*255).astype(np.uint8))
if __name__=="__main__":
    for T in (640,736,832): carte(T).save(f"jeux/ball-vs-ball/maps/desert-{T}.webp",quality=88,method=6)
