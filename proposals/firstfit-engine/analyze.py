"""Analyze the exhaustive firstFit measurements (tests/tmp/ff-*.json).

Each story's render lists every straightline spec with its score, the label
boxes and the overlapping pairs. The literal engine's pick is the oracle. Each
candidate engine is simulated on the same table and must make the same pick.

Usage: python3 analyze.py ff-perf.json [ff-short.json ...] > results.json
"""

import itertools
import json
import statistics
import sys

EPS = 1e-6


def lex_less(a, b):
    for x, y in zip(a, b):
        if x != y:
            return x < y
    return False


def load(paths):
    stories = []
    for p in paths:
        for s in json.load(open(p)):
            for r in s["renders"]:
                stories.append((s["path"], r))
    return stories


class Table:
    """The straightline specs of one render, keyed by their taken tuple."""

    def __init__(self, r):
        self.tries = r["tries"]
        self.by = {tuple(t["taken"]): t for t in self.tries}
        self.order = [tuple(t["taken"]) for t in self.tries]
        self.literal_taken = tuple(r["literalTaken"])
        self.literal_tries = r["literalTries"]
        self.literal_passed = r["literalPassed"]
        self.k = max(len(t) for t in self.order)

    def conflicts(self, key):
        """A try's conflicts: its overlapping pairs and an overflow, if any."""
        t = self.by[key]
        out = {("pair",) + tuple(sorted(p)) for p in t["pairs"]}
        if t["score"][0] > EPS:
            out.add(("overflow",))
        return out

    def literal(self):
        best = None
        for i, key in enumerate(self.order):
            t = self.by[key]
            if t["passes"]:
                return key, i + 1
            if best is None or lex_less(t["score"], best[1]):
                best = (key, t["score"])
        return best[0], len(self.order)


def present_fn(table, conflict, D):
    """Whether `conflict`'s presence is a function of the choices in D, over
    every straightline spec that meets all of D."""
    seen = {}
    for key in table.order:
        if any(i >= len(key) for i in D):
            continue
        sig = tuple(key[i] for i in D)
        has = conflict in table.conflicts(key)
        if seen.setdefault(sig, has) != has:
            return False
    return True


def oracle_deps(table):
    """For every conflict seen, the smallest set D (by size, then earliest)
    of choices its presence is a function of. An upper bound on what perfect
    dependency tracking could know."""
    deps = {}
    allc = set()
    for key in table.order:
        allc |= table.conflicts(key)
    for c in allc:
        for size in range(0, table.k + 1):
            found = None
            for D in itertools.combinations(range(table.k), size):
                if present_fn(table, c, D):
                    found = D
                    break
            if found is not None:
                deps[c] = found
                break
    return deps


def geom_deps(table):
    """For every label, the choices whose change (all else equal) ever moves
    or resizes its box, or makes it appear or vanish. What tracking the
    geometry (not the check) would know."""
    labels = set()
    for t in table.tries:
        labels |= set(t["labels"])
    dep = {l: set() for l in labels}
    for a in table.order:
        for b in table.order:
            if len(a) != len(b):
                diff = [i for i in range(min(len(a), len(b))) if a[i] != b[i]]
                if len(diff) != 1:
                    continue
            else:
                diff = [i for i in range(len(a)) if a[i] != b[i]]
                if len(diff) != 1:
                    continue
            i = diff[0]
            la, lb = table.by[a]["labels"], table.by[b]["labels"]
            for l in labels:
                if la.get(l) != lb.get(l):
                    dep[l].add(i)
    return dep


def skip_run(table, deps_of):
    """First fit with conflict-directed skipping: a failed try records each
    of its conflicts with the values of the choices that conflict depends
    on (a nogood); a later spec that matches a nogood is skipped. When
    nothing passes, every skipped spec must still be laid out to find the
    least score."""
    nogoods = []
    laid = 0
    for key in table.order:
        if any(
            all(i < len(key) and key[i] == v for i, v in ng) for ng in nogoods
        ):
            continue
        laid += 1
        t = table.by[key]
        if t["passes"]:
            return key, laid
        for c in table.conflicts(key):
            D = deps_of(c, key)
            if D is None:
                continue
            nogoods.append(tuple((i, key[i]) for i in D if i < len(key)))
    # Nothing passed: the least score needs every spec.
    return table.literal()[0], len(table.order)


def sequential_run(table, owned):
    """Settle the choices one at a time, in the order met (main's "auto"
    before #1488): choice i takes its first alternative at which no
    conflict among labels it owns remains, with later choices at their
    first alternative; when none clears, the one with the fewest such
    conflicts."""
    prefix = []
    laid = set()
    for i in range(table.k):
        cands = sorted(
            {key[i] for key in table.order if len(key) > i and list(key[:i]) == prefix}
        )
        if not cands:
            break
        best = None
        for a in cands:
            key = next(
                k for k in table.order if len(k) > i and list(k[: i + 1]) == prefix + [a]
                and all(x == 0 for x in k[i + 1 :])
            )
            laid.add(key)
            own = owned.get(i, set())
            bad = [
                c for c in table.conflicts(key)
                if (c[0] == "pair" and c[1] in own and c[2] in own)
                or (c[0] == "overflow" and i in owned.get("overflow", set()))
            ]
            if not bad:
                best = (a, 0)
                break
            if best is None or len(bad) < best[1]:
                best = (a, len(bad))
        prefix.append(best[0])
        if len(prefix) == table.k:
            break
    final = next(k for k in table.order if list(k) == prefix[: len(k)])
    laid.add(final)
    return final, len(laid)


def relaxed_run(table, own, kinds, lazy=False):
    """First fit with a relaxed probe (the recommended design). Before
    descending into a prefix, lay out a probe in which every undecided
    category row is hidden and every undecided continuous row is ignored
    by the check (it is tried at each of its angles, and the probe fails
    only if it fails at all of them). If the probe fails, every spec with
    that prefix fails too, by the room law, and the subtree is skipped.
    Every probe is itself a straightline spec here, so a spec is laid out
    once however often it is probed. When nothing passes, a skipped
    subtree is opened again unless its probe's score already loses to the
    best spec found."""
    laid = {}

    def lay(key):
        laid[key] = table.by[key]
        return laid[key]

    k = table.k
    counts = table.tries[0]["counts"]

    def probe(prefix):
        und = range(len(prefix), k)
        ignored = set()
        for j in und:
            if kinds[j] == "continuous":
                ignored |= own.get(j, set())
        ranges = [
            [3] if kinds[j] == "ordinal" else list(range(counts[j])) for j in und
        ]
        fails_all = True
        bound = None
        for rest in itertools.product(*ranges):
            t = lay(tuple(prefix) + rest)
            pairs = [
                q for q in t["pairs"] if q[0] not in ignored and q[1] not in ignored
            ]
            ovf = t["score"][0]
            if ovf <= EPS and not pairs:
                fails_all = False
            b = [ovf, t["score"][1] if not ignored else 0, len(pairs)]
            bound = b if bound is None else [min(x, y) for x, y in zip(bound, b)]
        return fails_all, bound

    pruned = []
    probed = {}

    if lazy:
        found = None
        for key in table.order:
            if any(list(key[: len(p)]) == p for p, _ in pruned):
                continue
            t = lay(key)
            if t["passes"]:
                found = key
                break
            # A failure: skip the largest subtree around it whose probe
            # fails, trying the shortest prefix first.
            for L in range(1, k):
                p = list(key[:L])
                if tuple(p) not in probed:
                    probed[tuple(p)] = probe(p)
                fails, bound = probed[tuple(p)]
                if fails:
                    pruned.append((p, bound))
                    break
        if found is not None:
            return found, len(laid)

    def search(prefix):
        if len(prefix) == k:
            t = lay(tuple(prefix))
            return tuple(prefix) if t["passes"] else None
        for a in range(counts[len(prefix)]):
            p = prefix + [a]
            if len(p) < k:
                fails, bound = probe(p)
                if fails:
                    pruned.append((p, bound))
                    continue
            r = search(p)
            if r is not None:
                return r
        return None

    if not lazy:
        found = search([])
        if found is not None:
            return found, len(laid)
    # Nothing passed: the least score, the earlier on a tie.
    def best_of():
        best = None
        for key in table.order:
            if key in laid and (best is None or lex_less(laid[key]["score"], best[1])):
                best = (key, laid[key]["score"])
        return best

    for p, bound in pruned:
        best = best_of()
        first = next(i for i, key in enumerate(table.order) if list(key[: len(p)]) == p)
        bi = table.order.index(best[0])
        if lex_less(best[1], bound) or (best[1] == bound and bi < first):
            continue
        for key in table.order:
            if list(key[: len(p)]) == p:
                lay(key)
    return best_of()[0], len(laid)


def owned_labels(table, gdeps):
    """Labels a choice owns: their box SIZE (so their angle or text) or
    their presence changes with it."""
    own = {}
    for a in table.order:
        for b in table.order:
            if len(a) != len(b):
                continue
            diff = [i for i in range(len(a)) if a[i] != b[i]]
            if len(diff) != 1:
                continue
            i = diff[0]
            la, lb = table.by[a]["labels"], table.by[b]["labels"]
            for l in set(la) | set(lb):
                ba, bb = la.get(l), lb.get(l)
                if ba is None or bb is None:
                    own.setdefault(i, set()).add(l)
                    continue
                sa = (ba[2] - ba[0], ba[3] - ba[1])
                sb = (bb[2] - bb[0], bb[3] - bb[1])
                # Boxes are rounded to 0.1 px, so sizes carry 0.2 px noise.
                if abs(sa[0] - sb[0]) > 0.5 or abs(sa[1] - sb[1]) > 0.5:
                    own.setdefault(i, set()).add(l)
            if bool(table.by[a]["overflow"]) != bool(table.by[b]["overflow"]):
                own.setdefault("overflow", set()).add(i)
    return own


def main():
    rows = []
    for path, r in load(sys.argv[1:]):
        T = Table(r)
        lit_key, lit_n = T.literal()
        assert lit_key == T.literal_taken, (path, lit_key, T.literal_taken)
        assert lit_n == T.literal_tries, (path, lit_n, T.literal_tries)
        rest = [t for t in T.tries[1:]] or T.tries
        one = statistics.median(t["runMs"] + t["scoreMs"] for t in rest)
        lit_ms = sum(t["runMs"] + t["scoreMs"] for t in T.tries[:lit_n])
        perf = {}
        for t in rest:
            for k, v in (t.get("perf") or {}).items():
                perf[k] = perf.get(k, 0) + v / len(rest)
            perf["build"] = perf.get("build", 0) + (t["buildMs"] or 0) / len(rest)
            perf["score"] = perf.get("score", 0) + t["scoreMs"] / len(rest)
        # Continuous axes seen in the first spec: a hypothetical tick choice
        # of 3 counts per axis multiplies the specs by 3 per axis.
        first = T.tries[0]["labels"]
        cont = set()
        for l in first:
            if l.startswith("axis"):
                row, text = l.split(":", 1)
                try:
                    float(text.split("#")[0].replace(",", ""))
                    cont.add(row.split(".")[0])
                except ValueError:
                    pass
        odeps = oracle_deps(T)
        gd = geom_deps(T)
        own = owned_labels(T, gd)

        def oracle(c, key):
            return odeps.get(c)

        def geom(c, key):
            if c[0] == "overflow":
                return None  # an overflow depends on everything
            return tuple(sorted(gd.get(c[1], set()) | gd.get(c[2], set())))

        sk_o = skip_run(T, oracle)
        sk_g = skip_run(T, geom)
        seq = sequential_run(T, own)
        auto = all(len(k) == T.k for k in T.order) and all(
            c in (3, 4) for c in T.tries[0]["counts"]
        ) and any(w in path for w in ("Auto", "Bin/", "Repeat"))
        if auto:
            kinds = ["ordinal" if c == 4 else "continuous" for c in T.tries[0]["counts"]]
            rel = relaxed_run(T, own, kinds)
            lz = relaxed_run(T, own, kinds, lazy=True)
            relaxed = {"tries": rel[1], "same": list(rel[0]) == list(lit_key),
                       "lazyTries": lz[1], "lazySame": list(lz[0]) == list(lit_key)}
        else:
            relaxed = {"tries": lit_n, "same": True, "lazyTries": lit_n,
                       "lazySame": True, "note": "no relaxation"}
        rows.append(
            {
                "story": path,
                "choices": T.k,
                "specs": len(T.order),
                "literalTries": lit_n,
                "passed": T.literal_passed,
                "pick": list(lit_key),
                "oneMs": round(one, 1),
                "literalMs": round(lit_ms, 1),
                "allMs": round(sum(t["runMs"] + t["scoreMs"] for t in T.tries), 1),
                "perf": {k: round(v, 2) for k, v in perf.items()},
                "continuousAxes": sorted(cont),
                "withTicks": len(T.order) * 3 ** len(cont),
                "skipOracle": {"tries": sk_o[1], "same": list(sk_o[0]) == list(lit_key)},
                "skipGeom": {"tries": sk_g[1], "same": list(sk_g[0]) == list(lit_key)},
                "relaxed": relaxed,
                "sequential": {"tries": seq[1], "pick": list(seq[0]), "same": list(seq[0]) == list(lit_key)},
                "oracleDeps": {" ".join(c[1:]) or c[0]: list(d) for c, d in odeps.items()},
                "geomDeps": {l: sorted(d) for l, d in gd.items()},
            }
        )
    json.dump(rows, sys.stdout, indent=1)


main()
