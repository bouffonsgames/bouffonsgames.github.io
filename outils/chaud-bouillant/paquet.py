import json, numpy as np, unicodedata
M = np.load('M_brut.npy'); mots = json.load(open('mots.json'))
C = M - M.mean(0)
U, S, Vt = np.linalg.svd(C[:20000] - C[:20000].mean(0), full_matrices=False)
D = C - (C @ Vt[:3].T) @ Vt[:3]
N = (D / np.linalg.norm(D, axis=1, keepdims=True)).astype(np.float32)
# Quantification int8 (une échelle par mot)
ech = np.abs(N).max(1) / 127.0
Q = np.round(N / ech[:, None]).astype(np.int8)
R = Q.astype(np.float32) * ech[:, None]; R /= np.linalg.norm(R, axis=1, keepdims=True)
idx = {w: i for i, w in enumerate(mots)}
for s in ['plage', 'roi', 'triste']:
    a = N @ N[idx[s]]; b = R @ R[idx[s]]
    print(s, 'écart max', float(np.abs(a - b).max() * 100), '°C')
def cle(w): return ''.join(c for c in unicodedata.normalize('NFD', w) if unicodedata.category(c) != 'Mn').replace('œ', 'oe').replace('æ', 'ae')
open('semantique.bin', 'wb').write(Q.tobytes())
json.dump({'dim': 300, 'mots': mots, 'echelles': [round(float(x), 7) for x in ech]}, open('semantique.json', 'w'), ensure_ascii=False, separators=(',', ':'))
np.save('N.npy', N)
import os; print({f: os.path.getsize(f) for f in ['semantique.bin', 'semantique.json']})
cles = {}
for w in mots: cles.setdefault(cle(w), []).append(w)
print('clés partagées', sum(1 for v in cles.values() if len(v) > 1), [v for v in cles.values() if len(v) > 1][:8])
