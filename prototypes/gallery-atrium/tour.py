"""Short paths through the 9-component PCA space, so works side by side on a
wall or in the index are alike. Used by tags.py (the index order) and plan.py
(the hanging order).

path(ids, Z, start=None, end=None, head=())
    An open path through every id. `start` and `end` are optional anchor
    points (9-vectors): the path's first work is pulled toward `start` and its
    last toward `end`. `head` is a list of ids that stay first, in order.
    Nearest neighbor from the start, then 2-opt until nothing improves.

neighbor_distance(seqs, Z)
    Mean distance between consecutive works over a list of sequences.

random_distance(seqs, Z, n=200)
    The same, averaged over random orders of each sequence.
"""

import math
import random

import numpy as np


def _d(a, b):
    if a is None or b is None:
        return 0.0
    return float(np.linalg.norm(np.asarray(a) - np.asarray(b)))


def path(ids, Z, start=None, end=None, head=()):
    ids = list(ids)
    if len(ids) <= 1:
        return ids
    P = {i: np.asarray(Z[i], float) for i in ids}
    head = [h for h in head if h in P]
    rest = [i for i in ids if i not in head]
    if head:
        out = list(head)
        cur = P[head[-1]]
    elif start is not None:
        out = []
        cur = np.asarray(start, float)
    else:
        # no anchor: begin at the work farthest from the middle, so the path
        # drifts one way across the space instead of starting in its center
        c = np.mean([P[i] for i in ids], axis=0)
        first = max(rest, key=lambda i: float(np.linalg.norm(P[i] - c)))
        out = [first]
        rest.remove(first)
        cur = P[first]
    while rest:
        nxt = min(rest, key=lambda i: float(np.linalg.norm(P[i] - cur)))
        out.append(nxt)
        rest.remove(nxt)
        cur = P[nxt]

    # 2-opt over the free part, with the anchors as fixed ends
    k0 = len(head)
    pt = lambda k: P[out[k]] if 0 <= k < len(out) else None
    before = lambda k: pt(k - 1) if k - 1 >= 0 else (None if k0 else start)
    after = lambda k: pt(k + 1) if k + 1 < len(out) else end
    improved = True
    while improved:
        improved = False
        for i in range(k0, len(out) - 1):
            for j in range(i + 1, len(out)):
                a, b, c, e = before(i), pt(i), pt(j), after(j)
                if i == k0 and k0 == 0 and start is None:
                    a = None
                old = _d(a, b) + _d(c, e)
                new = _d(a, c) + _d(b, e)
                if new < old - 1e-9:
                    out[i : j + 1] = out[i : j + 1][::-1]
                    improved = True
    return out


def neighbor_distance(seqs, Z):
    ds = [math.dist(Z[s[k]], Z[s[k + 1]]) for s in seqs for k in range(len(s) - 1)]
    return sum(ds) / len(ds) if ds else 0.0


def random_distance(seqs, Z, n=200, seed=1):
    rnd = random.Random(seed)
    tot = 0.0
    for _ in range(n):
        shuffled = []
        for s in seqs:
            s = list(s)
            rnd.shuffle(s)
            shuffled.append(s)
        tot += neighbor_distance(shuffled, Z)
    return tot / n
