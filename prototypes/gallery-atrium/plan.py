"""Floor plan for the gallery atrium prototype.

Reads analysis.json (from analyze.py) and turns the clusters into a building:
a large rectangular atrium wrapped in one ring of rooms of equal depth, on a
1 m grid, entered through a hall on one side whose stairs lead down into the
atrium. The rooms go around the ring in the order of the shortest closed tour
through their PC1/PC2 centroids, each taking a length of ring proportional to
its floor area (a room that turns a corner is L-shaped). The start of the
tour, its direction and the side of the entrance are chosen so each room
sits as close as possible to the direction its centroid has in the PCA plane.
Doors go on shared walls between rooms that are neighbors in the PCA plane
(Gabriel graph of the centroids), between the atrium and every room that
touches it, and wherever else a room needs one to be reachable. Writes
plan.json.

    python prototypes/gallery-atrium/plan.py
"""

import json
import math
from collections import defaultdict, deque
from pathlib import Path

import numpy as np
from scipy.spatial import Delaunay
from scipy.stats import spearmanr

HERE = Path(__file__).parent
A = json.loads((HERE / "analysis.json").read_text())
clusters = A["clusters"]
pieces = {p["id"]: p for p in A["pieces"]}
K = len(clusters)

# Room names, anchored on one member each so they survive cluster renumbering.
NAMES = {
    "seattle-rain-by-month": ("Calendars and Months", "Dates cut into months, weeks and years."),
    "scatter-plot": ("Points", "Circles scattered on two measures, swarms, strips and slopes."),
    "gotree-treemap": ("GoTree", "Trees drawn with the GoTree grammar of parent and sibling rules."),
    "streamgraph": ("Areas over Time", "Lines, areas and streams over a time axis, labeled at their ends."),
    "waffle-chart": ("Color, Pattern and Units", "Palettes, hatching and one-mark-per-person unit grids."),
    "python-tutor-memory-diagram": ("Diagrams", "Named shapes related, aligned and arrowed to each other."),
    "pie-chart": ("Polar", "Stacks bent into pies, donuts and roses."),
    "histogram": ("Bins", "Histograms, hexbins, croissants and other counts in bins."),
    "treemap": ("Nesting", "Shapes nested in shapes: treemaps, icicles, planets and set outlines."),
    "gapminder-animated": ("Motion", "Animated trails, races and hover on a timer."),
    "mosaic-chart": ("Stacks", "Stacks in two directions: mosaics, ribbons, violins and ridgelines."),
    "bar-chart": ("Bars", "Plain bars spread side by side."),
}
for c in clusters:
    hits = [NAMES[m] for m in c["members"] if m in NAMES]
    assert len(hits) == 1, (c["cluster"], hits)
    c["name"], c["blurb"] = hits[0]

# ---- room sizes -----------------------------------------------------------
M2_PER_WORK = 14.0  # floor area per work
MIN_AREA = 90
WORK_PITCH = 2.6  # wall length one work takes, frame plus gap
DOOR_W = 2.4
for c in clusters:
    c["target"] = max(MIN_AREA, round(M2_PER_WORK * c["size"]))

# ---- PCA-plane positions and adjacency ------------------------------------
P = np.array([c["centroid"] for c in clusters])
sizes = np.array([c["size"] for c in clusters], float)
center = (P * sizes[:, None]).sum(0) / sizes.sum()
Pn = (P - center) / P.std(0)  # each axis to unit spread, so PC2 is not squashed


def gabriel(points):
    tri = Delaunay(points)
    edges = set()
    for s in tri.simplices:
        for a in range(3):
            i, j = sorted((int(s[a]), int(s[(a + 1) % 3])))
            edges.add((i, j))
    keep = []
    for i, j in sorted(edges):
        m = (points[i] + points[j]) / 2
        r = np.linalg.norm(points[i] - points[j]) / 2
        if all(np.linalg.norm(points[k] - m) >= r - 1e-9 for k in range(len(points)) if k not in (i, j)):
            keep.append((i, j))
    return sorted(edges), keep


delaunay_edges, pca_edges = gabriel(Pn)

# ---- ring order: the shortest closed tour through the room centroids ----------
def shortest_tour(points):
    """Exact traveling-salesman tour (Held-Karp); fine for a dozen rooms."""
    n = len(points)
    D = np.linalg.norm(points[:, None] - points[None], axis=2)
    best = {(1, 0): (0.0, None)}
    for mask in range(1, 1 << n):
        if not mask & 1:
            continue
        for j in range(n):
            if not (mask >> j) & 1 or (mask, j) not in best:
                continue
            cost = best[(mask, j)][0]
            for k in range(n):
                if (mask >> k) & 1:
                    continue
                m2 = mask | (1 << k)
                c2 = cost + D[j, k]
                if (m2, k) not in best or c2 < best[(m2, k)][0]:
                    best[(m2, k)] = (c2, j)
    full = (1 << n) - 1
    end = min(range(1, n), key=lambda j: best[(full, j)][0] + D[j, 0])
    path, mask, j = [], full, end
    while j is not None:
        path.append(j)
        prev = best[(mask, j)][1]
        mask ^= 1 << j
        j = prev
    return path[::-1]


cycle = shortest_tour(Pn)

# ---- grid and ring ---------------------------------------------------------------
# The building is a rectangular atrium wrapped in one ring of rooms of equal
# depth. Walking the ring from the entrance, each room takes a run of 1 m
# slices proportional to its floor area, so a room that turns a corner is
# L-shaped. The entrance hall cuts through the ring on the south side and
# holds the stairs down into the atrium.
ATRIUM_W, ATRIUM_H = 34, 26
ENTRY_W = 10
T = sum(c["target"] for c in clusters)
# ring area 4D^2 + 2(W+H)D, minus the entrance cut E*D, equals the room area T
a_, b_ = 4, 2 * (ATRIUM_W + ATRIUM_H) - ENTRY_W
DEPTH = int(round((-b_ + math.sqrt(b_ * b_ + 16 * T)) / 8))
G = ATRIUM_W + 2 * DEPTH + 8
GH = ATRIUM_H + 2 * DEPTH + 8
G = max(G, GH)
OFF = G // 2


def build(order):
    grid = np.full((G, G), -1, int)  # -1 outside, -2 atrium, -3 entrance, else room
    ax0, ay0 = OFF - ATRIUM_W // 2, OFF - ATRIUM_H // 2
    ax1, ay1 = ax0 + ATRIUM_W, ay0 + ATRIUM_H
    grid[ay0:ay1, ax0:ax1] = -2
    ex0 = OFF - ENTRY_W // 2
    ex1 = ex0 + ENTRY_W
    grid[ay1 : ay1 + DEPTH, ex0:ex1] = -3
    Dp = DEPTH
    # slices: each is a list of cells across the ring's depth, in walking order
    slices, corners = [], []
    for x in range(ex0 - 1, ax0 - Dp - 1, -1):  # bottom strip, west of the entrance
        slices.append([(y, x) for y in range(ay1, ay1 + Dp)])
    corners.append(len(slices))
    for y in range(ay1 - 1, ay0 - 1, -1):  # west strip, going north
        slices.append([(y, x) for x in range(ax0 - Dp, ax0)])
    corners.append(len(slices))
    for x in range(ax0 - Dp, ax1 + Dp):  # north strip, going east
        slices.append([(y, x) for y in range(ay0 - Dp, ay0)])
    corners.append(len(slices))
    for y in range(ay0, ay1):  # east strip, going south
        slices.append([(y, x) for x in range(ax1, ax1 + Dp)])
    corners.append(len(slices))
    for x in range(ax1 + Dp - 1, ex1 - 1, -1):  # bottom strip, east of the entrance
        slices.append([(y, x) for y in range(ay1, ay1 + Dp)])
    L = len(slices)
    # Corner blocks: the D slices at the ends of the north and south strips.
    tot = sum(clusters[i]["target"] for i in order)
    cuts, acc = [0], 0.0
    for i in order:
        acc += clusters[i]["target"]
        cuts.append(int(round(acc / tot * L)))
    # snap cuts that fall just short of or past a strip turn onto the turn
    # when both rooms on either side of the cut stay within 15% of their area
    slice_area = tot / L
    for k in range(1, len(cuts) - 1):
        for t in corners:
            if abs(cuts[k] - t) <= 3 and cuts[k - 1] < t < cuts[k + 1]:
                a = (t - cuts[k - 1]) * slice_area / clusters[order[k - 1]]["target"]
                b = (cuts[k + 1] - t) * slice_area / clusters[order[k]]["target"]
                if 0.85 <= a <= 1.15 and 0.85 <= b <= 1.15:
                    cuts[k] = t
    for k, i in enumerate(order):
        for s in slices[cuts[k] : cuts[k + 1]]:
            for y, x in s:
                grid[y, x] = i
    stairs = {"x": ex0, "y": ay1 + 2, "w": ENTRY_W, "h": DEPTH - 2, "down": "N"}
    return grid, stairs


def plan_angles(grid, rot):
    out = []
    for i in range(K):
        ys, xs = np.where(grid == i)
        x, y = xs.mean() + 0.5 - OFF, ys.mean() + 0.5 - OFF
        for _ in range(rot):  # rot90 turns the picture counterclockwise
            x, y = y, -x
        out.append(math.atan2(-y, x))
    return np.array(out)


angles = np.arctan2(-Pn[:, 1], Pn[:, 0])  # screen y down, so PC2 points up
best = None
for direction in (cycle, cycle[::-1]):
    for s in range(K):
        order = direction[s:] + direction[:s]
        g, st = build(order)
        for rot in range(4):
            pa = plan_angles(g, rot)
            d = (pa - angles + math.pi) % (2 * math.pi) - math.pi
            cost = float((sizes * d * d).sum())
            if best is None or cost < best[0]:
                best = (cost, order, rot)
_, ring_order, ROT = best
grid, stairs = build(ring_order)
side = "SENW"[ROT]
if ROT:
    # rotate the grid and the stairs rectangle with it
    grid = np.rot90(grid, ROT).copy()
    for _ in range(ROT):
        x, y, w, h = stairs["x"], stairs["y"], stairs["w"], stairs["h"]
        stairs = {"x": y, "y": G - x - w, "w": h, "h": w}
    stairs["down"] = {"S": "N", "E": "W", "N": "S", "W": "E"}[side]
NB = [(1, 0), (-1, 0), (0, 1), (0, -1)]


def area(i):
    return int((grid == i).sum())


# ---- geometry helpers --------------------------------------------------------


def outline(mask):
    """Boundary of a set of cells as closed rectilinear polygons (outer first)."""
    edges = {}
    ys, xs = np.where(mask)
    S = set(zip(ys.tolist(), xs.tolist()))
    for y, x in S:
        if (y - 1, x) not in S:
            edges[(x, y)] = (x + 1, y)
        if (y, x + 1) not in S:
            edges[(x + 1, y)] = (x + 1, y + 1)
        if (y + 1, x) not in S:
            edges[(x + 1, y + 1)] = (x, y + 1)
        if (y, x - 1) not in S:
            edges[(x, y + 1)] = (x, y)
    # a vertex can start two edges where two cells touch at a corner; this
    # simple walk handles plans without such pinches, which we check for
    loops = []
    while edges:
        start = next(iter(edges))
        loop, p = [start], edges.pop(start)
        while p != start:
            loop.append(p)
            p = edges.pop(p)
        # drop collinear points
        simp = []
        n = len(loop)
        for k in range(n):
            a, b, c = loop[k - 1], loop[k], loop[(k + 1) % n]
            if (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) != 0:
                simp.append(b)
        loops.append(simp)
    loops.sort(key=lambda l: -abs(poly_area(l)))
    return loops


def poly_area(l):
    return 0.5 * sum(l[k - 1][0] * l[k][1] - l[k][0] * l[k - 1][1] for k in range(len(l)))


def shared_walls(a, b):
    """Unit wall segments between space a and space b, merged into straight runs."""
    segs = []
    ys, xs = np.where(grid == a)
    for y, x in zip(ys, xs):
        if x + 1 < G and grid[y, x + 1] == b:
            segs.append(("v", x + 1, y))  # vertical wall at x+1 from y to y+1
        if x - 1 >= 0 and grid[y, x - 1] == b:
            segs.append(("v", x, y))
        if y + 1 < G and grid[y + 1, x] == b:
            segs.append(("h", y + 1, x))
        if y - 1 >= 0 and grid[y - 1, x] == b:
            segs.append(("h", y, x))
    runs = []
    by = defaultdict(list)
    for o, line, t in segs:
        by[(o, line)].append(t)
    for (o, line), ts in by.items():
        ts.sort()
        s = p = ts[0]
        for t in ts[1:] + [None]:
            if t is not None and t == p + 1:
                p = t
                continue
            runs.append((o, line, s, p + 1))
            if t is not None:
                s = p = t
    runs.sort(key=lambda r: -(r[3] - r[2]))
    return runs


def door_on(a, b):
    runs = [r for r in shared_walls(a, b) if r[3] - r[2] >= DOOR_W + 1]
    if not runs:
        return None
    o, line, s, e = runs[0]
    mid = (s + e) / 2
    if o == "v":
        return {"x": line - OFF, "y": mid - OFF, "orient": "v", "wall": [line - OFF, s - OFF, line - OFF, e - OFF]}
    return {"x": mid - OFF, "y": line - OFF, "orient": "h", "wall": [s - OFF, line - OFF, e - OFF, line - OFF]}


# ---- doors ---------------------------------------------------------------------
space_name = lambda v: "atrium" if v == -2 else ("entrance" if v == -3 else f"room-{v}")
doors = []
touch = defaultdict(int)
for i in range(K):
    for j in list(range(K)) + [-2]:
        if j != i:
            n = len(shared_walls(i, j)) and sum(r[3] - r[2] for r in shared_walls(i, j))
            if n:
                touch[(min(i, j), max(i, j)) if j >= 0 else (i, j)] = n
for i in range(K):
    d = door_on(i, -2)
    if d:
        doors.append({"a": "atrium", "b": f"room-{i}", "kind": "atrium", **d})
pca_set = set(pca_edges)
for i, j in pca_edges:
    d = door_on(i, j)
    if d:
        doors.append({"a": f"room-{i}", "b": f"room-{j}", "kind": "neighbors", **d})

# every room reachable from the atrium
def reachable():
    adj = defaultdict(set)
    for d in doors:
        adj[d["a"]].add(d["b"])
        adj[d["b"]].add(d["a"])
    seen, q = {"atrium"}, deque(["atrium"])
    while q:
        u = q.popleft()
        for v in adj[u] - seen:
            seen.add(v)
            q.append(v)
    return seen


D9 = np.array([c["centroid9"] for c in clusters])
for _ in range(K):
    seen = reachable()
    lost = [i for i in range(K) if f"room-{i}" not in seen]
    if not lost:
        break
    opts = []
    for i in lost:
        for j in range(K):
            if f"room-{j}" in seen and door_on(i, j):
                opts.append((np.linalg.norm(D9[i] - D9[j]), i, j))
    if not opts:
        break
    _, i, j = min(opts)
    doors.append({"a": f"room-{j}", "b": f"room-{i}", "kind": "access", **door_on(i, j)})
unreached = [i for i in range(K) if f"room-{i}" not in reachable()]

# ---- hanging order: along each room's own dominant PCA direction -------------
for c in clusters:
    Zm = np.array([pieces[m]["pc"] for m in c["members"]])
    if len(Zm) > 2:
        _, _, vt = np.linalg.svd(Zm - Zm.mean(0), full_matrices=False)
        t = (Zm - Zm.mean(0)) @ vt[0]
        c["hang"] = [c["members"][k] for k in np.argsort(t)]
    else:
        c["hang"] = list(c["members"])

def largest_rect(mask):
    """Largest axis-aligned rectangle of cells inside a mask (histogram method)."""
    h = np.zeros(mask.shape[1], int)
    best = (0, 0, 0, 0, 0)
    for y in range(mask.shape[0]):
        h = np.where(mask[y], h + 1, 0)
        stack = []
        for x in range(len(h) + 1):
            cur = h[x] if x < len(h) else 0
            start = x
            while stack and stack[-1][1] >= cur:
                sx, sh = stack.pop()
                a = sh * (x - sx)
                if a > best[0]:
                    best = (a, sx, y - sh + 1, x - sx, sh)
                start = sx
            stack.append((start, cur))
    _, x, y, w, hh = best
    return [x - OFF, y - OFF, int(w), int(hh)]


# ---- room polygons and stats ---------------------------------------------------
out_rooms = []
plan_xy = []
for i, c in enumerate(clusters):
    loops = outline(grid == i)
    poly = [[x - OFF, y - OFF] for x, y in loops[0]]
    ys, xs = np.where(grid == i)
    cxy = [float(xs.mean() + 0.5 - OFF), float(ys.mean() + 0.5 - OFF)]
    plan_xy.append(cxy)
    perim = sum(abs(poly[k][0] - poly[k - 1][0]) + abs(poly[k][1] - poly[k - 1][1]) for k in range(len(poly)))
    ndoors = sum(1 for d in doors if f"room-{i}" in (d["a"], d["b"]))
    capacity = int((perim - ndoors * (DOOR_W + 1)) // WORK_PITCH)
    out_rooms.append(
        {
            "id": f"room-{i}",
            "cluster": i,
            "name": c["name"],
            "blurb": c["blurb"],
            "polygon": poly,
            "holes": len(loops) - 1,
            "area": area(i),
            "target": c["target"],
            "perimeter": perim,
            "wall_capacity": capacity,
            "centroid": cxy,
            "label_box": largest_rect(grid == i),
            "pca_centroid": c["centroid"],
            "members": c["hang"],
            "distinctive": [d[0] for d in c["distinctive"]],
            "halls": c["halls"],
        }
    )
atrium_loops = outline(grid == -2)
entrance_loops = outline(grid == -3)

# ---- distortion ------------------------------------------------------------------
plan_xy = np.array(plan_xy)
iu = np.triu_indices(K, 1)
dpl = np.linalg.norm(plan_xy[:, None] - plan_xy[None], axis=2)[iu]
d2 = np.linalg.norm(Pn[:, None] - Pn[None], axis=2)[iu]
d2raw = np.linalg.norm(P[:, None] - P[None], axis=2)[iu]
d9 = np.linalg.norm(D9[:, None] - D9[None], axis=2)[iu]
wall_pairs = {k for k in touch if k[1] >= 0}
door_pairs = {tuple(sorted((int(d["a"][5:]), int(d["b"][5:])))) for d in doors if d["kind"] != "atrium"}
stats = {
    "spearman_plan_vs_pca2d": float(spearmanr(dpl, d2).statistic),
    "spearman_plan_vs_pca2d_unscaled": float(spearmanr(dpl, d2raw).statistic),
    "spearman_plan_vs_pca9d": float(spearmanr(dpl, d9).statistic),
    "spearman_pca2d_vs_pca9d": float(spearmanr(d2raw, d9).statistic),
    "pca_edges": len(pca_edges),
    "pca_edges_sharing_wall": sum(1 for e in pca_edges if e in wall_pairs),
    "pca_edges_with_door": sum(1 for e in pca_edges if e in door_pairs),
    "wall_neighbors": len(wall_pairs),
    "wall_neighbors_not_pca": sorted([list(map(int, e)) for e in wall_pairs - pca_set]),
    "rooms_on_atrium": sum(1 for i in range(K) if (i, -2) in touch),
    "unreached": unreached,
    "entrance_side": side,
}

plan = {
    "units": "meters; x east, y south (screen coordinates)",
    "atrium": {"polygon": [[x - OFF, y - OFF] for x, y in atrium_loops[0]], "area": int((grid == -2).sum())},
    "entrance": {"polygon": [[x - OFF, y - OFF] for x, y in entrance_loops[0]], "side": side},
    "stairs": {**{k: v - OFF if k in ("x", "y") else v for k, v in stairs.items()}, "note": "the visitor walks down these stairs into the atrium, in direction 'down'"},
    "rooms": out_rooms,
    "doors": doors,
    "adjacency": {
        "pca_plane": [[f"room-{i}", f"room-{j}"] for i, j in pca_edges],
        "delaunay": [[f"room-{i}", f"room-{j}"] for i, j in delaunay_edges],
        "pca_positions": {f"room-{i}": [float(x) for x in Pn[i]] for i in range(K)},
    },
    "stats": stats,
}
(HERE / "plan.json").write_text(json.dumps(plan, indent=1, default=lambda o: o.item() if hasattr(o, "item") else str(o)))

# ---- console picture --------------------------------------------------------------
ys, xs = np.where(grid != -1)
y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()
sym = "0123456789ab"
for y in range(y0, y1 + 1):
    print("".join({-1: " ", -2: ".", -3: "="}.get(v, sym[v] if v >= 0 else "?") for v in grid[y, x0 : x1 + 1]))
for r in out_rooms:
    print(r["id"], sym[r["cluster"]], r["name"], r["area"], "/", r["target"], "cap", r["wall_capacity"], "works", len(r["members"]), "holes", r["holes"])
print(json.dumps(stats, indent=1))
print("pca edges", [(clusters[i]["name"], clusters[j]["name"]) for i, j in pca_edges])
