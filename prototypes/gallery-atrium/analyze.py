"""Projection and clusters for the gallery atrium prototype.

Reads features.json (from features.mts), weights it with TF-IDF, runs PCA,
clusters the works in the PCA space, compares the clusters with the curated
halls, and writes analysis.json for plan.py and the review page.

Run with a Python that has numpy, scipy and scikit-learn (umap-learn optional):
    python prototypes/gallery-atrium/analyze.py [--explore]
"""

import json
import math
import sys
from collections import Counter
from pathlib import Path

import numpy as np
from sklearn.cluster import AgglomerativeClustering, KMeans
from sklearn.metrics import adjusted_rand_score, silhouette_score

HERE = Path(__file__).parent
ROOT = HERE.parent.parent
EXPLORE = "--explore" in sys.argv

# Weight of each block of features, applied after each block is normalized
# on its own, so the text channel and option keys cannot swamp constructs.
BLOCKS = {"c": 1.0, "ns": 1.0, "m": 0.55, "o": 0.45, "v": 0.45, "w": 0.3}
BLOCK_OF = {"c": "c", "ns": "c", "m": "m", "o": "o", "v": "o", "w": "w"}
BLOCK_W = {"c": 1.0, "m": 0.55, "o": 0.55, "w": 0.3}
N_COMP = 9  # PCA components used for clustering
SEED = 7

data = json.loads((HERE / "features.json").read_text())
pieces = data["pieces"]
halls = json.loads((ROOT / "prototypes/gallery-halls/halls.json").read_text())
hall_names = {h["id"]: h["name"] for h in halls["halls"]}
N = len(pieces)


def keep(name, df):
    if df < 2 or df > N - 2:
        return False
    pre, rest = name.split(":", 1)
    # option keys from palette and legend records are data, not design
    if pre == "o" and (rest[:1].isupper() or " " in rest):
        return False
    return True


feats = [f["name"] for f in data["features"] if keep(f["name"], f["df"])]
col = {f: j for j, f in enumerate(feats)}
counts = np.zeros((N, len(feats)))
for i, p in enumerate(pieces):
    for k, v in p["counts"].items():
        if k in col:
            counts[i, col[k]] = v
df = (counts > 0).sum(0)
idf = np.log(N / df)
X = np.log1p(counts) * idf
block = np.array([BLOCK_OF[f.split(":", 1)[0]] for f in feats])
for b, w in BLOCK_W.items():
    m = block == b
    norms = np.linalg.norm(X[:, m], axis=1, keepdims=True)
    X[:, m] = np.where(norms > 0, X[:, m] / np.maximum(norms, 1e-12), 0) * w
X /= np.maximum(np.linalg.norm(X, axis=1, keepdims=True), 1e-12)

# PCA by SVD of the centered matrix
Xc = X - X.mean(0)
U, S, Vt = np.linalg.svd(Xc, full_matrices=False)
var = S**2 / (S**2).sum()
Z = U * S  # scores
Zk = Z[:, :N_COMP]


def label(f):
    pre, rest = f.split(":", 1)
    return {
        "c": rest,
        "ns": rest,
        "m": "." + rest + "()",
        "o": rest + ":",
        "v": rest.replace("=", ' = "') + '"',
        "w": "word " + rest,
    }[pre]


def loadings(k, n=10):
    v = Vt[k]
    order = np.argsort(v)
    neg = [(label(feats[j]), round(float(v[j]), 3)) for j in order[:n]]
    pos = [(label(feats[j]), round(float(v[j]), 3)) for j in order[::-1][:n]]
    return neg, pos


def distinctive(members, n=8, words=False):
    """Features most over-represented in the cluster (presence rate lift)."""
    pres = counts > 0
    inr = pres[members].mean(0)
    outr = pres[~np.isin(np.arange(N), members)].mean(0)
    score = (inr - outr) * np.sqrt(inr)
    # leave out what most works use anyway (chart, .mark(), x:), it names no room
    common = pres.mean(0) > 0.6
    ok = np.array([f.startswith("w:") == words for f in feats]) & ~common
    score = np.where(ok, score, -9)
    order = np.argsort(-score)[:n]
    return [(label(feats[j]), round(float(inr[j]), 2)) for j in order if score[j] > 0]


hall_ids = [p["hall"] for p in pieces]

if EXPLORE:
    print("features kept", len(feats))
    print("variance", [round(float(v), 3) for v in var[:12]], "cum9", round(float(var[:9].sum()), 3))
    for k in range(3):
        neg, pos = loadings(k)
        print(f"PC{k+1} -", neg)
        print(f"PC{k+1} +", pos)
    for d in (6, 8, 10, 12):
        for method in ("kmeans", "ward"):
            row = []
            for k in range(7, 15):
                if method == "kmeans":
                    lab = KMeans(k, n_init=50, random_state=SEED).fit_predict(Z[:, :d])
                else:
                    lab = AgglomerativeClustering(k, linkage="ward").fit_predict(Z[:, :d])
                s = silhouette_score(Z[:, :d], lab)
                sizes = sorted(Counter(lab).values())
                row.append(f"k{k} s{s:.3f} ari{adjusted_rand_score(hall_ids, lab):.2f} [{sizes[0]}-{sizes[-1]}]")
            print(d, method, " | ".join(row))
    sys.exit()

# ---- chosen clustering ---------------------------------------------------
METHOD = sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith("-") else "ward"
K = int(sys.argv[2]) if len(sys.argv) > 2 else 11
if METHOD == "kmeans":
    lab = KMeans(K, n_init=100, random_state=SEED).fit_predict(Zk)
else:
    lab = AgglomerativeClustering(K, linkage="ward").fit_predict(Zk)
sil = float(silhouette_score(Zk, lab))
ari = float(adjusted_rand_score(hall_ids, lab))

clusters = []
for c in range(K):
    mem = np.where(lab == c)[0]
    hc = Counter(hall_ids[i] for i in mem)
    clusters.append(
        {
            "cluster": c,
            "size": len(mem),
            "members": [pieces[i]["id"] for i in mem],
            "centroid": [float(x) for x in Z[mem, :2].mean(0)],
            "centroid9": [float(x) for x in Zk[mem].mean(0)],
            "distinctive": distinctive(mem),
            "words": distinctive(mem, 6, True),
            "halls": hc.most_common(),
        }
    )

for c in clusters:
    print(f"\n== cluster {c['cluster']} ({c['size']}) halls {c['halls']}")
    print("   ", c["distinctive"])
    print("   ", c["words"])
    print("   ", ", ".join(c["members"]))
print(f"\n{METHOD} k={K} silhouette {sil:.3f} ARI {ari:.3f}")

# comparison picture: UMAP of the same TF-IDF rows, if installed
try:
    import umap

    U2 = umap.UMAP(n_neighbors=12, min_dist=0.3, metric="cosine", random_state=SEED).fit_transform(X)
except Exception:  # pragma: no cover
    U2 = None

out = {
    "method": METHOD,
    "k": K,
    "n_components": N_COMP,
    "silhouette": sil,
    "ari": ari,
    "variance": [float(v) for v in var[:12]],
    "loadings": {f"pc{k+1}": dict(zip(("neg", "pos"), loadings(k, 12))) for k in range(3)},
    "n_features": len(feats),
    "pieces": [
        {
            "id": p["id"],
            "title": p["title"],
            "description": p["description"],
            "hall": p["hall"],
            "file": p["file"],
            "pc": [round(float(x), 4) for x in Z[i, :N_COMP]],
            "umap": [round(float(x), 4) for x in U2[i]] if U2 is not None else None,
            "cluster": int(lab[i]),
            "top": [label(feats[j]) for j in np.argsort(-X[i])[:6] if X[i, j] > 0 and not feats[j].startswith("w:")],
        }
        for i, p in enumerate(pieces)
    ],
    "clusters": clusters,
    "hall_names": hall_names,
}
(HERE / "analysis.json").write_text(json.dumps(out, indent=1))
