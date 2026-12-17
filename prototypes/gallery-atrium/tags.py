"""Facets for every work in the gallery atrium prototype.

Reads features.json (construct use per work, from features.mts), the PCA
positions in analysis.json and each story's source and folder, and writes
tags.json: for each work

  operator    the ONE layout operator that most decides the picture (none
              for a GoTree tree, which hangs only in the Tree room)
  operators   every layout operator it uses, heaviest first
  dataRooms   the upper floor's Data rooms it also hangs in: tree (the
              works GoTree lays out), distribution, time
  coord       none, polar, wavy or geo
  data        what kind of data it shows (one or more)
  dressing    what is laid over the picture (zero or more)
  grammar     the grammar or source it reimplements, from its folder
  kind        chart, diagram or other
  variantOf   the lead of its group of near-duplicates (absent for leads
              and works with no variants)
  similar     its 4 nearest works in the 9-component PCA space, outside its
              own variant group, preferring ones of another operator or kind

Every facet comes from the explicit rules below. OVERRIDES, at the top, fixes
the cases where a person would disagree with the rules; each one says why.
The review page marks overridden facets.

    python3 prototypes/gallery-atrium/tags.py
"""

import json
import math

import numpy as np
import re
from collections import Counter, defaultdict
from pathlib import Path

from tour import neighbor_distance, path, random_distance

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent

# ---- hand overrides: {work id: {facet: value, "why": reason}} ----------------
OVERRIDES = {
    # the GoTree stories written in GoTree's own text grammar show no constructs
    "gotree-radial-deep-tree": {"operator": "tree", "coord": "polar", "why": "written in GoTree's text grammar, so no constructs were found"},
    "gotree-multilevel-silhouette-tree": {"operator": "tree", "why": "a GoTree tree drawn with low-level marks"},
    "python-tutor-memory-diagram": {"operator": "layer", "data": ["relations"], "why": "its constructs live in a helper file the features missed"},
    # the picture is a bar chart; the constraints only place the bottle art
    "bottle-fill-chart": {"operator": "spread", "why": "bars filling bottles: a bar chart, the constraints only hang the art"},
    "what-s-in-a-bottle-of-wine": {"operator": "spread", "why": "a row of bottles cut by share: side by side, constraints only place labels"},
    # boxes and whiskers are glyphs set side by side
    "grouped-box-and-whisker-plot": {"operator": "spread", "why": "box glyphs set side by side; the lines are the whiskers"},
    # sets drawn around points: the enclosure is the picture
    "hyperedges-over-a-graph": {"operator": "layer", "why": "hulls around a drawn graph; the lines are edges, not a series"},
    "three-point-set-topologies": {"operator": "layer", "why": "sets placed by hand; the spread only lines the panels up"},
    "three-point-set-topologies-outline-only": {"operator": "layer", "why": "sets placed by hand; the spread only lines the panels up"},
    "sankey-tree": {"operator": "ribbon", "why": "the ribbons between levels are the picture; the spreads only stack the nodes"},
    "titanic-survival-unit-grid": {"operator": "table", "why": "a table of unit grids"},
    "surplus-and-deficit-line": {"operator": "line", "why": "a line whose gap to the baseline is shaded; the line leads"},
    "ribbon-chart": {"operator": "stack", "why": "stacked bars, joined by ribbons: the bars lead"},
    "highlighted-ribbon-chart": {"operator": "stack", "why": "stacked bars, joined by ribbons: the bars lead"},
    "ribbon-chart-with-flexible-gaps": {"operator": "stack", "why": "stacked bars, joined by ribbons: the bars lead"},
    "polar-ribbon-chart": {"operator": "ribbon", "why": "ribbons wound around a circle are the picture"},
    "bird-migration-e-controls": {"operator": "scatter", "why": "points on a map; the spreads only lay out the controls"},
    "barley-slope-chart": {"operator": "line", "why": "lines between two columns are the picture"},
    "balloon-chart": {"kind": "chart", "why": "a chart of data in a wavy space, not a diagram"},
    # the bars race by rank: the picture is a bar chart
    "bar-chart-race": {"operator": "spread", "why": "a bar chart whose bars move by rank"},
    # swatches and keys, not charts of data
    "pattern-palette": {"kind": "other", "why": "a swatch sheet of patterns"},
    "categorical-color-palette": {"kind": "other", "why": "a swatch sheet of colors"},
    "sequential-color-gradient": {"kind": "other", "why": "a color ramp shown as swatches"},
    # text is the data
    "ohm-parse-tree": {"data": ["hierarchy", "text"], "why": "a parse tree of a source string"},
    "dfscq-file-system-log": {"data": ["relations", "text"], "why": "a log of file system operations"},
    "baking-recipes": {"data": ["relations", "text"], "why": "recipe steps and ingredients"},
}

OPERATORS = ["tree", "layer", "tile", "table", "partition", "scatter", "ribbon", "stack", "line", "spread"]  # tie-break order

# signals for each layout construct: feature name -> weight. A work's score for
# a construct is the sum of the weights of the features it uses (each counted
# once, or twice when used twice or more). `pack` and `chunk` are gone: the one
# work with pack draws a treemap, and chunk only cuts rows for a spread.
SIGNALS = {
    "tree": {"c:tree.tree": 3, "c:tree.combine": 1, "c:tree.alternate": 1},
    "layer": {"c:createMark": 1, "c:createName": 0.5, "c:ref": 1, "c:arrow": 1, "c:enclose": 0.75, "c:position": 1, "c:layer": 0.5, "c:Constraint": 1},
    "tile": {"c:tile": 2, "c:Tiling": 0.5, "c:pack": 2},
    "table": {"c:table": 2},
    "partition": {"c:partition": 2, "c:Binning": 1},
    "scatter": {"c:scatter": 2, "ns:Overlap.noise": 1, "ns:Overlap.sina": 1, "ns:Overlap.separate": 1},
    "ribbon": {"c:ribbon": 2, "c:kde": 1},
    "stack": {"c:stack": 2},
    "line": {"c:line": 2},
    "spread": {"c:spread": 1.5, "c:spreadX": 1.5, "c:spreadY": 1.5},
}
# The rooms are named by the construct itself, as it is written in code.
# `tree` (GoTree's layout) is no ground-floor room: a tree's works hang in
# the upper floor's Tree room, and on the ground floor under the construct
# that leads once tree is set aside (none for most).
# `layer` (free placement) is no room either: its works are mostly diagrams,
# which hang in the upper floor's Diagram room.
OPERATOR_NAMES = {op: op.title() for op in ["spread", "stack", "scatter", "partition", "table", "tile", "line", "ribbon"]}
OPERATOR_NAMES["none"] = "None"

# Works that hang in a second ground-floor room as well, because a second
# construct is as visible in the picture as the first.
ALSO = {
    # stacked areas and streams: ribbons, piled
    "streamgraph": ["stack"],
    "stacked-area-over-time": ["stack"],
    "stacked-area-chart": ["stack"],
    "paper-cutout-streamgraph": ["stack"],
    "streamgraph-with-band-labels": ["stack"],
    "polar-ribbon-chart": ["stack"],
    # ribbon charts: stacked bars joined by ribbons
    "ribbon-chart": ["ribbon"],
    "highlighted-ribbon-chart": ["ribbon"],
    "ribbon-chart-with-flexible-gaps": ["ribbon"],
    # croissants: density ribbons cut into quantile bins
    "croissant": ["ribbon"],
    "penguin-body-mass-croissant": ["ribbon"],
    "croissant-ridgeline-of-seattle-highs-by-month": ["ribbon"],
    "seattle-highs-cut-by-month": ["ribbon"],
    # a line with the gap to its baseline filled
    "surplus-and-deficit-line": ["ribbon"],
    "layered-bars-and-area": ["ribbon"],
    # points joined in order
    "connected-scatter-plot": ["line"],
    "gapminder-trails": ["line"],
    "barley-slope-chart": ["scatter"],
}

# The upper floor: what cuts across the layout constructs. Each room is named
# by the GoFish word for it; a work here also hangs in its ground-floor room.
UPPER = ["label", "Pattern", "Effect", "Color", "timer", "Coord"]
# and, sharing the upper floor, the rooms by what the data is
DATA_ROOMS = ["tree", "distribution", "time", "diagram"]
# The groups of rooms, each with its word: on the directory board, over the
# doors, in the Directory and on the map. In the order they read from the
# landing: Data to the left, the ground floor ahead, Customization to the
# right (the plan puts Data on the left; atrium.html orders by where they are).
GROUPS = [
    {"word": "Data", "floor": 1, "rooms": DATA_ROOMS},
    {"word": "Operators", "floor": 0, "rooms": list(OPERATOR_NAMES)[:-1]},
    {"word": "Customization", "floor": 1, "rooms": UPPER},
]

# The data rule tags a work `distribution` or `time` on any sign of it; the
# Data rooms (and the index's Data facet) take only the works whose picture
# is about it. These are taken out, each with why.
DATA_OUT = {
    "distribution": {
        "quantum-circuit-equivalence": "a circuit diagram; the overlap strategy only places its gates",
        "penguins-four-shapes": "outlines around each species: groups, not how values spread",
        "mosaic-chart": "shares of a whole, not a spread of values",
        "us-airports-by-nearest-hub": "regions by nearest hub, not a density",
        "voronoi-cells-of-a-scatterplot": "cells around points, not a density",
        "nested-boxes-tree": "a hierarchy of boxes",
        "gotree-elastic-hierarchy": "a hierarchy whose node widths carry values",
    },
    "time": {
        "1d-strip-plot": "daily rain as one strip of values: the dates are not shown",
        "layered-bars-and-area": "two years as two categories, not a time axis",
    },
}


def upper_rooms(t):
    out = []
    if "annotations" in t["dressing"]:
        out.append("label")
    if "patterns" in t["dressing"]:
        out.append("Pattern")
    if "effects" in t["dressing"]:
        out.append("Effect")
    if "color" in t["dressing"]:
        out.append("Color")
    if "motion" in t["dressing"]:
        out.append("timer")
    if t["coord"] != "none":
        out.append("Coord")
    return out


def words(p):
    return set(re.findall(r"[a-z0-9]+", (p["title"] + " " + p["description"]).lower()))


def operator_scores(c):
    s = {}
    for op, sig in SIGNALS.items():
        v = sum(w * min(c.get(f, 0), 2) ** 0.5 for f, w in sig.items())
        if v:
            s[op] = round(v, 2)
    return s


def coord_of(c, src):
    # the source is read only when no constructs were found (GoTree's text
    # grammar): a story file holds several works, so it would over-match
    if not c:
        c = {"ns:Coord.clock": 1} if ("clock(" in src or "polar(" in src or "radial" in src) else {}
    if c.get("ns:Coord.clock") or c.get("ns:Coord.polar"):
        return "polar"
    if c.get("ns:Coord.wavy"):
        return "wavy"
    if c.get("ns:Coord.geo"):
        return "geo"
    return "none"


def data_of(p, c, w):
    d = []
    if any(k.startswith("c:tree.") for k in c) or c.get("c:tile") or c.get("ns:Constraint.nest") or w & {"tree", "treemap", "icicle", "sunburst", "hierarchy", "hierarchical", "dendrogram"}:
        d.append("hierarchy")
    if c.get("ns:Unit.time") or c.get("c:Calendar") or c.get("o:schema.date") or w & {"daily", "hourly", "monthly", "month", "year", "timeline"}:
        d.append("time")
    if c.get("ns:Coord.geo") or c.get("o:lat") or w & {"airport", "airports", "migration", "geographic", "map"}:
        d.append("geography")
    if c.get("c:kde") or c.get("c:Binning") or c.get("c:Overlap") or c.get("c:Dist") or w & {"histogram", "violin", "beeswarm", "strip", "box", "whisker", "density", "ridgeline", "distribution", "distributions", "croissant", "jointplot"}:
        d.append("distribution")
    if w & {"graph", "network", "node", "edges", "hyperedges", "circuit", "pulley", "memory", "sort", "topologies", "sets"} or (c.get("c:createName") and c.get("c:ref")):
        d.append("relations")
    if c.get("o:by") or c.get("ns:Color.palette"):
        d.append("categories")
    if (c.get("o:h") or c.get("o:w") or c.get("o:x") or c.get("o:y") or c.get("o:r") or c.get("o:size")) and "relations" not in d:
        d.append("quantities")
    return d or ["quantities"]


def dressing_of(p, c, w):
    d = []
    if c.get("m:label") or c.get("c:Placement") or (c.get("c:enclose") and (c.get("c:scatter") or c.get("c:selectAll"))) or w & {"label", "labels", "labeled", "annotated", "callout", "callouts", "annotation"}:
        d.append("annotations")
    if c.get("c:Pattern"):
        d.append("patterns")
    if c.get("c:Effect"):
        d.append("effects")
    if c.get("ns:Color.gradient") or c.get("c:Trait") or c.get("c:Domain") or w & {"color", "palette", "gradient", "highlight"}:
        d.append("color")
    if c.get("o:legend") or c.get("o:axes.x.side") or c.get("o:axes.x.title") or c.get("o:axes.y.title") or c.get("o:axes.x.label"):
        d.append("axes and legends")
    if c.get("c:timer") or c.get("c:Animation") or c.get("m:transition"):
        d.append("motion")
    if c.get("c:pointer") or c.get("c:slider") or c.get("c:button") or w & {"tooltip", "tooltips", "hover"}:
        d.append("interaction")
    return d


def grammar_of(p):
    f = p["file"]
    for folder, g in [("animated-vega-lite", "animated vega-lite"), ("vega-lite", "vega-lite"), ("seaborn", "seaborn"), ("bluefish", "bluefish"), ("/atom/", "atom"), ("piccl", "piccl")]:
        if folder in f:
            return g
    if p["id"].startswith("gotree-"):
        return "gotree"
    return "gofish"


def kind_of(p, op, grammar, hall):
    if grammar == "bluefish" or hall == "diagrams" or op == "layer":
        return "diagram"
    return "chart"


def main():
    feats = json.loads((HERE / "features.json").read_text())
    ana = json.loads((HERE / "analysis.json").read_text())
    pcs = {a["id"]: a["pc"] for a in ana["pieces"]}
    pieces = feats["pieces"]
    out, over_marks = {}, {}
    for p in pieces:
        c = p["counts"]
        cons = {k: v for k, v in c.items() if k[:2] in ("c:", "ns")}
        src = "" if cons else ((ROOT / p["file"]).read_text() if (ROOT / p["file"]).is_file() else "")
        w = words(p)
        scores = operator_scores(c)
        ranked = sorted(scores, key=lambda o: (-scores[o], OPERATORS.index(o)))
        grammar = grammar_of(p)
        t = {
            "operator": ranked[0] if ranked else "layer",
            "operators": ranked,
            "scores": scores,
            "coord": coord_of(cons, src),
            "data": data_of(p, c, w),
            "dressing": dressing_of(p, c, w),
            "grammar": grammar,
            "constructs": sorted({k.split(":", 1)[1] for k in c if k[:2] in ("c:", "ns")} | {"." + k[2:] + "()" for k in c if k.startswith("m:") and k not in ("m:render", "m:mark", "m:flow")}),
        }
        t["kind"] = kind_of(p, t["operator"], grammar, p["hall"])
        o = OVERRIDES.get(p["id"], {})
        marks = [k for k in o if k != "why"]
        for k in marks:
            t[k] = o[k]
        if "operator" in o and o["operator"] not in t["operators"]:
            t["operators"] = [o["operator"]] + t["operators"]
        if "operator" in o:
            t["kind"] = OVERRIDES.get(p["id"], {}).get("kind") or kind_of(p, t["operator"], grammar, p["hall"])
        if marks:
            over_marks[p["id"]] = {"facets": marks, "why": o["why"]}
        # a tree laid out by GoTree goes to the Tree room; on the ground floor
        # it hangs under the construct that leads without tree, if any
        is_tree = t["operator"] == "tree"
        is_diagram = t["kind"] == "diagram"
        was = t["operator"]
        t["operators"] = [x for x in t["operators"] if x not in ("tree", "layer")]
        if is_tree:
            t["operator"] = t["operators"][0] if t["operators"] else "none"
        elif was == "layer":
            # a diagram's home is the Diagram room: the spread or line left
            # in it only lines parts up or draws its edges
            t["operator"] = "none" if is_diagram or not t["operators"] else t["operators"][0]
        for d, out_ids in DATA_OUT.items():
            if p["id"] in out_ids and d in t["data"]:
                t["data"] = [x for x in t["data"] if x != d]
                over_marks.setdefault(p["id"], {"facets": [], "why": ""})
                over_marks[p["id"]]["facets"].append("data")
                over_marks[p["id"]]["why"] = "; ".join(x for x in (over_marks[p["id"]]["why"], f"not {d}: {out_ids[p['id']]}") if x)
        t["dataRooms"] = (["tree"] if is_tree else []) + [d for d in ("distribution", "time") if d in t["data"]] + (["diagram"] if is_diagram else [])
        t["also"] = [o for o in ALSO.get(p["id"], []) if o != t["operator"]]
        t["upper"] = upper_rooms(t)
        out[p["id"]] = t

    # ---- variants: near-duplicate construct use AND one idea in the title ----
    def vec(p):
        return {k: 1.0 for k in p["counts"] if k[:2] in ("c:", "ns", "m:", "o:", "v:")}

    def cos(a, b):
        n = sum(1 for k in a if k in b)
        return n / math.sqrt(len(a) * len(b)) if a and b else 0

    stop = {"a", "of", "the", "and", "on", "by", "with", "chart", "plot", "in", "to", "an", "gotree", "layout"}
    tw = {p["id"]: set(re.findall(r"[a-z0-9]+", p["title"].lower())) - stop for p in pieces}
    parent = {p["id"]: p["id"] for p in pieces}

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    vecs = {p["id"]: vec(p) for p in pieces}
    in_hand = {i for g in HAND_VARIANTS for i in g}
    for i, a in enumerate(pieces):
        for b in pieces[i + 1 :]:
            if a["id"] in in_hand or b["id"] in in_hand:
                continue
            s = cos(vecs[a["id"]], vecs[b["id"]])
            ta, tb = tw[a["id"]], tw[b["id"]]
            jac = len(ta & tb) / max(1, len(ta | tb))
            ta_, tb_ = out[a["id"]], out[b["id"]]
            # one idea drawn again: the same operator and dressing, nearly the
            # same constructs, and titles that share most of their words
            if ta_["operator"] == tb_["operator"] and ta_["dressing"] == tb_["dressing"] and s >= 0.8 and jac >= 0.6:
                parent[find(a["id"])] = find(b["id"])
    for g in HAND_VARIANTS:
        for i in g[1:]:
            parent[find(i)] = find(g[0])
    groups = defaultdict(list)
    for p in pieces:
        groups[find(p["id"])].append(p["id"])
    hand_lead = {frozenset(g): g[0] for g in HAND_VARIANTS}
    variant_groups = []
    for ids in groups.values():
        if len(ids) < 2:
            continue
        # the richest one leads: the most distinct constructs and options
        lead = max(ids, key=lambda i: (len(vecs[i]), -ids.index(i)))
        lead = hand_lead.get(frozenset(ids), lead)
        for i in ids:
            if i != lead:
                out[i]["variantOf"] = lead
        variant_groups.append({"lead": lead, "members": [i for i in ids if i != lead]})

    # ---- similar: nearest in PCA, other groups, leads only, prefer contrast ----
    leads = [p["id"] for p in pieces if "variantOf" not in out[p["id"]]]
    group_of = {i: out[i].get("variantOf", i) for i in out}
    for p in pieces:
        a = p["id"]
        cands = []
        for b in leads:
            if group_of[b] == group_of[a]:
                continue
            d = math.dist(pcs[a], pcs[b])
            differs = out[a]["operator"] != out[b]["operator"] or out[a]["kind"] != out[b]["kind"]
            cands.append((d * (0.8 if differs else 1.0), b))
        out[a]["similar"] = [b for _, b in sorted(cands)[:4]]

    counts = {}
    for f in ["operator", "coord", "grammar", "kind"]:
        counts[f] = dict(Counter(t[f] for t in out.values()).most_common())
    for f in ["data", "dressing", "dataRooms"]:
        counts[f] = dict(Counter(v for t in out.values() for v in t[f]).most_common())
    # ---- variants follow their lead in a short path ---------------------------
    for g in variant_groups:
        g["members"] = path(g["members"], pcs, start=pcs[g["lead"]])

    # ---- the index order: a path through PCA space, so cards side by side
    # are alike; grouped, the groups are ordered the same way and each group's
    # path starts near where the last one ended ---------------------------------
    units = [p["id"] for p in pieces if "variantOf" not in out[p["id"]]]
    rarity = {f: counts_of(out, f) for f in ("data", "dressing")}

    def primary(i, f):
        v = out[i][f]
        if isinstance(v, list):
            # a work with several values sits under its most particular one
            return min(v, key=lambda x: (rarity[f][x], x)) if v else "none"
        return v

    index_order = {"none": path(units, pcs)}
    stats = {"none": (neighbor_distance([index_order["none"]], pcs), random_distance([index_order["none"]], pcs))}
    for f in ("operator", "data", "grammar", "dressing", "coord", "kind"):
        groups_f = defaultdict(list)
        for i in units:
            groups_f[primary(i, f)].append(i)
        cent = {v: np.mean([pcs[i] for i in ids], axis=0).tolist() for v, ids in groups_f.items()}
        gorder = path(list(groups_f), cent)
        seq, last = [], None
        for k, v in enumerate(gorder):
            nxt = cent[gorder[k + 1]] if k + 1 < len(gorder) else None
            ids = path(groups_f[v], pcs, start=pcs[last] if last else None, end=nxt)
            seq.append([v, ids])
            last = ids[-1]
        index_order[f] = seq
        if f == "operator":
            g = [ids for _, ids in seq]
            stats["operator"] = (neighbor_distance(g, pcs), random_distance(g, pcs))
    for k, (a, b) in stats.items():
        print(f"INDEX continuity ({k}): neighbors {a:.3f}, random order {b:.3f}, ratio {a / b:.2f}")

    # ---- lobby candidates: the lead works of the curated halls ----------------
    halls = json.loads((HERE.parent / "gallery-halls" / "halls.json").read_text())
    featured = []
    for h in halls["halls"]:
        mem = [p["id"] for p in halls["pieces"] if p["hall"] == h["id"]][:3]
        for i in mem:
            i = out[i].get("variantOf", i)
            if i not in featured and out[i]["kind"] != "other":
                featured.append(i)
    for i, t in out.items():
        t["pc"] = [round(x, 4) for x in pcs[i]]

    res = {
        "note": "Facets per work, made by tags.py. 'overrides' lists the facets set by hand and why.",
        "operator_names": OPERATOR_NAMES,
        "floors": {"ground": [o for o in OPERATOR_NAMES if o != "none"], "upper": UPPER + DATA_ROOMS},
        "groups": GROUPS,
        "data_out": DATA_OUT,
        "counts": counts,
        "overrides": over_marks,
        "variant_groups": variant_groups,
        "hand_variants": [g[0] for g in HAND_VARIANTS],
        "index_order": index_order,
        "featured": featured,
        "works": out,
    }
    llm_index(res, halls)
    (HERE / "tags.json").write_text(json.dumps(res, indent=1))
    print(json.dumps(counts, indent=1))
    for g in variant_groups:
        print("VARIANTS", g["lead"], "<-", ", ".join(g["members"]))
    by = defaultdict(list)
    for i, t in out.items():
        by[t["operator"]].append(i)
    for i, t in out.items():
        for o in t["also"]:
            by[o].append(i)
        for o in t["upper"] + t["dataRooms"]:
            by[o].append(i)
    for op, ids in by.items():
        lead = [i for i in ids if "variantOf" not in out[i]]
        print("ROOM", op, len(lead), ", ".join(lead))


def counts_of(out, f):
    return Counter(v for t in out.values() for v in t[f])


DOCS = "https://gofish.graphics/js/examples/"
FACET_DOC = {
    "operator": "the one layout operator that most decides the picture (none for a GoTree tree or a diagram that has no other)",
    "operators": "every layout operator the work uses, heaviest first",
    "also": "other ground-floor rooms the work also hangs in, when a second construct is as visible in the picture",
    "upper": "the upper-floor Customization rooms it also hangs in: label, Pattern, Effect, Color, timer, Coord",
    "dataRooms": "the upper-floor Data rooms it also hangs in: tree (laid out by GoTree), distribution, time, diagram (kind diagram)",
    "coord": "the coordinate transform: none, polar, wavy or geo",
    "data": "what kind of data it shows (one or more)",
    "dressing": "what is laid over the picture: annotations, patterns, effects, color, axes and legends, motion, interaction (zero or more)",
    "grammar": "the grammar or source it reimplements (gofish when it is native)",
    "kind": "chart, diagram or other",
    "constructs": "the GoFish constructs, families and builder methods its code uses",
    "variantOf": "the lead of its group of near-duplicates, when it is one",
    "similar": "the 4 works nearest it in construct use, outside its own variant group",
}


def llm_index(res, halls):
    """gallery-index.json and gallery-index.md, for language models."""
    meta = {p["id"]: p for p in halls["pieces"]}
    recs = []
    for i, t in res["works"].items():
        recs.append(
            {
                "id": i,
                "title": meta[i]["title"],
                "description": meta[i].get("description", ""),
                "url": DOCS + i,
                **{k: t[k] for k in ("operator", "operators", "also", "upper", "dataRooms", "coord", "data", "dressing", "grammar", "kind", "constructs")},
                "variantOf": t.get("variantOf"),
                "variants": next((g["members"] for g in res["variant_groups"] if g["lead"] == i), []),
                "similar": t["similar"],
            }
        )
    (HERE / "gallery-index.json").write_text(
        json.dumps({"about": "Every example in the GoFish gallery with its facets. Made by prototypes/gallery-atrium/tags.py.", "facets": FACET_DOC, "operators": res["operator_names"], "works": recs}, indent=1)
    )
    byid = {r["id"]: r for r in recs}
    lines = [
        "# GoFish gallery index",
        "",
        "Every example in the GoFish gallery, grouped by the layout construct that most decides its picture (its room on the ground floor of the museum). "
        "Each line is: title (id), a one-line description, then its facets. "
        "Open an example at https://gofish.graphics/js/examples/<id>. "
        "The same data is in gallery-index.json.",
        "",
        "Facets:",
        "",
    ]
    for k in ("operator", "dataRooms", "coord", "data", "dressing", "grammar", "kind", "constructs", "variantOf"):
        lines.append(f"- `{k}`: {FACET_DOC[k]}")
    for op, ids in res["index_order"]["operator"]:
        head = f"## {res['operator_names'][op]} (`{op}`)"
        if op == "none":
            head += ": GoTree trees and diagrams with no other operator; they hang in the upper floor's Tree and Diagram rooms"
        lines += ["", head, ""]
        for i in ids:
            for j in [i] + byid[i]["variants"]:
                r = byid[j]
                tags = ["also=" + ",".join(r["also"])] if r["also"] else []
                tags += ["upper=" + ",".join(r["upper"])] if r["upper"] else []
                tags += ["dataRooms=" + ",".join(r["dataRooms"])] if r["dataRooms"] else []
                tags += [f"coord={r['coord']}"] if r["coord"] != "none" else []
                tags += ["data=" + ",".join(r["data"])] if r["data"] else []
                tags += ["dressing=" + ",".join(r["dressing"])] if r["dressing"] else []
                tags += [f"grammar={r['grammar']}", f"kind={r['kind']}", "uses=" + ",".join(r["constructs"])]
                if r["variantOf"]:
                    tags.append(f"variantOf={r['variantOf']}")
                desc = (r["description"] or "").strip()
                lines.append(f"- {'  ' if r['variantOf'] else ''}**{r['title']}** (`{j}`): {desc} [{'; '.join(tags)}]")
    (HERE / "gallery-index.md").write_text("\n".join(lines) + "\n")


# groups of near-duplicates the rule misses (titles that differ by more than
# a word), lead first. They are overrides too, listed in the report.
HAND_VARIANTS = [
    ["bird-migration-e-controls", "bird-migration-a-static", "bird-migration-b-hover", "bird-migration-c-animated", "bird-migration-d-trails"],
    ["seattle-winter-weather-by-month", "seattle-rain-by-month", "seattle-rain-by-month-of-the-year", "seattle-rain-by-month-and-year", "seattle-rain-on-a-time-axis"],
    ["stacked-monthly-sales-on-a-time-axis", "monthly-sales-bars", "stacked-monthly-sales", "monthly-sales-on-a-time-axis", "grouped-monthly-sales-on-a-time-axis"],
    ["bar-chart", "simple-bar-chart", "aggregate-bar-chart", "horizontal-bar-chart"],
    ["stacked-bar-chart", "normalized-stacked-bar-chart", "horizontal-stacked-bar-chart", "seattle-weather-stacked-bar-chart"],
    ["stacked-area-chart", "stacked-area-over-time"],
    ["three-point-set-topologies", "three-point-set-topologies-outline-only"],
]

if __name__ == "__main__":
    main()
