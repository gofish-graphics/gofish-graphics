"""Joins kp.jsonl with TeX's log into the data knuth-plass.mjs reads: python3 read-tex.py <dir> <tolerance>"""
import json, re, sys

folder, tolerance = sys.argv[1], int(sys.argv[2])
paras = [json.loads(line) for line in open(f"{folder}/kp.jsonl")]
logs = open(f"{folder}/knuth-plass.log").read().split("\nPARA ")[1:]
assert len(paras) == len(logs)
for p, log in zip(paras, logs):
    end = log.rfind("@\\par via")
    p["t"] = min(int(t) for t in re.findall(r"^@@\d+: line \d+\.\d-? t=(\d+)", log[end:], re.M))
    p["tolerance"] = tolerance
    p["forced"] = "b=*" in log  # no way to set it within the tolerance
    # TeX adds nothing for the last line when one candidate is left to end it
    p["lastFree"] = "d=*" in log[end:]
    assert not p.pop("bad")
for p in paras:
    print(json.dumps(p, separators=(",", ":")))
