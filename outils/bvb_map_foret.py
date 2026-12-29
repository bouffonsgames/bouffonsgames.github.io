# Map Forêt de Ball vs Ball, à partir de trois images de Gemini (outils/map-foret).
# Vue du dessus, caméra au centre : chaque objet montre sa face intérieure, tournée vers le milieu (demandé). On découpe donc rochers, souche
# et champignons, et on les tourne selon leur côté. Usage : python3 outils/bvb_map_foret.py -> jeux/ball-vs-ball/maps/foret-{640,736,832}.webp
import cv2,numpy as np,random
from PIL import Image,ImageDraw,ImageFilter
def kuwahara(im,r,q=8,n=8):   # Kuwahara généralisé : grandes touches lisses, bords nets
    lum=im.mean(2,keepdims=True); h,w=im.shape[:2]; k=2*r+1; yy,xx=np.mgrid[-r:r+1,-r:r+1]; ang=np.arctan2(yy,xx); d=np.hypot(xx,yy)/r
    num=np.zeros_like(im);den=np.zeros((h,w,1),np.float32)
    for i in range(n):
        a=(ang-i*2*np.pi/n+np.pi)%(2*np.pi)-np.pi; m=np.exp(-(a/(np.pi/n*1.1))**2)*np.exp(-2*d*d)*(d<=1); m=(m/m.sum()).astype(np.float32)
        mu=cv2.filter2D(im,-1,m); v=cv2.filter2D(im*im,-1,m)-mu*mu; s=np.sqrt(np.clip(v.sum(2,keepdims=True),0,None)); p=1/(1+(s*30)**q)
        num+=mu*p; den+=p
    return num/np.maximum(den,1e-12)
U='outils/map-foret/'; lire=lambda f:np.asarray(Image.open(U+f).convert('RGB')).astype(np.float32)/255
Aa,Bb,Nn=lire('essai-1.webp'),lire('essai-2.webp'),lire('essai-3.webp'); Z=3
def lisse(a,r1,r2,traits=True):
    g=cv2.resize(a,None,fx=Z,fy=Z,interpolation=cv2.INTER_CUBIC).clip(0,1)
    if traits:
        f=cv2.GaussianBlur(cv2.morphologyEx(g,cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(15,15))),(0,0),1.5); t=np.clip((f.mean(2,keepdims=True)-g.mean(2,keepdims=True)-.05)/.1,0,1)*.85; g=g*(1-t)+f*t
    g=kuwahara(g,r1); return kuwahara(g,r2) if r2 else g
A,B,N=lisse(Aa,11,7),lisse(Bb,11,7),lisse(Nn,6,0,False)
def morceau(im,poly,ero=2.5,pierre=False):
    P=np.array(poly,np.float32); x0,y0=np.floor(P.min(0)).astype(int)-2; x1,y1=np.ceil(P.max(0)).astype(int)+3; x0,y0=max(0,x0),max(0,y0)
    c=im[y0*Z:y1*Z,x0*Z:x1*Z].copy(); m=Image.new('L',(c.shape[1],c.shape[0])); ImageDraw.Draw(m).polygon([((x-x0)*Z,(y-y0)*Z) for x,y in poly],fill=255)
    m=np.asarray(m).astype(np.float32)/255; m=cv2.GaussianBlur(m,(0,0),7); m=(m>.5).astype(np.uint8)   # arrondit le contour
    e=int(ero*Z)*2+1; m=cv2.erode(m,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(e,e))).astype(np.float32); m=cv2.GaussianBlur(m,(0,0),1.2)
    if pierre:
        h=cv2.cvtColor(c,cv2.COLOR_RGB2HSV); mousse=np.clip((h[...,1]-.34)/.14,0,1)[...,None]; l=c.mean(2,keepdims=True)
        roche=np.clip((l-.12)*1.38+.08,0,1)*np.array([1.0,1.0,.98])*.78+c*.28; vert=np.array([.50,.66,.17])*(l*2.0+.05); c=(roche*(1-mousse)+vert*mousse).clip(0,1).astype(np.float32)
    return Image.fromarray((np.dstack([c,m])*255).astype(np.uint8),'RGBA')
ROCHES=[
 [(788,150),(797,120),(815,110),(835,95),(858,90),(890,91),(914,99),(920,120),(930,140),(938,157),(920,172),(898,180),(885,200),(870,218),(850,208),(838,205),(830,198),(805,195),(795,170)],
 [(865,240),(872,218),(895,183),(920,172),(945,155),(965,150),(1000,151),(1020,158),(1022,236),(985,255),(982,285),(960,305),(930,318),(905,312),(893,300),(890,275)],
 [(839,365),(848,342),(870,324),(885,320),(908,324),(925,342),(931,360),(932,382),(915,385),(900,398),(880,396),(862,388),(848,375)],
 [(856,470),(862,440),(875,420),(895,400),(910,387),(955,385),(985,395),(1005,420),(1011,440),(1013,462),(985,470),(968,490),(940,505),(915,520),(885,505),(870,488),(858,480)],
 [(841,645),(846,615),(865,598),(880,586),(914,586),(922,600),(928,615),(910,625),(900,645),(895,665),(880,672),(862,662),(850,655)],
 [(893,680),(900,650),(905,630),(930,610),(960,595),(985,586),(1005,585),(1022,588),(1022,650),(995,680),(975,690),(970,715),(945,725),(925,715),(905,708),(895,695)],
 [(903,750),(912,738),(930,725),(943,724),(962,738),(965,755),(950,768),(930,770),(912,762)],
 [(836,830),(845,808),(865,790),(885,781),(910,783),(925,795),(938,820),(940,840),(915,850),(900,866),(880,872),(865,865),(860,850),(845,843)],
 [(753,870),(760,855),(785,840),(803,832),(835,838),(858,850),(867,870),(868,890),(845,900),(820,910),(795,898),(765,890)]]
R=[morceau(A,p,2.5,True) for p in ROCHES]
RONDINS=[morceau(B,p,1.2) for p in ([(307,846),(314,838),(330,840),(452,870),(455,884),(446,897),(430,892),(310,862)],[(545,888),(552,877),(680,836),(700,834),(713,846),(710,862),(580,908),(560,914),(548,904)])]
SOUCHE=[(0,145),(20,140),(33,125),(37,100),(38,75),(45,62),(60,65),(78,60),(80,52),(90,52),(97,65),(108,72),(116,85),(116,100),(122,125),(140,137),(165,145),(180,158),(191,169),(180,171),(160,162),(140,160),(118,152),(110,165),(125,190),(129,210),(124,215),(108,198),(92,185),(82,165),(60,170),(50,185),(38,200),(26,216),(23,208),(30,190),(40,175),(46,160),(40,155),(20,160),(0,172)]
souche=morceau(N,SOUCHE,.4)
CHAMP=[[(29,840),(38,824),(50,822),(63,836),(65,848),(56,857),(56,880),(46,883),(45,858),(32,855)],[(59,862),(66,850),(76,851),(80,864),(76,874),(70,886),(65,884),(65,874)],[(47,388),(56,375),(66,374),(75,385),(74,398),(65,402),(64,422),(57,425),(56,401),(48,398)],[(59,192),(66,182),(76,184),(80,194),(75,203),(74,214),(68,214),(68,203),(61,201)]]
CHAPEAU=[CHAMP[0][:6]+CHAMP[0][8:],CHAMP[1][:5]+CHAMP[1][7:],CHAMP[2][:6]+CHAMP[2][8:],CHAMP[3][:6]+CHAMP[3][7:]]
champ=[morceau(N,p,.3) for p in CHAPEAU]
# efface ce qui sera tourné
trou=np.zeros(N.shape[:2],np.uint8)
for p in CHAMP+[SOUCHE]: cv2.fillPoly(trou,[(np.array(p)*Z).astype(np.int32)],255)
trou=cv2.dilate(trou,np.ones((13,13))); n8=(N*255).astype(np.uint8); pet=cv2.inpaint(cv2.resize(n8,None,fx=1/3,fy=1/3,interpolation=cv2.INTER_AREA),cv2.resize(trou,None,fx=1/3,fy=1/3),6,cv2.INPAINT_TELEA)
N=np.where(cv2.GaussianBlur(trou,(0,0),3)[...,None]>90,cv2.resize(pet,(N.shape[1],N.shape[0]),interpolation=cv2.INTER_CUBIC).astype(np.float32)/255,N)
TRONC=[(196,4),(212,0),(300,0),(330,20),(440,38),(575,42),(640,2),(670,6),(650,34),(700,55),(768,58),(757,76),(752,122),(700,122),(612,110),(650,142),(664,152),(650,163),(612,144),(604,172),(590,140),(562,110),(470,112),(352,106),(262,102),(248,128),(238,132),(232,112),(204,130),(214,104),(190,80),(224,62),(188,50),(224,34)]
tronc=morceau(N,TRONC,.5)
# ---------------------------------------------------------------- MODÈLE COMMUN À TOUTES LES MAPS (demandé le 29 décembre)
# bord de 32 sur les 4 côtés, la même pièce aux 4 coins, un ornement au milieu de chaque côté, un motif rond au centre du sol.
C=32; COIN=50; MILIEU=112; ROND=118
def carte(T,px=None,seed=4):
    rnd=random.Random(seed); V=T+2*C; px=px or round(V*2.909); q=px/V; e=T/640; u=(np.arange(px)+.5)/q; Ux,Uy=np.meshgrid(u,u)
    tri=lambda v,a,b:a+np.abs((v-a)%(2*(b-a))-(b-a))   # aller-retour dans une bande de l'image, pour ne rien étirer
    lit=lambda im,x,y:cv2.remap(im.astype(np.float32),np.broadcast_to(x,Ux.shape).astype(np.float32)*Z,np.broadcast_to(y,Ux.shape).astype(np.float32)*Z,cv2.INTER_CUBIC,borderMode=cv2.BORDER_REFLECT).clip(0,1)
    # sol : l'herbe de l'image, sans les objets des bords
    o=lit(N,np.interp(Ux,[C-8,C+T+8],[132,893]),np.interp(Uy,[C-8,C+T+8],[186,905]))
    # dessous des murs : feuillage à gauche, terre et mousse sombres ailleurs, eau au ras du bord en bas
    sombre=np.array([.07,.19,.11])*(1+.25*np.sin(Ux/6)*np.sin(Uy/8))[...,None]
    def bande(c,w): 
        nonlocal o; o=o*(1-w[...,None])+c*w[...,None]
    bande(sombre,np.clip((C+2-Uy)/3,0,1)); bande(sombre,np.clip((Ux-C-T+2)/3,0,1)); bande(sombre,np.clip((Uy-C-T+2)/3,0,1))
    bande(lit(N,np.interp(Ux,[0,C],[26,104]),tri(Uy*2.5+210,215,905)),np.clip((C-1-Ux)/3,0,1))
    eau=lit(B,tri(Ux*2.2,330,900),np.interp(Uy,[C+T+12,V],[962,1012]))*np.array([.85,1.02,1.08]); bande(eau,np.clip((Uy-(C+T+15+2*np.sin(Ux/15)+1.5*np.sin(Ux/6)))/3,0,1)*(Ux>C+4))
    # motif rond du sol, comme la cible d'Ardoise et le lotus du Temple : terre battue claire, puis cercles de pierres plates
    r=np.hypot(Ux-V/2,Uy-V/2)+1.6*np.sin(np.arctan2(Uy-V/2,Ux-V/2)*9)+1.2*np.sin(np.arctan2(Uy-V/2,Ux-V/2)*17+1); terre=o.mean(2,keepdims=True)*np.array([1.22,1.12,.55])
    bande(terre,.42*np.clip((ROND+7-r)/5,0,1)*np.clip((r-ROND+9)/5,0,1)); bande(o*1.13,np.clip((ROND-10-r)/6,0,1)*.8); bande(terre,.42*np.clip((46-r)/4,0,1))
    im=Image.fromarray((o.clip(0,1)*255).astype(np.uint8)).convert('RGBA')
    def pose(s,x,y,ech,ang,miroir=False,omb=(-2,3),fonce=1.,force=.6,op=1.):
        s=s.transpose(Image.FLIP_LEFT_RIGHT) if miroir else s; k=ech*q/Z; s=s.resize((max(1,round(s.width*k)),max(1,round(s.height*k))),Image.LANCZOS).rotate(ang,Image.BICUBIC,expand=True)
        r_,g,b_,a=s.split(); s=Image.merge('RGBA',[c.point(lambda v:int(v*fonce)) for c in (r_,g,b_)]+[a.point(lambda v:int(v*op))])
        X,Y=round(x*q-s.width/2),round(y*q-s.height/2); b=int(4.5*q); a=Image.new('L',(s.width+4*b,s.height+4*b)); a.paste(s.getchannel('A'),(2*b,2*b)); a=a.filter(ImageFilter.GaussianBlur(b*.5)).point(lambda v:int(v*force))
        c=Image.new('RGBA',im.size); c.paste(Image.new('RGBA',a.size,(8,22,16,255)),(X-2*b+round(omb[0]*q),Y-2*b+round(omb[1]*q)),a); im.alpha_composite(c); c=Image.new('RGBA',im.size); c.paste(s,(X,Y),s); im.alpha_composite(c)
    H=lambda s:s.height/Z; L=lambda s:s.width/Z
    # pierres plates des deux cercles : petites et peu contrastées, on doit voir les billes avant
    for ray,n,t in ((ROND,26,15),(46,11,12)):
        for j in range(n): an=2*np.pi*j/n+rnd.uniform(-.04,.04); s=R[(j*5)%9]; pose(s,V/2+ray*np.cos(an),V/2+ray*np.sin(an),rnd.uniform(.85,1.12)*t/max(H(s),L(s)),rnd.uniform(0,360),fonce=.92,force=.35,op=.8,omb=(1,1))
    # une rangée de pierres de profondeur d, le long d'un côté, entre deux points
    def rangee(debut,fin,d,cote,k0=0):
        l=[];tot=0;j=k0
        while tot<fin-debut-12: i=(0,2,4,3,7,6,8,5,2,1)[j%10]; k=d*rnd.uniform(.9,1.1)/H(R[i]); l.append((i,k)); tot+=L(R[i])*k*.9; j+=1
        f=(fin-debut)/tot; pos=debut
        for j,(i,k) in enumerate(l):
            c=pos+L(R[i])*k*.9*f/2; pos+=L(R[i])*k*.9*f; p=d/2+rnd.uniform(-1.5,1.5); a=rnd.uniform(-6,6)
            if cote=="d": pose(R[i],C+T+p-1,c,k*min(f,1.12),-90+a,j%2==1,(-3,2))
            if cote=="b": pose(R[i],c,C+T+p-1,k*min(f,1.12),180+a,j%2==1,(-1,-3))
    A0,A1,M0,M1=COIN-4,V-COIN+4,V/2-MILIEU/2+6,V/2+MILIEU/2-6
    # haut : deux troncs couchés, de part et d'autre du milieu
    lt=(M0-A0+34)/L(tronc)
    for x,m in (((A0+M0)/2,False),((M1+A1)/2,True)):
        s=tronc.resize((tronc.width,round(tronc.height*min(1.5,.50/lt)))) ; pose(s,x,C-29+H(s)*lt/2*.36,lt,0,m,(2,4))
    # droite : rochers ; bas : pierres et rondins au bord de l'eau ; gauche : haie, rondins et pierres
    rangee(A0,M0,33,"d"); rangee(M1,A1,33,"d",4)
    rangee(A0,M0,20,"b",2); rangee(M1,A1,20,"b",6)
    for x,i,a in (((A0+M0)/2,0,11),((M1+A1)/2,1,-13)): pose(RONDINS[i],x,C+T+8.5,.52,a,omb=(-1,-3))
    for y,i,m in ((.17,2,False),(.36,7,True),(.66,4,False),(.86,2,True)): pose(R[i],C-11,C+T*y,24/H(R[i]),90,m,(3,2))
    # milieu de chaque côté : le même ornement (souche plate moussue entre deux pierres, et ses champignons rouges)
    def ornement(x,y,ang):
        w=lambda a,b:(x+a*np.cos(np.radians(ang))+b*np.sin(np.radians(ang)),y-a*np.sin(np.radians(ang))+b*np.cos(np.radians(ang)))   # a : le long du mur, b : vers le centre
        om=(2*np.sin(np.radians(ang)),2.5*np.cos(np.radians(ang))+.5)
        for a,i,t in ((-42,7,32),(42,7,32),(-22,2,28),(22,2,28)): pose(R[i],*w(a,1),t/H(R[i]),ang,a>0,om)
        pose(R[3],*w(0,0),37/H(R[3]),ang,False,om)
        for a,b,c,t in ((0,-3,0,23),(-17,3,0,17),(17,3,0,17),(-31,-3,1,11),(31,-3,1,11)): pose(champ[c],*w(a,b),t/L(champ[c]),ang+rnd.uniform(-15,15),a>0,om)
    m=C/2; ornement(V/2,m,0); ornement(V-m,V/2,-90); ornement(V/2,V-m,180); ornement(m,V/2,90)
    # coins : la même souche, tournée vers le centre
    for x,y,a in ((0,0,45),(1,0,-45),(1,1,-135),(0,1,135)): pose(souche,x*V+(1-2*x)*27,y*V+(1-2*y)*27,.40,a,x!=y,(2-4*x,2-4*y))
    # ombre au pied des murs, lumière en haut à gauche
    o=np.asarray(im.convert('RGB')).astype(np.float32)/255; dist=np.minimum.reduce([Ux-C,C+T-Ux,Uy-C,C+T-Uy])
    pied=np.exp(-(np.clip(dist-1,0,None)/9)**2)*np.clip((dist+7)/3,0,1); o*=1-.24*pied[...,None]
    o*=(1.03-.12*np.clip(np.hypot(Ux-V*.42,Uy-V*.38)/V,0,1)**1.3)[...,None]
    return Image.fromarray((o.clip(0,1)*255).astype(np.uint8))
if __name__=="__main__":
    for T in (640,736,832): carte(T).save(f"jeux/ball-vs-ball/maps/foret-{T}.webp",quality=88,method=6)
