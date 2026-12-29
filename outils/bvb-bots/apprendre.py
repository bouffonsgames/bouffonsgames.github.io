# Apprend la valeur des cartes à partir de vrais combats : python3 apprendre.py sortie.json fichiers.jsonl...
import sys,json,re,numpy as np,scipy.sparse as sp
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
out,*fs=sys.argv[1:]; idx={}; R=[];C=[];V=[];Y=[];M=[];n=0
def f(k): return idx.setdefault(k,len(idx))
nm=lambda c:(c[:-1],int(c[-1])); poids=[1,1.35,1.7]
ECH={"b":1.0,"s":.7,"c":.7,"m":.7,"p":.35}
for fn in fs:
    for l in open(fn):
        try:o=json.loads(l)
        except: continue
        if o["g"]<0: continue
        d={}
        for s,(moi,lui) in ((1,(o["c"][0],o["c"][1])),(-1,(o["c"][1],o["c"][0]))):
            p,pl=nm(moi[0]); q,_=nm(lui[0])
            def a(k,v): d[k]=d.get(k,0)+s*v
            a(f"b:{p}",1); 
            if pl>1:a(f"b:{p}+2",1)
            if pl>2:a(f"b:{p}+3",1)
            pas=[nm(c) for c in moi[1:]]
            for x,xl in pas:
                a(f"b:{x}",1); 
                if xl>1:a(f"b:{x}+2",1)
                if xl>2:a(f"b:{x}+3",1)
                a(f"s:{x}|{p}",poids[xl-1]); a(f"c:{x}|{q}",poids[xl-1])
            if p!=q: a(f"m:{p}|{q}",1)
            for i in range(len(pas)):
                for j in range(i): a("p:"+"|".join(sorted((pas[i][0],pas[j][0]))),1)
        for k,v in d.items():
            if v: R.append(n);C.append(f(k));V.append(v*ECH[k[0]])
        Y.append(1 if o["g"]==0 else 0); n+=1
X=sp.csr_matrix((V,(R,C)),(n,len(idx))); Y=np.array(Y); print("combats",n,"variables",len(idx))
tr,te=train_test_split(np.arange(n),test_size=.12,random_state=1)
best=None
for c in (.01,.03,.06,.12):
    m=LogisticRegression(C=c,fit_intercept=False,max_iter=400).fit(X[tr],Y[tr]); p=m.predict_proba(X[te])[:,1]; ll=-np.mean(np.log(np.where(Y[te]==1,p,1-p))); acc=np.mean((p>.5)==Y[te]); print(c,round(ll,4),round(acc,4))
    if best is None or ll<best[0]: best=(ll,c)
m=LogisticRegression(C=best[1],fit_intercept=False,max_iter=600).fit(X,Y); w=m.coef_[0]
json.dump({k:round(float(w[i])*ECH[k[0]],4) for k,i in idx.items()},open(out,"w"))
W=json.load(open(out)); 
for t in "bsc": l=sorted(((v,k) for k,v in W.items() if k[0]==t),reverse=True); print(t,l[:8],l[-6:])
