"""Compare the literal engine and the row-local prototype on every story.

Usage: python3 proto.py ../../tests/tmp/proto-literal.json ../../tests/tmp/proto-local.json > proto.json
"""
import json
import sys

lit = {s["path"]: s["renders"] for s in json.load(open(sys.argv[1]))}
loc = {s["path"]: s["renders"] for s in json.load(open(sys.argv[2]))}


def tick_key(k):
    return k.startswith("ticks ")


out = {"stories": [], "thinned": []}
for path, rs in loc.items():
    lrs = lit.get(path, [])
    for i, r in enumerate(rs):
        keys = r["keys"]
        if not keys:
            continue
        user = [j for j, k in enumerate(keys) if not tick_key(k)]
        ticks = [j for j, k in enumerate(keys) if tick_key(k)]
        thinned = [keys[j] for j in ticks if r["taken"][j] != 0]
        if thinned:
            out["thinned"].append({"story": path, "render": i, "ticks": thinned,
                                   "steps": [r["taken"][j] for j in ticks if r["taken"][j] != 0]})
        l = lrs[i] if i < len(lrs) else None
        if l is None:
            out.setdefault("unmatched", []).append(path)
            continue
        if not user:
            out.setdefault("tickOnly", []).append({
                "story": path, "local": r["tries"], "repeats": r["repeats"],
                "literal": None if l is None else l["literalTries"],
                "same": None if l is None else r["taken"] == l["literalTaken"],
                "missed": sum(len(e.get("missed", [])) for e in r["log"])})
            continue
        missed = sum(len(e.get("missed", [])) for e in r["log"])
        out["stories"].append({
            "story": path, "render": i, "keys": [keys[j] for j in user],
            "local": r["tries"], "repeats": r["repeats"], "passed": r["passed"],
            "literal": None if l is None else l["literalTries"],
            "literalPassed": None if l is None else l["literalPassed"],
            "same": None if l is None else r["taken"] == l["literalTaken"],
            "localPick": [r["taken"][j] for j in user],
            "literalPick": None if l is None else [l["literalTaken"][j] for j in user],
            "tickPick": [r["taken"][j] for j in ticks],
            "missed": missed, "ms": round(r["totalMs"], 1),
            "literalMs": None if l is None else round(l["totalMs"], 1),
        })
json.dump(out, sys.stdout, indent=1)
