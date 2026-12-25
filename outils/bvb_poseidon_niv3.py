"""Ball vs Ball : les deux objets de Poséidon niveau 3, l'amphore d'encre et le bouclier-coquillage.

Usage : python3 outils/bvb_poseidon_niv3.py amphore.png pieuvre.png     (dessins sur fond vert ; le coquillage est pris dans le second)
Sortie : jeux/ball-vs-ball/sprites/poseidon/{amphore,coquille}{0..3}.webp (une par couleur de joueur) et vague.webp (l'encre, à part).
Les formes viennent des dessins ; les ombres sont refaites (dégradés doux, une seule lumière en haut à gauche, or de couronne1.png).
"""
import sys, pathlib
if len(sys.argv) != 3: sys.exit(__doc__)
SORTIE = pathlib.Path(__file__).resolve().parent.parent / "jeux" / "ball-vs-ball" / "sprites" / "poseidon"
import numpy as np,cv2
from PIL import Image
C=np.array([[238,38,56],[31,134,242],[20,189,104],[247,174,12]],np.float32)
def lire(f):
    im=np.asarray(Image.open(f).convert("RGB"));a=im.astype(np.float32);v=a[...,1]-np.maximum(a[...,0],a[...,2]);fond=float(np.median(v[:40]));return im,a,np.clip(1-(v-6)/(fond*.86-6),0,1)
def net(im,al,sel):   # couleur des bords prise à l'intérieur, puis lissage
    ded=cv2.erode(((al>.98)&(sel>0)).astype(np.uint8),np.ones((5,5),np.uint8));_,pr=cv2.distanceTransformWithLabels(1-ded,cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL);ys,xs=np.nonzero(ded);t=np.zeros(pr.max()+1,int);t[pr[ys,xs]]=np.arange(len(ys));k=t[pr];p=im[ys[k],xs[k]]
    for _ in range(5):p=cv2.bilateralFilter(p,9,15,6)
    p=p.astype(np.float32);m=p.mean(2,keepdims=True);return np.clip(m+(p-m)*1.08,0,255)
def teinte(p,q,force=1.1,s0=60):
    r,g,b=p[...,0],p[...,1],p[...,2];w=np.minimum(g,b);rouge=np.clip((r-np.maximum(g,b)-s0)/40,0,1)*np.clip((46-(g-b))/22,0,1);f=(r-w)/200*force;c=C[q];mc=c.min();out=(w-8)[...,None]+(mc-38)*np.clip(f,0,1)[...,None]+f[...,None]*(c-mc);return np.clip(p+(out-p)*rouge[...,None],0,255)
    x0,y0,x1,y1=b;i=Image.fromarray(np.dstack([p,al*255]).clip(0,255).astype(np.uint8)[y0:y1,x0:x1],"RGBA").convert("RGBa");i.resize((round(i.width*e),round(i.height*e)),Image.LANCZOS).convert("RGBA").save(f"n2/{n}.png")
yy,xx=np.mgrid[:1024,:1024]
im,a,al=lire(sys.argv[2]);r,g,b=a[...,0],a[...,1],a[...,2]
s=(al>.5)&(xx>722)&(yy>650)&(yy<870);arm=(r-g>85)&(xx<815);rose=(b>105)&(xx<800)&(yy>780)
s=(s&~cv2.dilate((arm|rose).astype(np.uint8),np.ones((3,3),np.uint8)).astype(bool)).astype(np.uint8);s=cv2.morphologyEx(s,cv2.MORPH_OPEN,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(13,13)))
n,l,st,_=cv2.connectedComponentsWithStats(s);k=1+np.argmax(st[1:,4]);s=(l==k).astype(np.uint8);s=cv2.morphologyEx(s,cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(15,15)))
p=net(im,al,s);m=np.clip(cv2.GaussianBlur(cv2.dilate(s,np.ones((3,3),np.uint8)).astype(np.float32),(5,5),0)*1.6-.3,0,1);x,y,w,h=st[k][:4]
p2=cv2.resize(p[y-6:y+h+6,x-6:x+w+6],None,fx=2,fy=2,interpolation=cv2.INTER_CUBIC);m2=cv2.resize((m*al)[y-6:y+h+6,x-6:x+w+6],None,fx=2,fy=2,interpolation=cv2.INTER_CUBIC).clip(0,1);m2=np.clip((m2-.5)*1.7+.5,0,1);pass
COQ=np.dstack([teinte(p2,0,1.1,8),m2*255]).astype(np.float32)
G=lambda a,s:cv2.GaussianBlur(a.astype(np.float32),(0,0),s)
# --- l'or de la DA : la couronne du Roi, rangée du plus sombre au plus clair
_r=np.asarray(Image.open(SORTIE/"couronne1.png").convert("RGBA")).astype(np.float32);ref=_r[_r[...,3]>250][:,:3]
o=ref[(ref[:,0]-ref[:,2]>60)&(ref[:,0]-ref[:,1]>12)&(ref[:,0]-ref[:,1]<95)];lum=o@np.array([.3,.59,.11],np.float32);o=o[np.argsort(lum)];n=len(o)
RAMPE=np.array([o[int(a*n):int(b*n)].mean(0) for a,b in((0,.02),(.03,.09),(.12,.22),(.3,.42),(.5,.62),(.72,.82),(.9,.95),(.985,1))],np.float32);pass
VIO=np.array([[30,12,74],[48,22,112],[70,36,152],[92,54,188],[122,84,218],[176,146,246]],np.float32)
def rampe(t,R):t=np.clip(t,0,1)*(len(R)-1);i=np.minimum(t.astype(int),len(R)-2);f=(t-i)[...,None];return R[i]*(1-f)+R[i+1]*f
Lx,Ly,Lz=np.array([-.5,-.56,.66])/np.linalg.norm([-.5,-.56,.66]);hx,hy,hz=np.array([Lx,Ly,Lz+1])/np.linalg.norm([Lx,Ly,Lz+1])
def eclaire(nx,ny,nz):
    q=np.sqrt(nx*nx+ny*ny+nz*nz)+1e-6;nx,ny,nz=nx/q,ny/q,nz/q;d=nx*Lx+ny*Ly+nz*Lz;s=np.clip(nx*hx+ny*hy+nz*hz,0,1)**26;return .5+.5*d,s
def gonfle(m,R,lisse=2.5):   # volume rond à partir d'une silhouette
    d=cv2.distanceTransform((m>.5).astype(np.uint8),cv2.DIST_L2,5);u=np.clip(d/R,0,1);h=G(np.sqrt(np.clip(1-(1-u)**2,0,1))*R,lisse);gx=cv2.Sobel(h,cv2.CV_32F,1,0,ksize=3)/8;gy=cv2.Sobel(h,cv2.CV_32F,0,1,ksize=3)/8;return eclaire(-gx,-gy,np.ones_like(h)*.62)
def peint(d,s,R,a=.03,b=.9,sp=.5,blanc=(255,246,214)):
    t=a+(b-a)*np.clip((d-.3)/.7,0,1)**1.5;c=rampe(t*.93,R);k=(np.clip(s,0,1)*sp)[...,None];return c*(1-k)+np.array(blanc,np.float32)*k
def sauver(n,rgb,al,b,e):
    x0,y0,x1,y1=b;i=Image.fromarray(np.dstack([rgb,al*255]).clip(0,255).astype(np.uint8)[y0:y1,x0:x1],"RGBA").convert("RGBa");i.resize((round(i.width*e),round(i.height*e)),Image.LANCZOS).convert("RGBA").save(SORTIE/f"{n}.webp",quality=92,method=6)
# ================= amphore : corps tourné, éclairé d'un seul coup
im,a,al=lire(sys.argv[1]);yy,xx=np.mgrid[:1024,:1024].astype(np.float32);AX=529.;m=al>.5
vio=((a[...,2]>a[...,1]+18)&(a[...,2]>a[...,0]-6)&m)
W=np.full(1024,np.nan)
for y in range(384,916):
    r=m[y];x=int(AX);l=x
    while r[l]:l-=1
    k=x
    while r[k]:k+=1
    W[y]=min(AX-l,k-AX) if not(412<y<432 or 432<=y<=462 or 540<y<596) else np.nan
ok=~np.isnan(W);W[ok&(W>150)]=np.nan;ok=~np.isnan(W);W=np.interp(np.arange(1024),np.nonzero(ok)[0],W[ok]);w=cv2.GaussianBlur(W.astype(np.float32)[:,None],(1,0),1.6 if False else 1.8,sigmaY=1.8)[:,0] if False else np.convolve(np.pad(W,6,"edge"),np.exp(-np.arange(-6,7)**2/6.)/np.exp(-np.arange(-6,7)**2/6.).sum(),"valid")
dw=np.gradient(np.convolve(np.pad(w,12,"edge"),np.exp(-np.arange(-12,13)**2/30.)/np.exp(-np.arange(-12,13)**2/30.).sum(),"valid"))
Wm=w[yy.astype(int)];u=(xx-AX)/Wm;corps=(np.abs(u)<1)&(yy>=380)&(yy<916)&m
top=((xx-AX-6)/108)**2+((yy-381)/17)**2<1;corps|=top&m&(yy>362)
u=np.clip(u,-.999,.999);nz=np.sqrt(1-u*u);ye=np.clip(yy-11*nz,380,915);sl=dw[ye.astype(int)];d,s=eclaire(u,-np.clip(sl,-1.6,1.6)*.9,nz);d,s=G(d,1.4),G(s,2)
or_=peint(d,s,RAMPE)
an=np.exp(-((ye-594)/3.2)**2)+np.exp(-((ye-697)/3.2)**2);or_=or_*(1-.0*an[...,None])+np.array([255,232,150],np.float32)*0
cl=np.clip(np.exp(-((ye-591)/3.)**2)+np.exp(-((ye-695)/3.)**2),0,1)*np.clip(.35+.65*nz,0,1);or_+= (np.array([255,236,165],np.float32)-or_)*(cl*.5)[...,None]
band=np.clip((ye-598)/1.6,0,1)*np.clip((688-ye)/1.6,0,1)
def bande(q):
    c=C[q];t=np.clip((d-.18)/.8,0,1)[...,None];sombre=c*np.array([.6,.42,.45]);clair=np.clip(c*1.03+8,0,255);b=sombre+(clair-sombre)*t**.95;k=(s*.34)[...,None];return b*(1-k)+255*k
anse=m&~corps&~vio&(yy>400)&(yy<600);anse=cv2.morphologyEx(anse.astype(np.uint8),cv2.MORPH_OPEN,np.ones((5,5),np.uint8));e2=cv2.dilate(anse,np.ones((9,9),np.uint8))&m;da,sa=gonfle(e2.astype(np.float32),18,2.2);oa=peint(da,sa,RAMPE,sp=.5)
k=G(anse*1.,1.2)[...,None];vase=or_*(1-k)+oa*k
# ombre douce des anses et du col sur la panse
om=G(np.roll(np.roll(anse.astype(np.float32),7,0),6,1),7)*corps*.32;vase*=(1-om*(1-k[...,0]))[...,None]
# encre : la vague et la coulure, volumes ronds, plis fondus
p=net(im,al,al>.5);lv=(p@np.array([.3,.59,.11],np.float32));mv=G(vio*1.,.8);lis=G(lv*vio,4.6)/(G(vio*1.,4.6)+1e-3);lis=(lis-np.percentile(lis[vio],4))/(np.percentile(lis[vio],96)-np.percentile(lis[vio],4))
dv,sv=gonfle(vio*1.,30,4);dv2,sv2=gonfle(vio*1.,17,3);t=.4*np.clip((dv-.22)/.76,0,1)+.6*np.clip(lis,0,1)**1.15;enc=rampe(.02+.86*np.clip(t,0,1),VIO);kk=(np.clip(sv2,0,1)*.42*(.35+.65*np.clip(lis,0,1)))[...,None];enc=enc*(1-kk)+np.array([222,205,255],np.float32)*kk
bord=393;V=G(((vio|(cv2.dilate(vio.astype(np.uint8),np.ones((3,3),np.uint8))>0))&(yy<bord))*1.,.9);co=G((vio&(yy>=378))*1.,.9)
sauver("vague",enc,al*V,(300,110,692,400),.62)
omb=G(np.roll(np.roll(co,5,0),4,1),4)*.4*(1-co)
alv=al*np.clip(1-V*(yy<384),0,1)*(yy>364)*((V<.02)|(yy>384))
for q in range(4):
    v=vase+(bande(q)-vase)*(band*corps)[...,None];v=v*(1-omb[...,None]);v=v+(enc-v)*co[...,None];sauver(f"amphore{q}",v,alv,(340,350,720,925),.62)
# ================= coquillage : mêmes nervures, ombres fondues le long des côtes, or de la couronne
im,a,al=lire(sys.argv[2]);c=COQ;A=c[...,3]/255;H,Wd=A.shape;c=c[...,:3];M_=(A>.5)*1.
Y,X=np.mgrid[:H,:Wd].astype(np.float32);l=c@np.array([.3,.59,.11],np.float32);rub=((X-257)/50)**2+((Y-226)/54)**2<1   # la pierre, refaite à part
f=lambda z,sg,mk:G(z*mk,sg)/(G(mk,sg)+1e-3);mk=M_*(~rub);l0=f(l,5,mk);l=np.where(mk>0,l,l0)
hx0,hy0=262.,395.   # charnière : les côtes en partent
# flou long dans le sens des côtes (tenseur de structure lissé), court en travers
gx=cv2.Sobel(G(l,2.5),cv2.CV_32F,1,0);gy=cv2.Sobel(G(l,2.5),cv2.CV_32F,0,1);mi=cv2.erode(mk.astype(np.uint8),np.ones((9,9),np.uint8)).astype(np.float32);J=[G(z*mi,11) for z in(gx*gx,gx*gy,gy*gy)]
rx,ry=X-hx0,Y-hy0;rn=np.sqrt(rx*rx+ry*ry)+1;tx0,ty0=rx/rn,ry/rn;pd=G(J[0]+J[2],9).mean()*.5;J0,J1,J2=J[0]+pd*ty0*ty0,J[1]-pd*tx0*ty0,J[2]+pd*tx0*tx0
th=.5*np.arctan2(2*J1,J0-J2)+np.pi/2;tx,ty=np.cos(th),np.sin(th);sg=np.sign(tx*tx0+ty*ty0);sg[sg==0]=1;tx,ty=tx*sg,ty*sg
def lic(z,L):
    S=z*mk;P=mk.copy()
    for sn in(1,-1):
        px,py=X.copy(),Y.copy()
        for i in range(1,L):
            vx=cv2.remap(tx.astype(np.float32),px,py,1,borderMode=1);vy=cv2.remap(ty.astype(np.float32),px,py,1,borderMode=1);px=px+sn*vx*1.5;py=py+sn*vy*1.5;w_=np.exp(-(i/L*2)**2);k=cv2.remap(mk,px,py,1,borderValue=0)*w_;S+=cv2.remap(z,px,py,1,borderValue=0)*k;P+=k
    return S/(P+1e-3)
b=lic(l,34);b=f(b,2.6,mk);bas=f(b,26,mk);det=b-bas
rr=np.clip(rn/370,0,1);globe=eclaire((X-Wd*.47)/(Wd*.62),(Y-H*.5)/(H*.6),np.ones_like(X)*.8)[0]
t=.47+1.1*(globe-globe[M_>0].mean())+det/50.;dd,ss=gonfle(M_,20,4);t+=.42*(np.clip(dd,0,1)-dd[(M_>0)&(cv2.distanceTransform(M_.astype(np.uint8),2,5)>24)].mean())
refl=G(np.exp(-(((X-150)*.72+(Y-130)*.69)/46)**2-(((X-150)*-.69+(Y-130)*.72)/120)**2),6);t+=.16*refl+.0
t=np.clip(t,.06,.985);coq=rampe(t,RAMPE)
# pierre : anneau d'or et bille lisse
def disque(cx,cy,r1,r2):return np.sqrt(((X-cx)/r1)**2+((Y-cy)/r2)**2)
cx,cy=257,225;an=disque(cx,cy,47,51);pi=disque(cx,cy,36,40);so=np.clip((1.16-disque(cx+5,cy+7,47,51))/.3,0,1);coq*=(1-.34*G(so*(an>1),4))[...,None]
tor=np.clip((an-.76)/.24,0,1)*2-1;ux,uy=(X-cx)/(an*47+1e-3),(Y-cy)/(an*51+1e-3);dr,sr=eclaire(ux*tor,uy*tor,np.sqrt(np.clip(1-tor*tor,0.02,1)));oan=peint(dr,sr,RAMPE,sp=.45);ka=np.clip((1-an)*47/1.6,0,1)[...,None];coq=coq*(1-ka)+oan*ka
qx,qy=(X-cx)/36,(Y-cy)/40;dp,sp=eclaire(qx,qy,np.sqrt(np.clip(1-qx*qx-qy*qy,.0,1)));sp=np.exp(-(((qx+.34)/.2)**2+((qy+.38)/.17)**2));kp=np.clip((1-pi)*36/1.6,0,1)[...,None]
for q in range(4):
    cc=C[q];tt=np.clip((dp-.1)/.85,0,1)[...,None];pe=cc*np.array([.55,.4,.42])+(np.clip(cc*1.05+6,0,255)-cc*np.array([.55,.4,.42]))*tt;pe=pe*(1-.75*sp[...,None])+255*.75*sp[...,None];z=coq*(1-kp)+pe*kp
    Image.fromarray(np.dstack([z,A*255]).clip(0,255).astype(np.uint8),"RGBA").save(SORTIE/f"coquille{q}.webp",quality=92,method=6)
