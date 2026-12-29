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
C=64
def carte(T,px=2048,seed=4):
    rnd=random.Random(seed); V=T+2*C; q=px/V; e=T/640; u=(np.arange(px)+.5)/q
    mx=np.interp(u,[0,C,C+T,V],[18,110,902,1006])*Z; my=np.interp(u,[0,C,C+T,V],[16,118,911,1010])*Z; gx,gy=np.meshgrid(mx,my)
    o=cv2.remap(N.astype(np.float32),gx.astype(np.float32),gy.astype(np.float32),cv2.INTER_CUBIC,borderMode=cv2.BORDER_REFLECT).clip(0,1)
    Ux,Uy=np.meshgrid(u,u)
    # sous-bois sombre derrière les rochers de droite et la rivière en bas
    fond=np.array([.07,.20,.12])*(1+.25*np.sin(Ux/9)*np.sin(Uy/13))[...,None]; w=np.clip((Ux-(C+T-3))/7,0,1)*np.clip((Uy-58)/10,0,1); o=o*(1-w[...,None])+fond*w[...,None]
    ry=np.interp(u,[C+T+14,V],[958,1022])*Z; rx=np.interp(u,[0,V],[150,1010])*Z; gx,gy=np.meshgrid(rx,ry); eau=cv2.remap(B.astype(np.float32),gx.astype(np.float32),gy.astype(np.float32),cv2.INTER_CUBIC); eau=eau*np.array([.85,1.02,1.08])
    herbe=np.array([.10,.24,.12])*(1+.3*np.sin(Ux/8)*np.sin(Uy/5))[...,None]; w=np.clip((Uy-(C+T-3))/7,0,1)*np.clip((Ux-(150*e))/40,0,1); w2=np.clip((Uy-(C+T+20+3*np.sin(Ux/17)+2*np.sin(Ux/7)))/4,0,1)[...,None]
    o=o*(1-w[...,None])+(herbe*(1-w2)+eau*w2)*w[...,None]
    im=Image.fromarray((o.clip(0,1)*255).astype(np.uint8)).convert('RGBA')
    def pose(s,x,y,ech,ang,miroir=False,omb=(-3,4),fonce=1.):   # x, y : centre, en unités ; ech : unités par pixel de l'image source
        s=s.transpose(Image.FLIP_LEFT_RIGHT) if miroir else s; k=ech*q/Z; s=s.resize((max(1,round(s.width*k)),max(1,round(s.height*k))),Image.LANCZOS).rotate(ang,Image.BICUBIC,expand=True)
        if fonce!=1: r,g,b,a=s.split(); s=Image.merge('RGBA',[c.point(lambda v:int(v*fonce)) for c in (r,g,b)]+[a])
        X,Y=round(x*q-s.width/2),round(y*q-s.height/2); b=int(14*q/2.67); a=Image.new('L',(s.width+4*b,s.height+4*b)); a.paste(s.getchannel('A'),(2*b,2*b)); a=a.filter(ImageFilter.GaussianBlur(b*.5)).point(lambda v:int(v*.55))
        c=Image.new('RGBA',im.size); c.paste(Image.new('RGBA',a.size,(8,22,16,255)),(X-2*b+round(omb[0]*q),Y-2*b+round(omb[1]*q)),a); im.alpha_composite(c); c=Image.new('RGBA',im.size); c.paste(s,(X,Y),s); im.alpha_composite(c)
        return s.width/q,s.height/q
    dim=lambda s,ech:(s.width/Z*ech,s.height/Z*ech)   # largeur (le long du mur), profondeur
    def rangee(ordre,debut,fin,cote):
        ech=[(i,k) for i,k in ordre]; tot=sum(dim(R[i],k)[0] for i,k in ech); f=(fin-debut)/(tot*.93); pos=debut
        for j,(i,k) in enumerate(ech):
            l,p=dim(R[i],k*f); c=pos+l*.93/2; pos+=l*.93; d=p/2-rnd.uniform(0,5)-1; a=rnd.uniform(-5,5)
            if cote=="d": pose(R[i],C+T+d,c,k*f,-90+a,j%2==1,(-4,3))
            if cote=="b": pose(R[i],c,C+T+d,k*f,180+a,j%2==1,(-2,-4))
    # droite : une rangée au fond, puis la rangée du bord, faces tournées vers la gauche
    n=max(6,round(7*e))
    for j in range(n+1): pose(R[[1,5,3,0,8][j%5]],V-8+rnd.uniform(-4,6),50+(V-90)*j/n,.62,-90,j%2==0,fonce=.72)
    suite=[(3,.6),(2,.82),(0,.56),(6,1.0),(5,.6),(4,.86),(8,.74),(7,.76),(2,.8),(3,.55),(4,.8),(0,.55)]; rangee(suite[:round(9*e)],78,C+T-14,"d")
    # bas : pierres basses, faces tournées vers le haut, et deux rondins
    b=[(6,.66),(8,.44),(4,.52),(6,.6),(2,.5),(7,.44),(8,.42),(6,.62),(2,.48),(4,.5),(7,.42),(6,.6),(8,.4)]; rangee(b[:round(10*e)],132,C+T-6,"b")
    pose(RONDINS[0],V*.36,C+T+16,.95,10,omb=(-2,-4)); pose(RONDINS[1],V*.655,C+T+18,.88,-12,omb=(-2,-4))
    for x,k,i in ((.27,.5,6),(.50,.6,2),(.79,.55,6)): pose(R[i],V*x,V-7,k,160,omb=(0,-3))
    pose(R[7],V-30,V-32,.95,-135,omb=(-4,-4)); pose(R[6],V-68,V-20,.8,170,omb=(-2,-4))
    # gauche : quelques pierres et les champignons, tournés vers la droite
    pose(R[2],50,C+T*.155,.55,90,omb=(4,3)); pose(R[4],47,C+T*.80,.6,90,omb=(4,3)); pose(R[6],52,C+T*.88,.7,90,True,omb=(4,3)); pose(R[8],50,C+T*.945,.42,92,omb=(4,3))
    [pose(champ[i],x,C+T*y,k,a,omb=(3,4)) for i,x,y,k,a in ((0,26,.868,1.0,60),(1,34,.915,.95,60),(2,28,.335,.95,60),(3,42,.36,.6,30),(3,28,.205,.95,60),(1,22,.235,.6,40))]
    # coin haut gauche : la souche regarde le centre
    pose(souche,49,47,.72,45,omb=(4,4))
    o=np.asarray(im.convert('RGB')).astype(np.float32)/255; dist=np.minimum.reduce([Ux-C,C+T-Ux,Uy-C,C+T-Uy]); o*=(1.04-.13*np.clip(np.hypot(Ux-V*.42,Uy-V*.38)/V,0,1)**1.3)[...,None]
    return Image.fromarray((o.clip(0,1)*255).astype(np.uint8))
if __name__=="__main__":
    for T in (640,736,832): carte(T,round((T+2*C)*2.67)).save(f"jeux/ball-vs-ball/maps/foret-{T}.webp",quality=88,method=6)
