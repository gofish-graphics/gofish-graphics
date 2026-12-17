"""Build index.html from page.html: inline the renders, the code and the data."""
import base64, html, json, os, sys

here = os.path.dirname(os.path.abspath(__file__))
repo = os.path.abspath(os.path.join(here, "..", ".."))
sys.path.insert(0, here)
from diagram import svg as diagram_svg  # noqa: E402

s = open(os.path.join(here, "page.html")).read()
short = lambda st: st.split("/")[-1] if "Default" not in st else "Vega-Lite grouped bars (repeat)"

# ── The prototype against the literal engine ──────────────────────────────
P = json.load(open(os.path.join(here, "proto.json")))
S = P["stories"]
prows = [{"name": short(r["story"]), "literal": r["literal"], "local": r["local"],
          "repeats": r["repeats"], "missed": r["missed"],
          "same": r["localPick"] == r["literalPick"]} for r in S]
T = P["tickOnly"]
thinned = sorted({t["story"] for t in P["thinned"]})
diff = [r for r in S if r["localPick"] != r["literalPick"]]
tdiff = [t for t in T if not t["same"]]
num = {
    "NUM_ALL": str(json.load(open(os.path.join(here, "proto-count.json")))["stories"]),
    "NUM_STORIES": str(len(S)),
    "NUM_LOCAL": str(sum(r["local"] for r in S)),
    "NUM_LITERAL": str(sum(r["literal"] for r in S)),
    "NUM_SAME": str(sum(1 for r in prows if r["same"])),
    "NUM_THINNED": str(len(thinned)),
    "NUM_THINNED_PR": str(len([t for t in thinned if not t.startswith("Engine Note")])),
    "NUM_REPEATS": str(sum(r["repeats"] for r in S) + sum(t["repeats"] for t in T)),
    "NUM_TICKONLY_LIT": str(sum(t["literal"] for t in T)),
    "NUM_TICKONLY_LOC": str(sum(t["local"] for t in T)),
    "NUM_TICKONLY_SAME": str(sum(1 for t in T if t["same"])),
    "NUM_TICKONLY": str(len(T)),
}
num["NUM_DIFF_TEXT"] = open(os.path.join(here, "diff-text.html")).read().strip()
num["NUM_TICKONLY_DIFF_TEXT"] = open(os.path.join(here, "tickdiff-text.html")).read().strip()

# ── The range search ───────────────────────────────────────────────────────
R = json.load(open(os.path.join(here, "range.json")))
turned = [r for r in R if r["search"] not in (None, 0.0)]
assert all(r["asin"] is not None for r in turned)
maxdiff = max(abs(r["search"] - r["asin"]) for r in turned)
assert maxdiff <= 0.011
num["NUM_RANGE_ROWS"] = str(len(R))
num["NUM_RANGE_TURNED"] = str(len(turned))
num["NUM_RANGE_MAXDIFF"] = "0.01"
rrows = [{"name": short(r["story"]), "row": r["row"], "d": r["d"], "search": r["search"],
          "asin": r["asin"], "plotly": r["plotly"]} for r in turned]

# ── Pictures ───────────────────────────────────────────────────────────────
def fig(name, alt, cap):
    return (f'<div class="figure"><img src="IMG:{name}" alt="{html.escape(alt)}" />'
            f'<div class="cap">{cap}</div></div>')

pairs = json.load(open(os.path.join(here, "pairs.json")))
tick_cards = "".join(
    f'<div class="card"><h3>{html.escape(p["title"])}</h3><div class="pair">'
    + fig(p["before"], p["title"] + ", before: default ticks.", "Before.")
    + fig(p["after"], p["title"] + ", after: fewer ticks.", "After.")
    + f'</div><p class="cap">{p["note"]}</p></div>'
    for p in pairs["ticks"])
hard_cards = "".join(
    f'<div class="card"><h3>{html.escape(p["title"])}</h3><div class="pair">'
    + fig(p["before"], p["title"] + " on the PR branch.", "PR branch: " + p["beforeCap"])
    + fig(p["after"], p["title"] + " with the prototype.", "Prototype: " + p["afterCap"])
    + "</div></div>"
    for p in pairs["hard"])
num["TICK_PAIRS_N"] = str(len(pairs["ticks"]))
num["TICK_PAIRS"] = tick_cards
num["HARD_CARDS"] = hard_cards
num["THINNED_LIST"] = "".join(f"<li>{html.escape(t)}</li>" for t in thinned)
num["SURVEY_ROWS"] = open(os.path.join(here, "survey.html")).read()
num["DIAGRAM"] = diagram_svg()
num["LIMITS"] = open(os.path.join(here, "limits.html")).read()
# Longest names first, so NUM_TICKONLY does not eat NUM_TICKONLY_LIT.
for k in sorted(num, key=len, reverse=True):
    s = s.replace(k, num[k])

for f in os.listdir(os.path.join(here, "img")):
    name = f[:-4]
    data = base64.b64encode(open(os.path.join(here, "img", f), "rb").read()).decode()
    s = s.replace(f'src="IMG:{name}"', f'src="data:image/png;base64,{data}"')

story = open(os.path.join(repo, "packages/gofish-graphics/stories/forwardsyntax/FirstFitEngineNote.stories.tsx")).read()
def between(a, b):
    i = story.index(a)
    return story[i : story.index(b, i)].rstrip()
codes = {"auto": between("const autoGrouped", "\nexport const AutoGroupedWithY:")}
for k, v in codes.items():
    s = s.replace(f"CODE:{k}", html.escape(v, quote=False))

# ── The earlier literal measurement ────────────────────────────────────────
rows = []
for r in json.load(open(os.path.join(here, "results.json"))):
    rows.append({
        "name": short(r["story"]), "choices": r["choices"], "specs": r["specs"],
        "literal": r["literalTries"], "passed": r["passed"], "oneMs": r["oneMs"],
        "literalMs": r["literalMs"], "seqSame": r["sequential"]["same"],
    })
s = (s.replace("DATA_ROWS", json.dumps(rows)).replace("DATA_PROTO", json.dumps({"rows": prows}))
     .replace("DATA_RANGE", json.dumps(rrows)))
for bad in ("IMG:", "CODE:", "DATA_", "NUM_", "TICK_PAIRS", "HARD_CARDS", "THINNED_LIST", "SURVEY_ROWS", "LIMITS", "DIAGRAM"):
    assert bad not in s, bad
open(os.path.join(here, "index.html"), "w").write(s)
print("index.html", len(s), "bytes")
