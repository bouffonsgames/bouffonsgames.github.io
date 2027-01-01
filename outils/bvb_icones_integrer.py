# Icônes de /home/claude/travail/icones -> jeux/ball-vs-ball/sprites/icones (blanc + transparence, 192 px, petite marge)
import sys,os,numpy as np
from PIL import Image
from scipy import ndimage as nd
S="/home/claude/bouffonsgames.github.io/jeux/ball-vs-ball/sprites/icones/"; os.makedirs(S,exist_ok=True)
for n in sys.argv[1].split(","):
    a=np.array(Image.open(n+".png"))[...,3]; l,k=nd.label(a>100); t=nd.sum(a>100,l,range(1,k+1)) if k else []; ok=np.isin(l,[i+1 for i in range(k) if t[i]>90]); a=np.where(nd.binary_dilation(ok,iterations=2),a,0)
    ys,xs=np.where(a>60); a=a[ys.min():ys.max()+1,xs.min():xs.max()+1]; h,w=a.shape; e=184/max(h,w); im=Image.fromarray(a.astype("uint8")).resize((max(1,round(w*e)),max(1,round(h*e))),Image.LANCZOS)
    o=Image.new("L",(192,192)); o.paste(im,((192-im.width)//2,(192-im.height)//2)); z=Image.new("RGBA",(192,192),(255,255,255,0)); z.putalpha(o); z.save(S+n+".webp",lossless=True,method=6)
print(len(os.listdir(S)),sum(os.path.getsize(S+f) for f in os.listdir(S))//1024,"Ko")
