# Découpe les 9 cartes (3 niveaux x 3 rangs) : même cadrage pour tous les niveaux, le niveau 3 dépasse un peu.
from PIL import Image,ImageFilter
import numpy as np
from scipy import ndimage as nd
for n in (1,2,3):
    im=Image.open(f"tech_niv{n}.png").convert("RGB"); A=np.array(im).astype(float)
    l,k=nd.label(nd.binary_fill_holes((255-A.min(2))>45)); bs=[(s[1].start,s[0].start,s[1].stop,s[0].stop) for i,s in enumerate(nd.find_objects(l)) if (l[s]==i+1).sum()>20000]; print(n,bs)
    for r,x in enumerate((105,500,895)):
        box=(x-5,143,x+349,645); a=A[box[1]:box[3],box[0]:box[2]]; pl=nd.binary_fill_holes((255-a.min(2))>45); q,_=nd.label(pl); pl=q==np.argmax(np.bincount(q.ravel())[1:])+1
        ep=2.3   # on enlève le trait foncé du tour
        d=nd.gaussian_filter(nd.distance_transform_edt(np.pad(nd.binary_opening(pl,iterations=3),4)),.8)[4:-4,4:-4]; dedans=d>ep
        ii=nd.distance_transform_edt(~(d>ep+1),return_indices=True)[1]; c=a[ii[0],ii[1]]
        H,W=pl.shape; f=np.array(Image.fromarray((np.clip(d-ep,0,1)*255).astype("uint8")).resize((W*2,H*2),Image.BICUBIC)).astype(float)
        b=Image.fromarray(c.astype("uint8")).resize((W*2,H*2),Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.2,60,2)); b=np.array(b).astype(float)
        y=np.linspace(0,1,H*2)[:,None,None]; b*=1-np.clip((y-.42)/.2,0,1)*[.22,.14,.0][r]
        Image.fromarray(np.dstack([b,f]).clip(0,255).astype("uint8"),"RGBA").save(f"carte_{r}_{n}.png")
print(Image.open("carte_0_1.png").size)
