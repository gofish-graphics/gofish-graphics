"""Simulate "solve, do not search" for label-angle choices on the exhaustive
tables (tests/tmp/ff-geo.json logs each label's pivot, angle and unturned box
for every straightline spec).

Prediction: a row's labels at angle a are placed from a layout L without
laying out the spec. Each label keeps its anchor point A on its tick; the
anchor sits at the text's start, middle or end, by the rule in
`resolveLabelRotation` (x row: 0 middle, 45 and 90 start; y row: 0 and 45
end, 90 middle). The pivot (the text's start) is A minus the turned anchor
offset. The pairs are then checked exactly as `scoreLabels` checks two labels
at one angle: in the frame where they are upright, each box widened by 1 px.

Usage: python3 solve.py ../../tests/tmp/ff-geo.json > solve.json
(a copy is data/ff-geo.json.gz; gunzip it first)
"""

import json
import math
import sys

GAP = 2.0
EPS = 1e-6
ANGLES = {4: [0, 45, 90, "hidden"], 3: [0, 45, 90]}
# Where the anchor sits along the text, as a fraction of its width.
ANCHOR = {0: {0: 0.5, 45: 0.0, 90: 0.0}, 1: {0: 1.0, 45: 1.0, 90: 0.5}}


def turn(p, deg):
    r = math.radians(deg)
    c, s = math.cos(r), math.sin(r)
    return (p[0] * c - p[1] * s, p[0] * s + p[1] * c)


def row_of(key):
    return key.split(":")[0]


def dim_of(row):
    return int(row[4])


def anchor_point(dim, v):
    """The label's anchor on its tick, from its logged pivot."""
    px, py, a, x0, y0, x1, y1 = v
    u = ANCHOR[dim][int(a)] * (x1 - x0)
    dx, dy = turn((u, 0), a)
    return (px + dx, py + dy)


def anchor_frac(dim, a):
    """ANCHOR at any angle in [0, 90]: the nearest end of the text at the
    tick, the middle when the text runs along the axis."""
    if a in ANCHOR[dim]:
        return ANCHOR[dim][a]
    return 0.0 if dim == 0 else 1.0


def place(dim, anchor, rel, a):
    u = anchor_frac(dim, a) * (rel[2] - rel[0])
    dx, dy = turn((u, 0), a)
    return ((anchor[0] - dx, anchor[1] - dy), a, rel)


def pairs_of(labels):
    """Pairs that overlap as the check counts them, and their padded area."""
    out, area = [], 0.0
    for i in range(len(labels)):
        for j in range(i + 1, len(labels)):
            (pa, a, ra), (pb, _, rb) = labels[i], labels[j]
            qa, qb = turn(pa, -a), turn(pb, -a)
            ox = min(qa[0] + ra[2], qb[0] + rb[2]) - max(qa[0] + ra[0], qb[0] + rb[0]) + GAP
            oy = min(qa[1] + ra[3], qb[1] + rb[3]) - max(qa[1] + ra[1], qb[1] + rb[1]) + GAP
            if ox > EPS and oy > EPS:
                out.append((i, j))
                area += ox * oy
    return out, area


def predict(geo, row, a):
    """(pairs, area) of `row` turned to angle `a`, placed from the layout
    `geo`. None when the row has no labels there."""
    ls = [v for l, v in geo.items() if row_of(l) == row]
    if not ls:
        return None
    if a == "hidden":
        return [], 0.0
    dim = dim_of(row)
    return pairs_of([place(dim, anchor_point(dim, v), v[3:7], a) for v in ls])


def actual(t, row):
    return [p for p in t["pairs"] if row_of(p[0]) == row and row_of(p[1]) == row]


class Story:
    def __init__(self, path, r):
        self.path = path
        self.tries = r["tries"]
        self.by = {tuple(t["taken"]): t for t in self.tries}
        self.order = [tuple(t["taken"]) for t in self.tries]
        self.k = len(self.order[0])
        self.counts = self.tries[0]["counts"]
        self.literal = tuple(r["literalTaken"])
        self.literal_tries = r["literalTries"]
        self.passed = r["literalPassed"]

    def angle_story(self):
        return all(len(o) == self.k for o in self.order) and all(c in (3, 4) for c in self.counts)

    def rows_of_choice(self):
        """The label rows each choice turns."""
        rows = {i: set() for i in range(self.k)}
        base = tuple([0] * self.k)
        for i in range(self.k):
            for a in range(1, self.counts[i]):
                alt = base[:i] + (a,) + base[i + 1 :]
                ga, gb = self.by[base]["geo"], self.by[alt]["geo"]
                for l in set(ga) | set(gb):
                    if l not in ga or l not in gb or ga[l][2] != gb[l][2]:
                        rows[i].add(row_of(l))
        return rows

    def angle(self, i, ai):
        return ANGLES[self.counts[i]][ai]


def validate(st, rows):
    """For every spec T and every choice i, predict i's rows at each other
    alternative from T's layout and compare with the spec that takes it."""
    agree = disagree = 0
    misses = []
    for t in st.order:
        for i in range(st.k):
            for ai in range(st.counts[i]):
                if ai == t[i]:
                    continue
                u = t[:i] + (ai,) + t[i + 1 :]
                for r in rows[i]:
                    p = predict(st.by[t]["geo"], r, st.angle(i, ai))
                    if p is None:
                        continue
                    ok_p = not p[0]
                    ok_a = not actual(st.by[u], r)
                    if ok_p == ok_a:
                        agree += 1
                    else:
                        disagree += 1
                        misses.append([list(t), list(u), r, ok_p, ok_a])
    return agree, disagree, misses[:6]


def choose(st, rows, geo_for, i):
    """Plotly's rule for choice i: the first alternative whose rows are
    predicted to clear; if none, the one predicted to overlap least."""
    best = None
    for ai in range(st.counts[i]):
        n, area = 0, 0.0
        for r in rows[i]:
            p = predict(geo_for(r), r, st.angle(i, ai))
            if p is not None:
                n += len(p[0])
                area += p[1]
        if n == 0:
            return ai
        if best is None or (area, n) < best[1]:
            best = (ai, (area, n))
    return best[0]


def fixed_point(st, rows, limit=12):
    """Solve from the first layout, lay out the solved spec, solve again from
    it, until the picks repeat."""
    cur = tuple([0] * st.k)
    laid, seen, shown = [cur], {cur}, {}
    first = None
    for _ in range(limit):
        for r in set().union(*rows.values()):
            if any(row_of(l) == r for l in st.by[cur]["geo"]):
                shown[r] = cur
        nxt = tuple(choose(st, rows, lambda r: st.by[shown.get(r, cur)]["geo"], i) for i in range(st.k))
        if first is None:
            first = nxt
        if nxt == cur:
            return first, cur, len(laid), "settles"
        if nxt in seen:
            laid.append(nxt)
            return first, nxt, len(laid), "cycles"
        seen.add(nxt)
        laid.append(nxt)
        cur = nxt
    return first, cur, len(laid), "limit"


def solve_in_order(st, rows):
    """The literal order with solved skips. Lay out the first spec; if it
    passes, stop. Otherwise, before the alternatives of choice
    i under a prefix, lay out the prefix with i at its first alternative and
    every later choice at its most giving alternative (hidden where allowed;
    a continuous row at each of its angles). An alternative of i whose rows
    are predicted to overlap in all of those layouts is skipped without a
    layout. A prefix row that overlaps in all of them dooms the prefix (the
    relaxed probe). Everything else is laid out in literal order."""
    laid = set()

    def lay(key):
        laid.add(key)
        return st.by[key]

    def relaxed(prefix):
        i = len(prefix)
        keys = [tuple(prefix) + (0,)]
        for j in range(i + 1, st.k):
            alts = [3] if st.counts[j] == 4 else list(range(st.counts[j]))
            keys = [kk + (a,) for kk in keys for a in alts]
        return keys

    def search(prefix):
        i = len(prefix)
        if i == st.k:
            return tuple(prefix) if lay(tuple(prefix))["passes"] else None
        ms = relaxed(prefix)
        for m in ms:
            lay(m)
        mine = set().union(*(rows[j] for j in range(i))) if i else set()
        if i and all(any(row_of(p[0]) in mine and row_of(p[0]) == row_of(p[1]) for p in st.by[m]["pairs"]) for m in ms):
            return None
        for ai in range(st.counts[i]):
            a = st.angle(i, ai)
            if a != "hidden" and all(
                any((predict(st.by[m]["geo"], r, a) or ([], 0))[0] for r in rows[i]) for m in ms
            ):
                continue
            r = search(list(prefix) + [ai])
            if r is not None:
                return r
        return None

    first = tuple([0] * st.k)
    if lay(first)["passes"]:
        ORDERED_LAID[0] = laid
        return first, 1
    found = search([])
    ORDERED_LAID[0] = laid
    return found, len(laid)


def certified(st, rows):
    """Solve, confirm, certify. Solve and confirm as in `fixed_point`. If the
    settled spec P passes, certify that it is the literal pick: for each
    choice i with an earlier alternative, lay out the relaxed probes of P's
    first i picks, and check that every earlier alternative of i is
    predicted to overlap in all of them. If the spec fails or a check fails,
    run `solve_in_order`. Returns (pick, layouts)."""
    first, fp, n, how = fixed_point(st, rows)
    laid = set()
    cur = tuple([0] * st.k)
    seen = [cur]
    # The specs `fixed_point` laid out, replayed.
    shown = {}
    for _ in range(12):
        for r in set().union(*rows.values()):
            if any(row_of(l) == r for l in st.by[cur]["geo"]):
                shown[r] = cur
        nxt = tuple(choose(st, rows, lambda r: st.by[shown.get(r, cur)]["geo"], i) for i in range(st.k))
        if nxt == cur or nxt in seen:
            seen.append(nxt)
            break
        seen.append(nxt)
        cur = nxt
    laid |= set(seen)
    ok = st.by[fp]["passes"]
    if ok:
        for i in range(st.k):
            if fp[i] == 0:
                continue
            ms = [fp[:i] + (0,)]
            for j in range(i + 1, st.k):
                alts = [3] if st.counts[j] == 4 else list(range(st.counts[j]))
                ms = [m + (a,) for m in ms for a in alts]
            laid |= set(ms)
            for ai in range(fp[i]):
                a = st.angle(i, ai)
                if not all(any((predict(st.by[m]["geo"], r, a) or ([], 0))[0] for r in rows[i]) for m in ms):
                    ok = False
    if ok:
        return fp, len(laid)
    sp, _ = solve_in_order(st, rows)
    return sp, len(laid | ORDERED_LAID[0])


ORDERED_LAID = [set()]


def nothing_passes(st, rows):
    """Can one layout say that nothing passes? Lay out the most giving spec
    (every hideable choice hidden, the rest at angle 0). If a row that cannot
    be hidden overlaps there at every angle, no spec passes (room law). The
    least bad is then guessed as: hideable choices hidden, every other choice
    at the angle predicted to overlap least."""
    top = tuple(3 if c == 4 else 0 for c in st.counts)
    geo = st.by[top]["geo"]
    doomed = any(
        st.counts[i] == 3 and all((predict(geo, r, a) or ([], 0))[0] for a in (0, 45, 90))
        for i in range(st.k)
        for r in rows[i]
    )
    guess = tuple(3 if st.counts[i] == 4 else choose(st, rows, lambda r: geo, i) for i in range(st.k))
    return doomed, guess


def thresholds(st, rows):
    """Per row, from the first layout: the tightest tick spacing d (between
    anchors), the label height h, the threshold angle from our check,
    asin((h + 2) / d), and Plotly's, atan(h / d), and the first of 0, 45, 90
    each one names, next to the first the exact check clears."""
    g = st.by[tuple([0] * st.k)]["geo"]
    out = []
    for i in range(st.k):
        for r in sorted(rows[i]):
            dim = dim_of(r)
            ls = sorted((anchor_point(dim, v)[dim], v) for l, v in g.items() if row_of(l) == r)
            if len(ls) < 2:
                continue
            d = min(b[0] - a[0] for a, b in zip(ls, ls[1:]))
            h = max(v[6] - v[4] for _, v in ls)
            ours = math.degrees(math.asin((h + GAP) / d)) if d >= h + GAP else None
            plotly = math.degrees(math.atan(h / d))
            clear = {a: not predict(g, r, a)[0] for a in (0, 45, 90)}
            exact = next((a for a in (0, 45, 90) if clear[a]), "hidden")
            by_ours = 0 if clear[0] else next((a for a in (45, 90) if ours is not None and a >= ours), "hidden")
            by_plotly = 0 if clear[0] else next((a for a in (45, 90) if math.cos(math.radians(a)) < math.cos(math.radians(plotly))), 90)
            out.append({"row": r, "d": round(d, 1), "h": h, "ours": None if ours is None else round(ours, 1),
                        "plotly": round(plotly, 1), "exact": exact, "byOurs": by_ours, "byPlotly": by_plotly})
    return out


def main():
    out = []
    for path in sys.argv[1:]:
        for s in json.load(open(path)):
            for r in s["renders"]:
                st = Story(s["path"], r)
                row = {"story": s["path"], "specs": len(st.order), "literal": st.literal_tries,
                       "pick": list(st.literal), "passed": st.passed}
                if not st.angle_story():
                    out.append(row)
                    continue
                rows = st.rows_of_choice()
                first, fp, fp_n, how = fixed_point(st, rows)
                sp, sp_n = solve_in_order(st, rows)
                ag, dis, misses = validate(st, rows)
                doomed, guess = nothing_passes(st, rows)
                cp, cn = certified(st, rows)
                row["solve"] = {
                    "rows": {str(i): sorted(v) for i, v in rows.items()},
                    "first": list(first), "firstSame": first == st.literal,
                    "fixed": list(fp), "fixedLayouts": fp_n, "fixedHow": how,
                    "fixedSame": fp == st.literal, "fixedPasses": st.by[fp]["passes"],
                    "ordered": list(sp) if sp else None, "orderedLayouts": sp_n,
                    "orderedSame": (sp == st.literal) if sp else not st.passed,
                    "predict": {"agree": ag, "disagree": dis, "misses": misses},
                    "certified": list(cp) if cp else None, "certifiedLayouts": cn,
                    "certifiedSame": (cp == st.literal) if cp else not st.passed,
                    "thresholds": thresholds(st, rows),
                    "doomed": doomed, "leastGuess": list(guess),
                }
                out.append(row)
    json.dump(out, sys.stdout, indent=1)


if __name__ == "__main__":
    main()
