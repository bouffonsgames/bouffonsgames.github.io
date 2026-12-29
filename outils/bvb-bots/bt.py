import json,sys,numpy as np
from scipy.optimize import minimize
N=[-4,-1.5,-.7,0,.5,1,1.8,3,6,20];P={}
for f in sys.argv[1:]:
    for k,(a,b) in json.load(open(f)).items(): q=P.setdefault(tuple(map(int,k.split(","))),[0,0]);q[0]+=a;q[1]+=b
def L(x):
    s=.0005*np.sum(x**2)
    for (i,j),(a,b) in P.items(): d=x[i]-x[j]; s+=a*np.log1p(np.exp(-d))+b*np.log1p(np.exp(d))
    return s
x=minimize(L,np.zeros(10)).x*400/np.log(10); x-=x[3]; print("parties",sum(a+b for a,b in P.values()))
for s,v in zip(N,x): print(s,round(v))
for (i,j),(a,b) in sorted(P.items()): 
    if a+b>40: print(N[i],"contre",N[j],round(100*a/(a+b)),"prévu",round(100/(1+10**((x[j]-x[i])/400))),a+b)