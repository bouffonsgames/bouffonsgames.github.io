# Map Forêt de Ball vs Ball : prend l'image de Gemini, enlève les traits foncés, simplifie les détails, remet la zone de jeu au carré
# et calme l'herbe sous les billes. Usage : python3 outils/bvb_map_foret.py image.png  ->  jeux/ball-vs-ball/maps/foret-{640,736,832}.webp
# Pour une autre map : changer X0, X1, Y0, Y1 (le bord intérieur du décor dans l'image) et les couleurs du sol.
import cv2,numpy as np,sys
from PIL import Image
def kuwahara(im,r,q=8,n=8):   # Kuwahara généralisé : grandes touches lisses, bords nets
    lum=im.mean(2,keepdims=True); h,w=im.shape[:2]; k=2*r+1; yy,xx=np.mgrid[-r:r+1,-r:r+1]; ang=np.arctan2(yy,xx); d=np.hypot(xx,yy)/r
    num=np.zeros_like(im);den=np.zeros((h,w,1),np.float32)
    for i in range(n):
        a=(ang-i*2*np.pi/n+np.pi)%(2*np.pi)-np.pi; m=np.exp(-(a/(np.pi/n*1.1))**2)*np.exp(-2*d*d)*(d<=1); m=(m/m.sum()).astype(np.float32)
        mu=cv2.filter2D(im,-1,m); v=cv2.filter2D(im*im,-1,m)-mu*mu; s=np.sqrt(np.clip(v.sum(2,keepdims=True),0,None)); p=1/(1+(s*30)**q)
        num+=mu*p; den+=p
    return num/np.maximum(den,1e-12)
src=np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(np.float32)/255
Z=3; g=cv2.resize(src,None,fx=Z,fy=Z,interpolation=cv2.INTER_CUBIC).clip(0,1)
# 1. efface les traits foncés fins (fermeture), sans toucher aux ombres larges
el=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(15,15)); f=cv2.morphologyEx(g,cv2.MORPH_CLOSE,el); f=cv2.GaussianBlur(f,(0,0),1.5)
L=g.mean(2,keepdims=True); trait=np.clip((f.mean(2,keepdims=True)-L-.05)/.10,0,1); g=g*(1-trait*.85)+f*trait*.85
# 2. simplifie
g=kuwahara(g,13); g=kuwahara(g,8)
# 3. remet la zone de jeu au carré, décor serré sur les bords
X0,X1,Y0,Y1=156,852,176,824          # bord intérieur du décor dans l'image de Gemini
GX,DX,HY,BY=62,948,44,972            # ce qu'on garde autour
C=64
def carte(T,px=2048):
    V=T+2*C; u=(np.arange(px)+.5)/px*V
    mx=np.interp(u,[0,C,C+T,V],[GX,X0,X1,DX]); my=np.interp(u,[0,C,C+T,V],[HY,Y0,Y1,BY])
    # passage progressif, sans cassure visible à la limite
    k=int(px*10/V)|1; ker=np.hanning(k+2)[1:-1]; ker/=ker.sum()
    lis=lambda m:np.convolve(np.r_[m[0]-(m[1]-m[0])*np.arange(k,0,-1),m,m[-1]+(m[-1]-m[-2])*np.arange(1,k+1)],ker,'same')[k:-k]
    mx,my=lis(mx),lis(my); mxx,myy=np.meshgrid(mx*Z,my*Z); o=cv2.remap(g,mxx.astype(np.float32),myy.astype(np.float32),cv2.INTER_CUBIC,borderMode=cv2.BORDER_REFLECT).clip(0,1)
    # 4. sol : herbe plus profonde et plus calme ; le décor garde ses couleurs
    U,W=np.meshgrid(u,u); dist=np.minimum.reduce([U-C,C+T-U,W-C,C+T-W]); dedans=np.clip((dist+30)/26,0,1)[...,None]
    hsv=cv2.cvtColor(o.astype(np.float32),cv2.COLOR_RGB2HSV); h,s,v=hsv[...,0],hsv[...,1],hsv[...,2]
    herbe=(np.clip((h-52)/14,0,1)*np.clip((170-h)/20,0,1)*np.clip((s-.25)/.2,0,1)); herbe=cv2.GaussianBlur(herbe.astype(np.float32),(0,0),4)
    m=np.maximum(herbe,np.clip((dist-40)/50,0,1)*.0+herbe)[...,None]*dedans
    flou=cv2.GaussianBlur(o,(0,0),px/60); calme=flou+(o-flou)*.55
    lum=calme.mean(2,keepdims=True); t=np.clip((lum-.15)/.5,0,1); sombre,clair=np.array([.10,.27,.16]),np.array([.33,.56,.24]); sol=sombre*(1-t)+clair*t
    o=o*(1-m)+(sol*.72+calme*np.array([.62,.74,.62])*.28)*m
    # la terre : plus sombre, fondue dans l'herbe, pour que l'œil reste sur les billes
    terre=np.clip((h-12)/6,0,1)*np.clip((62-h)/8,0,1)*np.clip((s-.18)/.15,0,1)*np.clip((v-.22)/.1,0,1)*(dist>-6)
    e=max(3,px//130)|1; gros=cv2.morphologyEx(terre.astype(np.float32),cv2.MORPH_OPEN,np.ones((e*2+1,)*2)); terre=cv2.GaussianBlur(cv2.dilate(gros,np.ones((e*2+1,)*2)),(0,0),e)[...,None]*np.clip((dist+4)/14,0,1)[...,None]
    pr=(m[...,0]*(1-np.clip(terre[...,0]*2,0,1))*(dist>8)).astype(np.float32); sg=px/14; base=cv2.GaussianBlur((o*pr[...,None]).astype(np.float32),(0,0),sg)/np.maximum(cv2.GaussianBlur(pr,(0,0),sg),1e-3)[...,None]
    grain=(calme-cv2.GaussianBlur(calme,(0,0),e*3))*.5
    o=o*(1-terre)+(base*.62+np.array([.47,.40,.20])*.38+grain)*terre
    # rochers un peu plus bleutés, comme l'acier du jeu
    gr=np.clip((.24-s)/.12,0,1)[...,None]*np.clip((v-.2)/.2,0,1)[...,None]; o=o*(1-gr)+o*np.array([.90,.98,1.10])*gr
    # 5. lumière en haut à gauche, coins plus sombres, ombre au pied du décor
    b=1.05-.16*np.clip(np.hypot(U-V*.42,W-V*.38)/V,0,1)**1.3; o=o*b[...,None]
    pied=np.exp(-(np.clip(dist-2,0,None)/13)**2)*np.clip((dist+12)/14,0,1); o=o*(1-.24*pied[...,None])
    deh=np.clip(-dist/C,0,1)[...,None]; gris=o.mean(2,keepdims=True); o=o+(o-gris)*.10*deh   # décor un peu plus vif
    return Image.fromarray((o.clip(0,1)*255).astype(np.uint8))
if __name__=="__main__":
    for T in (640,736,832): carte(T,round((T+2*C)*2.67)).save(f"jeux/ball-vs-ball/maps/foret-{T}.webp",quality=88,method=6)
