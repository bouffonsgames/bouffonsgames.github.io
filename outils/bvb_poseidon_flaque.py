"""Ball vs Ball, Poséidon niveau 3. Usage : python3 outils/bvb_poseidon_flaque.py → sprites/poseidon/{flaque,goutte}{0..3}.webp
Flaque de poison : liquide épais, peinte à partir d'un relief (ménisque + ondulations), une seule lumière en haut à gauche."""
import numpy as np,cv2
from PIL import Image
S=1440   # taille de travail ; R = rayon de la masse principale en pixels
G=lambda a,s:cv2.GaussianBlur(a.astype(np.float32),(0,0),s)
RIM=[("#97151A","#DF2B2F","#F56A66"),("#0C4A94","#1F86F2","#74BBFF"),("#0B6B3C","#14BD68","#6EE8A6"),("#A8660A","#F2A60F","#FFD770")]
hx=lambda h:np.array([int(h[i:i+2],16) for i in(1,3,5)],np.float32)
def rampe(t,L):
    L=np.array([hx(c) for c in L]);t=np.clip(t,0,1)*(len(L)-1);i=np.minimum(t.astype(int),len(L)-2);f=(t-i)[...,None];f=f*f*(3-2*f)*.5+f*.5;return L[i]*(1-f)+L[i+1]*f
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def smin(a,b,k):h=np.clip(.5+.5*(b-a)/k,0,1);return b*(1-h)+a*h-k*h*(1-h)
def champ(cercles,k,X,Y):
    d=None
    for x,y,r,*e in cercles:
        kx=e[0] if e else 1.;q=np.sqrt(((X-x)/kx)**2+(Y-y)**2)-r;d=q if d is None else smin(d,q,k)
    return d
# formes : [x, y, rayon, étirement] en unités (la flaque fait environ 100 de rayon)
FORMES={
 "flaque":dict(masse=[(-8,0,58,1.18),(-60,-20,33),(-30,-50,34,1.15),(26,-44,36),(62,-26,27),(72,14,30),(44,46,36,1.1),(-14,56,29,1.2),(-66,30,25)],k=26,
   doigts=[[(80,-46,17),(91,-57,12)],[(-76,52,14),(-86,61,9.5)]],perles=[(98,50,8.5)]),
}
def relief(d,w,flou):h=np.sqrt(np.clip(1-(1-np.clip(-d/w,0,1))**2,0,1))*w;return G(h,flou)
def peindre(nom,joueur,ondes=True):
    F=FORMES[nom];u=S/250;Y,X=np.mgrid[:S,:S].astype(np.float32);X=(X-S/2)/u;Y=(Y-S/2)/u
    d=champ(F["masse"],F["k"],X,Y)
    for c in F.get("doigts",[]):d=smin(d,champ(c,9,X,Y),15)
    dp=None
    for x,y,r in F.get("perles",[]):q=np.sqrt((X-x)**2+(Y-y)**2)-r;dp=q if dp is None else np.minimum(dp,q)
    a=np.clip(.5-d*u*.5,0,1);v=-G(cv2.distanceTransform((d<0).astype(np.uint8),cv2.DIST_L2,5)/u,u*2.2);k=sm(2,9,-v);d=np.where(d<0,d*(1-k)+v*k,d);d=np.where(d<0,-np.minimum(-d,60),d);h=relief(d,23,u*1.8)
    if ondes:   # surface vivante : quelques renflements très larges, aucun rond visible
        rnd=np.random.RandomState(4);b=np.zeros_like(h)
        for x,y,sx,sy,an_,v in[(-20,-14,60,26,-.45,5.5),(30,26,50,20,-.3,3.6)]:
            ca,sa=np.cos(an_),np.sin(an_);p=(X-x)*ca+(Y-y)*sa;q=-(X-x)*sa+(Y-y)*ca+.004*((X-x)*ca)**2;b+=v*np.exp(-(p/sx)**2-(q/sy)**2)
        h+=G(b,u*3)*sm(4,30,-d)
    prof=G(sm(0,40,-d),u*4);cen=np.exp(-((X+10)/74)**2-((Y+4)/58)**2);prof=prof*(.45+.55*cen)
    if dp is not None:
        ap=np.clip(.5-dp*u*.5,0,1);hp=relief(dp,9.5,u*.7);ip=ap>a;h=np.where(ip,hp,h);prof=np.where(ip,.42*sm(0,9,-dp),prof);d2=np.where(ip,dp*2.1,d);a=np.maximum(a,ap)
    else:d2=d
    gx=cv2.Sobel(h.astype(np.float32),cv2.CV_32F,1,0)/8*u;gy=cv2.Sobel(h.astype(np.float32),cv2.CV_32F,0,1)/8*u
    n=np.sqrt(gx*gx+gy*gy+1);nx,ny,nz=-gx/n,-gy/n,1/n;L=np.array([-.52,-.6,.61]);dif=nx*L[0]+ny*L[1]+nz*L[2]
    lum=G(.5+.5*dif,u*.8)
    # violet : profond au bord, plus saturé au centre, modelé par la lumière
    t=.08+.63*prof+.85*(lum-.80);c=rampe(t,["#1E0A4A","#33138A","#4C22B4","#6433D2","#7C48E6","#9A6BF4"])
    # teinte du joueur : fondue dans l'épaisseur du bord
    s=np.clip(-d2,0,99);w=np.exp(-(s/5.6)**1.3)*.97;fr,mo,cl=RIM[joueur];bord=rampe(.5+1.25*(lum-.66),[fr,mo,cl]);c=c*(1-w[...,None])+bord*w[...,None]
    halo=np.exp(-((s-9)/8)**2)*.20;c=c*(1-halo[...,None])+hx(mo)*halo[...,None]
    # rebond en bas à droite
    cote=np.clip(nx*.62+ny*.7,0,1);rb=G(sm(.12,.62,cote)*np.exp(-((s-10.5)/6)**2),u*1.8)*.46;c=c*(1-rb[...,None])+(hx("#B07CFF")*.6+hx(cl)*.4)*rb[...,None]
    # un seul reflet, flou, en haut à gauche : il suit l'arrondi du bord
    H=np.array([-.36,-.42,.83]);sp=np.clip(nx*H[0]+ny*H[1]+nz*H[2],0,1)**34;an=np.arctan2(Y+4,X+4);ou=np.exp(-((((an+2.36+np.pi)%(2*np.pi)-np.pi))/.36)**2);re=G(sp*ou*np.exp(-((s-15)/7)**2),u*1.5);re=re/re.max();c=c*(1-.86*re[...,None])+hx("#F1E6FF")*.86*re[...,None]
    if dp is not None:
        for x,y,r in F["perles"]:g_=np.exp(-(((X-x+r*.34)/(r*.3))**2+((Y-y+r*.4)/(r*.22))**2))*.7;c=c*(1-g_[...,None])+hx("#F1E6FF")*g_[...,None]
    for doigt in F.get("doigts",[]):
        x,y,r=doigt[-1];g_=np.exp(-(((X-x+r*.32)/(r*.3))**2+((Y-y+r*.4)/(r*.2))**2))*.5;c=c*(1-g_[...,None])+hx("#F1E6FF")*g_[...,None]
    im=Image.fromarray(np.dstack([c,a*255]).clip(0,255).astype(np.uint8),"RGBA");return im.convert("RGBa").resize((S//2,S//2),Image.LANCZOS).convert("RGBA")
def goutte(joueur,S=320):   # une goutte seule, même matière
    u=S/250;Y,X=np.mgrid[:S,:S].astype(np.float32);X=(X-S/2)/u;Y=(Y-S/2)/u;r=np.sqrt(X*X+Y*Y)/96;a=np.clip((1-r)*96*u*.5+.5,0,1);q=np.clip(r,0,.999);nz=np.sqrt(1-q*q);dif=X/96*-.52+Y/96*-.6+nz*.61;lum=.5+.5*dif
    c=rampe(.02+.95*(lum-.3),["#1E0A4A","#33138A","#4C22B4","#6433D2","#7C48E6","#9A6BF4"]);w=np.exp(-((1-q)/.10)**1.2)*.75;f,m,cl=RIM[joueur];c=c*(1-w[...,None])+rampe(.5+1.25*(lum-.6),[f,m,cl])*w[...,None]
    rb=np.clip((X*.62+Y*.7)/96,0,1)*np.exp(-((1-q-.2)/.13)**2)*.45;c=c*(1-rb[...,None])+hx("#B07CFF")*rb[...,None];g=np.exp(-(((X+34)*.8-(Y+44)*.6)/30)**2-(((X+34)*.6+(Y+44)*.8)/14)**2)*.85;c=c*(1-g[...,None])+hx("#F1E6FF")*g[...,None]
    return Image.fromarray(np.dstack([c,a*255]).clip(0,255).astype(np.uint8),"RGBA").convert("RGBa").resize((S//2,S//2),Image.LANCZOS).convert("RGBA")
if __name__=="__main__":
    import pathlib
    D=pathlib.Path(__file__).resolve().parent.parent/"jeux"/"ball-vs-ball"/"sprites"/"poseidon"
    for q in range(4):
        for n,i,z in(("flaque",peindre("flaque",q),600),("goutte",goutte(q),120)):i.convert("RGBa").resize((z,z),Image.LANCZOS).convert("RGBA").save(D/f"{n}{q}.webp",quality=90,method=6)
