// One scale shared by the whole layout. `build(scale)` describes the layout with its data-sized parts at that scale.
//
// Two solvers take turns:
//   choose: the scale is fixed, and the choice solver finds the cheapest layout that fits
//   scale:  the choices are fixed, and the largest scale at which that layout still fits is found (GoFish's own solve)
// Start with no scale at all. Each turn takes the cheapest layout, grows it until it no longer fits, and asks again just
// past that point. The layouts met on the way are all the ones worth having: each is the cheapest at its scale, and the
// largest at its cost.
//
// This needs two things: nothing may need less room at a larger scale, and the cost of a layout, overflow aside, may not
// depend on the scale. The first number of the cost is overflow.
import { decided, solve } from "./solver.mjs";
// `largest: true` returns only the last of them, and looks for it by halving, which is faster.
export function scales(build, room, cost, { largest, most = 1e6, stop } = {}) {
  const fits = (tree) => solve(tree, room, cost, stop, false, 1e-9);
  // a scale that fits and one that does not, `near` apart
  const edge = (ok, lo, near) => {
    let hi = Math.max(1e-3, lo * 1.01);
    while (hi < most && ok(hi)) {
      lo = hi;
      hi *= 2;
    }
    while (hi < most && hi - lo > near * hi) {
      const mid = (lo + hi) / 2;
      if (ok(mid)) lo = mid;
      else hi = mid;
    }
    return [lo, hi];
  };
  const steps = [];
  if (!fits(build(0))) return steps;
  for (let from = largest ? edge((k) => fits(build(k)), 0, 1e-3)[0] : 0; ; ) {
    const d = build(from),
      s = fits(d);
    if (!s) return steps;
    const at = (k) => fits(decided(d, s.m, build(k))),
      [lo, hi] = edge(at, from, 1e-12),
      cost = s.cost.slice(1),
      step = { scale: lo, cost, layout: at(lo).m, choices: decided(d, s.m) };
    // a larger scale at the same cost replaces the last step
    if (largest || steps.at(-1)?.cost.join() === cost.join()) steps.pop();
    steps.push(step);
    if (hi >= most) return steps; // no data-sized part
    from = hi * (1 + 1e-9);
  }
}
