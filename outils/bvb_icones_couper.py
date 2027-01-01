import sys
from PIL import Image
import numpy as np
from scipy import ndimage as nd
def couper(f,noms,lignes=1):
    a=np.array(Image.open(f).convert("L")).astype(float); m=nd.binary_dilation(a<128,iterations=9); l,k=nd.label(m)
    if lignes>1:   # grille : une icône par case
        H,W=a.shape; C=len(noms)//lignes; S=[np.s_[k//C*H//lignes:(k//C+1)*H//lignes,k%C*W//C:(k%C+1)*W//C] for k in range(len(noms))]
    else:
        S=[s for i,s in enumerate(nd.find_objects(l)) if (l[s]==i+1).sum()>2500]; S.sort(key=lambda s:s[1].start); assert len(S)==len(noms),(len(S),len(noms))
    for s,n in zip(S,noms):
        ys,xs=np.where(a[s]<128); y0,y1,x0,x1=s[0].start+ys.min()-2,s[0].start+ys.max()+3,s[1].start+xs.min()-2,s[1].start+xs.max()+3
        c=255-a[y0:y1,x0:x1]; t=max(c.shape); q=np.zeros((t,t)); oy,ox=(t-c.shape[0])//2,(t-c.shape[1])//2; q[oy:oy+c.shape[0],ox:ox+c.shape[1]]=c
        al=np.array(Image.fromarray(q.clip(0,255).astype("uint8")).resize((384,384),Image.LANCZOS)).astype(float); al=((al-70)*255/115).clip(0,255)
        o=np.zeros((384,384,4),"uint8"); o[...,:3]=255; o[...,3]=al; Image.fromarray(o,"RGBA").save(n+".png")
if __name__=="__main__": couper(sys.argv[1],sys.argv[2].split(","),int(sys.argv[3]) if len(sys.argv)>3 else 1)
