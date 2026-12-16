"""Build index.html from page.html: inline the renders, the code and the data."""
import base64, html, json, os

here = os.path.dirname(os.path.abspath(__file__))
repo = os.path.abspath(os.path.join(here, "..", ".."))
s = open(os.path.join(here, "page.html")).read()

for f in os.listdir(os.path.join(here, "img")):
    name = f[:-4]
    data = base64.b64encode(open(os.path.join(here, "img", f), "rb").read()).decode()
    s = s.replace(f'src="IMG:{name}"', f'src="data:image/png;base64,{data}"')

story = open(os.path.join(repo, "packages/gofish-graphics/stories/forwardsyntax/FirstFitEngineNote.stories.tsx")).read()
def between(a, b):
    i = story.index(a)
    return story[i : story.index(b, i)].rstrip()
codes = {
    "auto": between("const autoGrouped", "\nexport const AutoGroupedWithY:"),
    "captions": between("const captionsAxesAngle", "\nexport const CaptionsAxesAngle:"),
    "peritem": between("const perItem", "\nexport const PerItem4Fits"),
    "sketch": open(os.path.join(here, "sketch.ts.txt")).read().rstrip(),
    "memo": open(os.path.join(here, "memo.ts.txt")).read().rstrip(),
}
for k, v in codes.items():
    s = s.replace(f"CODE:{k}", html.escape(v, quote=False))

R = json.load(open(os.path.join(here, "results.json")))
rows = []
for r in R:
    rows.append({
        "name": r["story"].split("/")[-1] if "Default" not in r["story"] else "Vega-Lite grouped bars (repeat)",
        "choices": r["choices"], "specs": r["specs"], "literal": r["literalTries"],
        "passed": r["passed"], "oneMs": r["oneMs"], "literalMs": r["literalMs"],
        "withTicks": r["withTicks"], "relaxed": r["relaxed"]["lazyTries"],
        "oracle": r["skipOracle"]["tries"], "seqSame": r["sequential"]["same"],
    })
    assert r["relaxed"]["lazySame"] and r["skipOracle"]["same"] and r["skipGeom"]["same"]
    assert r["relaxed"]["lazyTries"] <= r["literalTries"]
S = {r["story"]: r for r in json.load(open(os.path.join(here, "solve.json")))}
short = lambda st: st.split("/")[-1] if "Default" not in st else "Vega-Lite grouped bars (repeat)"
solve_rows, thr = [], []
for r in R:
    sv = S[r["story"]].get("solve")
    row = next(x for x in rows if x["name"] == short(r["story"]))
    row["solve"] = sv["certifiedLayouts"] if sv else None
    if not sv:
        continue
    assert sv["certifiedSame"], r["story"]
    solve_rows.append({
        "name": short(r["story"]), "specs": r["specs"], "literal": r["literalTries"],
        "relaxed": r["relaxed"]["lazyTries"], "fixed": sv["fixedLayouts"],
        "fixedSame": sv["fixedSame"], "certified": sv["certifiedLayouts"],
    })
    for t in sv["thresholds"]:
        if t["byPlotly"] != t["exact"]:
            thr.append({"story": short(r["story"]), **t})
    assert all(t["byOurs"] == t["exact"] for t in sv["thresholds"])
assert len(thr) == 9 and len(solve_rows) == 19
assert sum(x["certified"] for x in solve_rows) == 68 and sum(x["fixed"] for x in solve_rows) == 33
s = s.replace("DATA_SOLVE", json.dumps(solve_rows)).replace("DATA_THR", json.dumps(thr))
n = len(R)
share = {}
for r in R:
    p = {k: v for k, v in r["perf"].items() if k != "fonts"}
    t = sum(p.values())
    for k, v in p.items():
        share[k] = share.get(k, 0) + v / t / n
passes = [
    ["build", share["build"]], ["data passes", share["resolve"]],
    ["axes", share["axes"] + share["embed"]], ["size fold", share["claims"]],
    ["size solve", share["solve"]], ["score", share["score"]],
]
passes = [[k, round(100 * v)] for k, v in passes]
s = s.replace("DATA_ROWS", json.dumps(rows)).replace("DATA_PASSES", json.dumps(passes))
assert "IMG:" not in s and "CODE:" not in s and "DATA_" not in s
open(os.path.join(here, "index.html"), "w").write(s)
print("index.html", len(s), "bytes")
