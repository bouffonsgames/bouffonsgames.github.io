import json, re, numpy as np
from spacy.vocab import Vocab
v = Vocab().from_disk('m/fr_core_news_lg/fr_core_news_lg-3.8.0/vocab')
vec = v.vectors
valides = set(w.lower() for w in json.load(open('/tmp/node_modules/an-array-of-french-words/index.json')))
valides |= {w.replace('oe', 'œ') for w in valides if 'oe' in w}   # cœur, sœur, œuf…
lignes = {}
for cle, rang in vec.key2row.items():
    try: w = v.strings[cle]
    except KeyError: continue
    if not re.fullmatch(r"[a-zàâäçéèêëîïôöùûüÿœæ]+(-[a-zàâäçéèêëîïôöùûüÿœæ]+)*", w): continue
    if len(w) < 2 and w not in ('a', 'y', 'à'): continue
    if w in valides: ok = rang < 200000
    else: ok = rang < 40000          # mots courants hors dictionnaire : burger, sushi, wifi, youtube…
    if ok: lignes[w] = rang
mots = sorted(lignes, key=lignes.get)
print('vocab', len(mots))
M = np.stack([vec[v.strings[w]] for w in mots]).astype(np.float32)
np.save('M_brut.npy', M); json.dump(mots, open('mots.json', 'w'), ensure_ascii=False)
