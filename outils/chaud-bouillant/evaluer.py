import json, numpy as np, sys
M = np.load('M_brut.npy'); mots = json.load(open('mots.json')); idx = {w:i for i,w in enumerate(mots)}
def norm(X): return X / np.linalg.norm(X, axis=1, keepdims=True)
variantes = {'brut': norm(M)}
C = M - M.mean(0); variantes['centre'] = norm(C)
# centrage + retrait des 2 premières composantes principales (« all-but-the-top »)
U, S, Vt = np.linalg.svd(C[:20000] - C[:20000].mean(0), full_matrices=False)
D = C - (C @ Vt[:3].T) @ Vt[:3]; variantes['abtt3'] = norm(D)
for nom, N in variantes.items():
    print('=====', nom)
    for s in ['plage', 'pizza', 'football', 'roi', 'ordinateur', 'manger', 'triste']:
        sims = N @ N[idx[s]]; o = np.argsort(-sims)
        top = [mots[i] for i in o[1:9]]
        r1000 = sims[o[1000]]; r10 = sims[o[10]]
        test = {w: round(float(sims[idx[w]])*100) for w in ['voiture','sable','mer','vacances','chien','maison'] if w in idx}
        print(f"{s}: top={top} | 10e={r10*100:.0f} 1000e={r1000*100:.0f} médiane={np.median(sims)*100:.0f} | {test}")
