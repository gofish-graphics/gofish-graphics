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
from tour import neighbor_distance, random_distance
from tour import path as tour_path
from scipy.spatial import Delaunay
from scipy.stats import spearmanr

HERE = Path(__file__).parent
ROOT = HERE.parent.parent
A = json.loads((HERE / "analysis.json").read_text())
HALLS = json.loads((ROOT / "prototypes/gallery-halls/halls.json").read_text())
pieces = {p["id"]: p for p in A["pieces"]}

# Room names for the computed grouping, anchored on one member each so they
# survive cluster renumbering.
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
LEADS = 3  # a curated hall's first works in halls.json are its lead works


def slug(s):
    return "".join(ch if ch.isalnum() else "-" for ch in s.lower()).strip("-").replace("--", "-")


def computed_groups():
    out = []
    for c in A["clusters"]:
        hits = [NAMES[m] for m in c["members"] if m in NAMES]
        assert len(hits) == 1, (c["cluster"], hits)
        name, blurb = hits[0]
        out.append(
            {
                "id": slug(name),
                "name": name,
                "blurb": blurb,
                "members": list(c["members"]),
                "lead": [],
                "cluster": c["cluster"],
                "distinctive": [d[0] for d in c["distinctive"]],
                "halls": c["halls"],
            }
        )
    return out


def curated_groups():
    out = []
    for h in HALLS["halls"]:
        mem = [p["id"] for p in HALLS["pieces"] if p["hall"] == h["id"]]
        out.append(
            {
                "id": h["id"],
                "name": h["name"],
                "blurb": h["blurb"],
                "members": mem,
                "lead": mem[:LEADS],
                "cluster": None,
                "distinctive": [],
                "halls": [[h["id"], len(mem)]],
            }
        )
    return out


OPERATOR_BLURBS = {
    "spread": "Things set side by side: bars, swatches, small multiples, bottles, an icicle of nested spreads.",
    "stack": "Things piled end to end: stacked bars, pies, mosaics, streams.",
    "scatter": "Things placed by their values: points, glyphs, maps, moving dots.",
    "partition": "A space cut by the data: bins, hexagons, Voronoi cells, months on a time axis.",
    "table": "Cells in rows and columns: heatmaps, calendars, a grid of unit charts.",
    "tile": "Treemaps: an area divided among the leaves of a hierarchy.",
    "line": "Lines through ordered points: series, slopes, bumps.",
    "ribbon": "Bands between two edges: areas, streams, violins, sankey flows.",
}
UPPER_BLURBS = {
    "label": "Text and marks drawn over a picture to point at its parts: labels, callouts, outlines.",
    "Pattern": "Fills drawn with hatching, dots and pictures instead of flat color.",
    "Effect": "Paper, ink and print: filters that change how a picture is drawn.",
    "Color": "Palettes, gradients and highlights that carry the data.",
    "timer": "Pictures that move: races, trails and animated points.",
    "Coord": "Pictures bent into another space: polar, wavy, a map projection.",
    "tree": "Hierarchies laid out by GoTree: node-link trees, treemaps, icicles, sunbursts.",
    "distribution": "How values spread: histograms, densities, swarms, violins, boxes, bins in two dimensions.",
    "time": "Data over time: series, calendars, months and days.",
    "diagram": "Pictures of structure rather than numbers: graphs, circuits, memory, sets, boxes and arrows.",
}


def operator_groups():
    """Ground floor: one room per layout construct (tags.py). A work hangs in
    the room of its leading construct and in any room in its `also` list;
    variants are left to their lead."""
    tags = json.loads((HERE / "tags.json").read_text())
    W = tags["works"]
    out = []
    for op in tags["floors"]["ground"]:
        mem = [p["id"] for p in HALLS["pieces"] if (W[p["id"]]["operator"] == op or op in W[p["id"]].get("also", [])) and "variantOf" not in W[p["id"]]]
        if not mem:
            continue
        out.append(
            {
                "id": op,
                "name": op.title(),
                "blurb": OPERATOR_BLURBS[op],
                "members": mem,
                "home": [m for m in mem if W[m]["operator"] == op],
                "group": "Operators",
                "lead": [],
                "cluster": None,
                "distinctive": [],
                "halls": [],
            }
        )
    return out


def upper_groups():
    """Upper floor: what cuts across the constructs (tags.py `upper`), and
    the rooms by what the data is (tags.py `dataRooms`), each room in its
    group (tags.py GROUPS)."""
    tags = json.loads((HERE / "tags.json").read_text())
    W = tags["works"]
    word = {r: g["word"] for g in tags["groups"] for r in g["rooms"]}
    out = []
    for name in tags["floors"]["upper"]:
        mem = [p["id"] for p in HALLS["pieces"] if name in W[p["id"]].get("upper", []) + W[p["id"]].get("dataRooms", []) and "variantOf" not in W[p["id"]]]
        if not mem:
            continue
        out.append(
            {
                "id": name.lower(),
                "name": name.title(),
                "blurb": UPPER_BLURBS[name],
                "members": mem,
                "home": mem,
                "group": word[name],
                "lead": [],
                "cluster": None,
                "distinctive": [],
                "halls": [],
            }
        )
    return out


TITLES = {p["id"]: p["title"] for p in HALLS["pieces"]}
TAGS = json.loads((HERE / "tags.json").read_text())["works"]
MANIFEST = json.loads((ROOT / "prototypes/gallery-halls/manifest.json").read_text())


def door_picks(c, k=3):
    """The works that show what a room is, for the previews beside its doors:
    first the room's core work (the one whose GoFish constructs most of the
    room's works also use: Spread's is a plain bar chart), then
    each next one the farthest from those already picked, less how far it is
    from the centroid, among the nearer half of the room. Works whose
    leading room is this one come first."""
    cen = np.array(c["centroid9"])
    ids = [m for m in c["members"] if m in MANIFEST]
    home = [m for m in ids if m in c.get("home", ids)] or ids
    Zc = {m: np.array(pieces[m]["pc"]) for m in ids}
    dc = {m: float(np.linalg.norm(Zc[m] - cen)) for m in ids}
    pool = sorted(home, key=lambda m: dc[m])[: max(k + 2, (len(home) + 1) // 2)]
    # two works whose titles share most words look alike on the wall too
    stop = {"a", "of", "the", "and", "on", "by", "with", "chart", "plot", "in", "to", "an", "gotree", "layout"}
    tw = {m: set(TITLES[m].lower().replace("-", " ").split()) - stop for m in ids}
    jac = lambda a, b: len(tw[a] & tw[b]) / max(1, len(tw[a] | tw[b]))
    # the room's core: the work whose constructs most of the room's works
    # also use (ties: fewer constructs, then nearer the centroid)
    cs = {m: set(TAGS[m]["constructs"]) if m in TAGS else {m} for m in c["members"]}
    core = lambda m: (-sum(cs[m] <= cs[j] for j in c["members"]), len(cs[m]), dc[m])
    picked = [min(home, key=core)] if home else []
    pool = picked + [m for m in pool if m not in picked]
    while len(picked) < min(k, len(pool)):
        best = max((m for m in pool if m not in picked), key=lambda m: min(np.linalg.norm(Zc[m] - Zc[q]) - 0.4 * jac(m, q) for q in picked) - 0.5 * dc[m])
        picked.append(best)
    return picked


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


def make_plan(groups, label, fixed=None, shape="full", ret=15, wings=None, min_depth=0):
    """A ring of rooms around the atrium. `fixed` (DEPTH and ROT of the
    ground floor) makes an upper floor over the same footprint. `ret` is how
    far a "near" floor runs up the side walls. `wings` (a group word for
    each side) puts each group's rooms together on its own side of the
    entrance. `min_depth`: the ring at least this deep (so a floor above,
    with more rooms over a shorter ring, fits over it)."""
    K = len(groups)
    # ---- room sizes -----------------------------------------------------------
    M2_PER_WORK = 14.0  # floor area per work
    MIN_AREA = 90
    WORK_PITCH = 2.6  # wall length one work takes, frame plus gap
    DOOR_W = 2.4
    for c in groups:
        c["size"] = len(c["members"])
        c["target"] = max(MIN_AREA, round(M2_PER_WORK * c["size"]))
        c["centroid"] = np.mean([pieces[m]["pc"][:2] for m in c["members"]], axis=0).tolist()
        c["centroid9"] = np.mean([pieces[m]["pc"] for m in c["members"]], axis=0).tolist()

    # ---- PCA-plane positions and adjacency ------------------------------------
    P = np.array([c["centroid"] for c in groups])
    sizes = np.array([c["size"] for c in groups], float)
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
    # The building is a rectangular atrium wrapped in a ring of rooms of equal
    # depth. Walking the ring from the entrance, each room takes a run of 1 m
    # slices, so a room that turns a corner is L-shaped. The entrance hall cuts
    # through the ring on the south side and holds the stairs down into the
    # atrium. `shape` says which parts of the ring this floor uses:
    #   full   all of it
    #   near   the south wall and the south `RET` meters of the side walls
    # A room never spans a break between two separate runs of the ring.
    ATRIUM_W, ATRIUM_H = 34, 26
    ENTRY_W = 10
    MIN_DEPTH = 7
    RET = ret
    T = sum(c["target"] for c in groups)
    G = ATRIUM_W + 2 * (fixed["depth"] if fixed else 22) + 8
    GH = ATRIUM_H + 2 * (fixed["depth"] if fixed else 22) + 8
    G = max(G, GH) if not fixed else fixed["G"]
    OFF = G // 2
    MIN_FACE = 5  # slices of atrium wall a room must have, for its door
    ax0, ay0 = OFF - ATRIUM_W // 2, OFF - ATRIUM_H // 2
    ax1, ay1 = ax0 + ATRIUM_W, ay0 + ATRIUM_H
    ex0 = OFF - ENTRY_W // 2
    ex1 = ex0 + ENTRY_W

    def ring(Dp):
        """The ring's slices (lists of cells across its depth, in walking
        order), its turns, its breaks, and the empty grid around it."""
        grid = np.full((G, G), -1, int)  # -1 outside, -2 atrium, -3 entrance, else room
        grid[ay0:ay1, ax0:ax1] = -2
        grid[ay1 : ay1 + Dp, ex0:ex1] = -3
        slices, corners, breaks = [], [], []
        for x in range(ex0 - 1, ax0 - Dp - 1, -1):  # south strip, west of the entrance
            slices.append([(y, x) for y in range(ay1, ay1 + Dp)])
        corners.append(len(slices))
        ys = range(ay1 - 1, ay1 - 1 - RET, -1) if shape == "near" else range(ay1 - 1, ay0 - 1, -1)
        for y in ys:  # west strip, going north
            slices.append([(y, x) for x in range(ax0 - Dp, ax0)])
        corners.append(len(slices))
        if shape == "near":
            breaks.append(len(slices))
        else:
            for x in range(ax0 - Dp, ax1 + Dp):  # north strip, going east
                slices.append([(y, x) for y in range(ay0 - Dp, ay0)])
            corners.append(len(slices))
        ys = range(ay1 - RET, ay1) if shape == "near" else range(ay0, ay1)
        for y in ys:  # east strip, going south
            slices.append([(y, x) for x in range(ax1, ax1 + Dp)])
        corners.append(len(slices))
        for x in range(ax1 + Dp - 1, ex1 - 1, -1):  # south strip, east of the entrance
            slices.append([(y, x) for y in range(ay1, ay1 + Dp)])
        corners = sorted(set(c for c in corners if 0 < c < len(slices)))
        return grid, slices, corners, breaks

    # each floor's ring is as deep as its own rooms need
    DEPTH = fixed["depth"] if fixed else max(min_depth, next(D for D in range(MIN_DEPTH, 60) if len(ring(D)[1]) * D >= T))
    if not fixed:
        G = max(ATRIUM_W, ATRIUM_H) + 2 * DEPTH + 8
        OFF = G // 2
        ax0, ay0 = OFF - ATRIUM_W // 2, OFF - ATRIUM_H // 2
        ax1, ay1 = ax0 + ATRIUM_W, ay0 + ATRIUM_H
        ex0 = OFF - ENTRY_W // 2
        ex1 = ex0 + ENTRY_W

    def build(order, split=None):
        """`split`: how many rooms go before the floor's break (the first
        wing), when the floor is in two wings."""
        Dp = DEPTH
        grid, slices, corners, breaks = ring(Dp)
        L = len(slices)
        # Cut the ring into runs of slices, one per room in order. Every room
        # must face the atrium along at least MIN_FACE slices of one straight
        # wall, room enough for its door; the corner blocks, which face
        # nothing, go to whichever room fits them best. Within that rule the
        # cuts keep each room's area near its target, and a cut that falls on
        # a strip turn (so neither room is L-shaped there) earns a small
        # bonus. Dynamic program over the cuts.
        tot = sum(groups[i]["target"] for i in order)
        scale = tot / (L * Dp)  # target areas scaled to the ring's area
        face = [0]
        for s in slices:
            face.append(face[-1] + any(grid[y + dy, x + dx] == -2 for y, x in s for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1))))
        turns = set(corners)
        bounds = [0] + corners + [L]

        def facing(p, c):
            return max(face[min(c, b1)] - face[max(p, b0)] for b0, b1 in zip(bounds, bounds[1:]) if b0 < c and b1 > p)

        Kn = len(order)
        INF = float("inf")
        cost = [[INF] * (L + 1) for _ in range(Kn + 1)]
        back = [[0] * (L + 1) for _ in range(Kn + 1)]
        cost[0][0] = 0.0
        for k in range(1, Kn + 1):
            want = groups[order[k - 1]]["target"] * scale
            for c in range(1, L + 1):
                bonus = -0.03 if (c in turns and k < Kn) else 0.0
                if split is not None and k == split and c != breaks[0]:
                    continue
                for p in range(c):
                    if cost[k - 1][p] == INF or any(p < b < c for b in breaks) or facing(p, c) < MIN_FACE:
                        continue
                    v = cost[k - 1][p] + ((c - p) * Dp / want - 1) ** 2 + bonus
                    if v < cost[k][c]:
                        cost[k][c], back[k][c] = v, p
        if cost[Kn][L] == INF:
            return None, None
        cuts = [L]
        for k in range(Kn, 0, -1):
            cuts.append(back[k][cuts[-1]])
        cuts = cuts[::-1]
        for k, i in enumerate(order):
            for s in slices[cuts[k] : cuts[k + 1]]:
                for y, x in s:
                    grid[y, x] = i
        stairs = {"x": ex0, "y": ay1 + 2, "w": ENTRY_W, "h": (fixed["depth"] if fixed else DEPTH) - 2, "down": "N"}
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
    if wings:
        # each wing's rooms in the order of the shortest path through their
        # centroids; which wing goes on which side, and each path's
        # direction, as near as can be to the rooms' PCA directions
        paths = []
        for w in wings:
            idx = [str(i) for i in range(K) if groups[i]["group"] == w]
            paths.append([int(i) for i in tour_path(idx, {i: Pn[int(i)].tolist() for i in idx})])
        cands = [(ra + rb, len(ra)) for a, b in (paths, paths[::-1]) for ra in (a, a[::-1]) for rb in (b, b[::-1])]
    else:
        cands = [(direction[s:] + direction[:s], None) for direction in (cycle, cycle[::-1]) for s in range(K)]
    best = None
    for order, split in cands:
        g, st = build(order, split)
        if g is None:
            continue
        for rot in [fixed["rot"]] if fixed else range(4):
            pa = plan_angles(g, rot)
            d = (pa - angles + math.pi) % (2 * math.pi) - math.pi
            cost = float((sizes * d * d).sum())
            if best is None or cost < best[0]:
                best = (cost, order, rot, split)
    _, ring_order, ROT, SPLIT = best
    grid, stairs = build(ring_order, SPLIT)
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
        if b == -2 and e - s < 10:
            # a short wall onto the atrium: the door goes to the end nearer the
            # middle of the atrium's side, leaving one stretch of wall whole
            # for the works hung beside it
            ys, xs = np.where(grid == -2)
            amid = (xs.min() + xs.max() + 1) / 2 if o == "h" else (ys.min() + ys.max() + 1) / 2
            near_s = abs(s - amid) < abs(e - amid)
            mid = s + 1.9 if near_s else e - 1.9
        if o == "v":
            return {"x": line - OFF, "y": mid - OFF, "orient": "v", "wall": [line - OFF, s - OFF, line - OFF, e - OFF]}
        return {"x": mid - OFF, "y": line - OFF, "orient": "h", "wall": [s - OFF, line - OFF, e - OFF, line - OFF]}


    # ---- doors ---------------------------------------------------------------------
    space_name = lambda v: "atrium" if v == -2 else ("entrance" if v == -3 else groups[v]["id"])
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
            doors.append({"a": "atrium", "b": groups[i]["id"], "kind": "atrium", **d})
    pca_set = set(pca_edges)
    for i, j in pca_edges:
        d = door_on(i, j)
        if d:
            doors.append({"a": groups[i]["id"], "b": groups[j]["id"], "kind": "neighbors", **d})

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


    D9 = np.array([c["centroid9"] for c in groups])
    for _ in range(K):
        seen = reachable()
        lost = [i for i in range(K) if groups[i]["id"] not in seen]
        if not lost:
            break
        opts = []
        for i in lost:
            for j in range(K):
                if groups[j]["id"] in seen and door_on(i, j):
                    opts.append((np.linalg.norm(D9[i] - D9[j]), i, j))
        if not opts:
            break
        _, i, j = min(opts)
        doors.append({"a": groups[j]["id"], "b": groups[i]["id"], "kind": "access", **door_on(i, j)})
    unreached = [groups[i]["id"] for i in range(K) if groups[i]["id"] not in reachable()]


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


    def neighbors_of(i):
        """The rooms this room has a door to, with their signed step around the
        ring (negative: back the way the ring runs), in ring order."""
        me = ring_order.index(i)
        out = []
        for d in doors:
            if d["kind"] == "atrium":
                continue
            ids = (d["a"], d["b"])
            if groups[i]["id"] not in ids:
                continue
            other = d["b"] if d["a"] == groups[i]["id"] else d["a"]
            j = next(k for k, g in enumerate(groups) if g["id"] == other)
            off = (ring_order.index(j) - me) % K
            if off > K / 2:
                off -= K
            out.append({"room": other, "offset": off, "door": {k: d[k] for k in ("x", "y", "orient", "wall")}})
        out.sort(key=lambda n: n["offset"])
        return out


    # ---- hanging order: a short path of alike works whose ends lean toward the
    # rooms behind the doors at either end of the wall ------------------------------
    idx_of = {g["id"]: k for k, g in enumerate(groups)}
    Z = {m: pieces[m]["pc"] for c in groups for m in c["members"]}
    for i, c in enumerate(groups):
        nb = neighbors_of(i)
        back = [D9[idx_of[n["room"]]] for n in nb if n["offset"] < 0]
        on = [D9[idx_of[n["room"]]] for n in nb if n["offset"] > 0]
        c["hang"] = tour_path(
            c["members"],
            Z,
            start=np.mean(back, axis=0) if back else None,
            end=np.mean(on, axis=0) if on else None,
        )
    seqs = [c["hang"] for c in groups]
    near, rand = neighbor_distance(seqs, Z), random_distance(seqs, Z)
    # how much nearer the end works are to the room behind their door than an
    # average work of the room is
    ends, avg = [], []
    for i, c in enumerate(groups):
        for n in neighbors_of(i):
            other = D9[idx_of[n["room"]]]
            w = c["hang"][-1] if n["offset"] > 0 else c["hang"][0]
            ends.append(np.linalg.norm(np.array(Z[w]) - other))
            avg.append(np.mean([np.linalg.norm(np.array(Z[m]) - other) for m in c["members"]]))
    print(f"WALL continuity ({label}): neighbors {near:.3f}, random order {rand:.3f}, ratio {near / rand:.2f}; "
          f"door-end work to the room behind the door {np.mean(ends):.3f} vs room average {np.mean(avg):.3f}")

    # ---- room polygons and stats ---------------------------------------------------
    out_rooms = []
    plan_xy = []
    for i, c in enumerate(groups):
        loops = outline(grid == i)
        poly = [[x - OFF, y - OFF] for x, y in loops[0]]
        ys, xs = np.where(grid == i)
        cxy = [float(xs.mean() + 0.5 - OFF), float(ys.mean() + 0.5 - OFF)]
        plan_xy.append(cxy)
        perim = sum(abs(poly[k][0] - poly[k - 1][0]) + abs(poly[k][1] - poly[k - 1][1]) for k in range(len(poly)))
        rid = c["id"]
        ndoors = sum(1 for d in doors if rid in (d["a"], d["b"]))
        capacity = int((perim - ndoors * (DOOR_W + 1)) // WORK_PITCH)
        out_rooms.append(
            {
                "id": rid,
                "cluster": c["cluster"],
                "ring_index": ring_order.index(i),
                "touches_atrium": (i, -2) in touch,
                "atrium_door": next((d for d in doors if d["kind"] == "atrium" and d["b"] == rid), None),
                "neighbors": neighbors_of(i),
                "name": c["name"],
                "blurb": c["blurb"],
                "group": c.get("group"),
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
                "door_picks": door_picks(c),
                "distinctive": c["distinctive"],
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
    idx = {g["id"]: i for i, g in enumerate(groups)}
    door_pairs = {tuple(sorted((idx[d["a"]], idx[d["b"]]))) for d in doors if d["kind"] != "atrium"}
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
        "grouping": label,
        "units": "meters; x east, y south (screen coordinates)",
        "ring_order": [groups[i]["id"] for i in ring_order],
        "atrium": {"polygon": [[x - OFF, y - OFF] for x, y in atrium_loops[0]], "area": int((grid == -2).sum())},
        "entrance": {"polygon": [[x - OFF, y - OFF] for x, y in entrance_loops[0]], "side": side},
        "stairs": {**{k: v - OFF if k in ("x", "y") else v for k, v in stairs.items()}, "note": "the visitor walks down these stairs into the atrium, in direction 'down'"},
        "rooms": out_rooms,
        "doors": doors,
        "adjacency": {
            "pca_plane": [[groups[i]["id"], groups[j]["id"]] for i, j in pca_edges],
            "delaunay": [[groups[i]["id"], groups[j]["id"]] for i, j in delaunay_edges],
            "pca_positions": {groups[i]["id"]: [float(x) for x in Pn[i]] for i in range(K)},
        },
        "stats": stats,
    }
    plan["_fixed"] = {"depth": DEPTH, "rot": ROT, "G": G}

    # ---- console picture --------------------------------------------------------------
    ys, xs = np.where(grid != -1)
    y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()
    sym = "0123456789ab"
    for y in range(y0, y1 + 1):
        print("".join({-1: " ", -2: ".", -3: "="}.get(v, sym[v] if v >= 0 else "?") for v in grid[y, x0 : x1 + 1]))
    for i, r in enumerate(out_rooms):
        print(r["id"], sym[i], r["name"], r["area"], "/", r["target"], "cap", r["wall_capacity"], "works", len(r["members"]), "holes", r["holes"])
    print(json.dumps(stats, indent=1))
    print("pca edges", [(groups[i]["name"], groups[j]["name"]) for i, j in pca_edges])
    print("ring", [groups[i]["name"] for i in ring_order])
    return plan


def write(plan, out_name):
    plan.pop("_fixed", None)
    (HERE / out_name).write_text(json.dumps(plan, indent=1, default=lambda o: o.item() if hasattr(o, "item") else str(o)))


def museum():
    """The museum: the operator rooms all round the ground floor, and the
    upper floor's rooms over the entrance end (the entrance wall and the
    side walls' stretches nearest it), written to plan-museum.json."""
    gshape, ushape, out, layout = "full", "near", "plan-museum.json", "near"
    tags = json.loads((HERE / "tags.json").read_text())
    # the upper floor runs the whole way up both side walls, a group of
    # rooms (a wing) each side of the entrance
    RET_UP = 26  # ATRIUM_H in make_plan
    wings = [g["word"] for g in tags["groups"] if g["floor"] == 1]
    # the ring as deep as the upper floor needs (over its shorter ring)
    ups = upper_groups()
    T_up = sum(max(90, round(14.0 * len(c["members"]))) for c in ups)
    D_up = next(D for D in range(7, 60) if (34 - 10 + 2 * D + 2 * RET_UP) * D >= T_up)
    ground = make_plan(operator_groups(), f"ground floor ({layout})", shape=gshape, min_depth=D_up)
    upper = make_plan(ups, f"upper floor ({layout})", fixed=ground["_fixed"], shape=ushape, ret=RET_UP, wings=wings)
    for r in ground["rooms"]:
        r["floor"] = 0
    for r in upper["rooms"]:
        r["floor"] = 1
    for d in ground["doors"]:
        d["floor"] = 0
    for d in upper["doors"]:
        d["floor"] = 1
    plan = dict(ground)
    plan["grouping"] = "museum"
    plan["layout"] = layout
    plan["shapes"] = [gshape, ushape]
    plan["near_return"] = RET_UP  # RET in make_plan
    # the groups of rooms, each with its word and floor, rooms in ring order
    plan["groups"] = [
        {"word": g["word"], "floor": g["floor"], "rooms": [i for f in (ground, upper) for i in f["ring_order"] if next(r for r in f["rooms"] if r["id"] == i)["group"] == g["word"]]}
        for g in tags["groups"]
    ]
    plan["floors"] = [
        {"name": "Ground floor", "ring_order": ground["ring_order"], "stats": ground["stats"], "adjacency": ground["adjacency"]},
        {"name": "Upper floor", "ring_order": upper["ring_order"], "stats": upper["stats"], "adjacency": upper["adjacency"]},
    ]
    plan["rooms"] = ground["rooms"] + upper["rooms"]
    plan["doors"] = ground["doors"] + upper["doors"]
    write(plan, out)
    print("DOOR PICKS", layout)
    for r in plan["rooms"]:
        print(" ", r["floor"], r["name"], len(r["members"]), r["door_picks"], "atrium door" if r["atrium_door"] else "NO ATRIUM DOOR")


if __name__ == "__main__":
    write(make_plan(computed_groups(), "computed"), "plan.json")
    write(make_plan(curated_groups(), "curated"), "plan-curated.json")
    museum()
