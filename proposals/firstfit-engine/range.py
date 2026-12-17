"""A continuous angle range, `firstFit({ from: 0, to: 90 })`: the smallest
angle at which a row's labels pass the check, found by scanning the check
itself in 0.01 degree steps (no formula), next to asin((h + 2) / d).

Usage: python3 range.py data/ff-geo.json > range.json
"""
import json
import math
import sys

from solve import GAP, Story, anchor_point, dim_of, predict, row_of


def smallest_passing(g, r):
    if not predict(g, r, 0)[0]:
        return 0.0
    for k in range(1, 9001):
        a = k / 100
        if not predict(g, r, a)[0]:
            return a
    return None


def main():
    out, seen = [], set()
    for s in json.load(open(sys.argv[1])):
        for rr in s["renders"]:
            st = Story(s["path"], rr)
            if not st.angle_story():
                continue
            g = st.by[tuple([0] * st.k)]["geo"]
            for r in sorted({row_of(l) for l in g}):
                if (s["path"], r) in seen:
                    continue
                seen.add((s["path"], r))
                dim = dim_of(r)
                ls = sorted((anchor_point(dim, v)[dim], v) for l, v in g.items() if row_of(l) == r)
                if len(ls) < 2:
                    continue
                d = min(b[0] - a[0] for a, b in zip(ls, ls[1:]))
                h = max(v[6] - v[4] for _, v in ls)
                found = smallest_passing(g, r)
                formula = math.degrees(math.asin((h + GAP) / d)) if d >= h + GAP else None
                plotly = math.degrees(math.atan(h / d))
                out.append({"story": s["path"], "row": r, "d": round(d, 2), "h": h,
                            "search": found, "asin": None if formula is None else round(formula, 2),
                            "plotly": round(plotly, 2)})
    json.dump(out, sys.stdout, indent=1)


if __name__ == "__main__":
    main()
