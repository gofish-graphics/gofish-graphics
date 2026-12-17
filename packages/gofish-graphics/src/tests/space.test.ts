/**
 * Underlying-space fold semantics that the 5-kind → 3-kind collapse (#586) must
 * preserve. These pin the distinction the two-state `origin: number | null`
 * first cut lost — a baseline magnitude ("free") is NOT a data axis anchored at
 * 0 (`origin: 0`) — so a future re-collapse that overloads `origin === 0` fails
 * here instead of silently corrupting units / over-nicing. Run via `tsx`.
 */
import {
  UNDEFINED,
  ORDINAL,
  anchorAt,
  continuousInterval,
  type CONTINUOUS_TYPE,
  type UnderlyingSpace,
  CONTINUOUS,
  originIs,
  DEFAULT_AXIS_TICKS,
  crossSectionOf,
  withProfile,
  magnitude,
  pointOrMagnitude,
  glyphAxis,
  hasVector,
} from "../ast/underlyingSpace";
import { chart, line, ribbon } from "../lib";
import { linear } from "../families/curve";
import * as F from "../ast/fun";
import { Extent, impliedExtent, niceScope } from "../ast/extent";
import { ScopeRegistry, seatInScope } from "../ast/solver/scopes";
import { pxOf } from "../ast/domain";
import { debugUnderlyingSpaceTree, GoFishNode } from "../ast/_node";
import { PIXEL, RADIAN, sameUnitVar, type UnitVar } from "../ast/measure";
import { PIXEL_COORDINATES } from "../ast/coordinateTransforms/coord";
import { valueUnits } from "../ast/underlyingSpace";
import { DatumValueImpl } from "../ast/data";
import {
  resolveAlignmentSpace,
  unionChildExtents,
  unionChildSpaces,
} from "../ast/graphicalOperators/alignment";
import * as Pwl from "../ast/solver/pwl";
import { interval } from "../util/interval";
import {
  chainFold,
  distributeSpaceFold,
  wiggleZero,
} from "../ast/constraints/distribute";
import { nestedExtent, nestedSpace } from "../ast/constraints/nest";
import { positionNode } from "../ast/graphicalOperators/positionNode";
import { value } from "../ast/data";
import { declared } from "./testHelpers";
import { resolveLayerBaseSpaces } from "../ast/constraints/compose";

/** A polar space's coordinates, as `Coord.polar()` declares them. */
const POLAR_COORDINATES = [
  { name: "theta", unit: RADIAN },
  { name: "r", unit: PIXEL },
];

let passed = 0;
let failed = 0;
function ok(name: string, cond: boolean, detail?: string): void {
  if (cond) {
    passed++;
    console.log(`  ok  ${name}`);
  } else {
    failed++;
    console.error(`  FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
}
const onY = (s: UnderlyingSpace): [UnderlyingSpace, UnderlyingSpace] => [
  UNDEFINED,
  s,
];
const throws = (fn: () => unknown): string | null => {
  try {
    fn();
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
};

console.log("# space: baseline magnitude vs data axis anchored at 0");
{
  // Two anchored data axes, both with data-min 0 (POSITION([0, X])), in DIFFERENT
  // units. Overlaying foreign units onto one axis must be REFUSED — this is the
  // marginal-histogram unit guard. (Two-state's `every(origin === 0)` wrongly
  // took these for magnitudes and silently forgot the clash.)
  const dollars0 = CONTINUOUS(interval(0, 100), "pinned", declared("dollars"));
  const units0 = CONTINUOUS(interval(0, 50), "pinned", declared("units"));
  const msg = throws(() => unionChildSpaces([onY(dollars0), onY(units0)], 1));
  ok(
    "overlay of two origin-0 data axes with clashing units THROWS",
    msg !== null && /different units/.test(msg),
    msg ?? "did not throw"
  );

  // Two baseline magnitudes in different fields on one axis are the same type
  // error: the measure policy does not depend on the origin.
  const dollarsMag = CONTINUOUS(interval(0, 100), "free", declared("dollars"));
  const unitsMag = CONTINUOUS(interval(0, 50), "free", declared("units"));
  let composed: UnderlyingSpace | undefined;
  const magMsg = throws(() => {
    composed = unionChildSpaces([onY(dollarsMag), onY(unitsMag)], 1);
  });
  ok(
    "overlay of two baseline magnitudes with clashing units THROWS too",
    magMsg !== null && /different units/.test(magMsg),
    magMsg ?? "did not throw"
  );
  ok("...and nothing was composed", composed === undefined);
}

console.log("# space: the three origin states are distinct");
{
  const mag = CONTINUOUS(interval(0, 10), "free"); // "free"
  const atZero = CONTINUOUS(interval(0, 10), "pinned"); // pinned, data-min 0
  ok("a baseline magnitude is NOT a POSITION", !originIs(mag, "pinned"));
  ok("a data axis anchored at 0 IS a POSITION", originIs(atZero, "pinned"));
  ok(
    "a data axis anchored at 0 is NOT a baseline magnitude",
    !originIs(atZero, "free")
  );
}

console.log("# space: pinning is a shift of the interval");
{
  // Pinning a free extent shifts its data interval and pins its origin.
  const free = CONTINUOUS(interval(0, 10), "free") as CONTINUOUS_TYPE;
  const anchored = anchorAt(free, 1955);
  ok("anchorAt(free, 1955) pins the origin", anchored.origin === "pinned");
  ok(
    "anchorAt domain is the free interval shifted to the anchor",
    JSON.stringify(continuousInterval(anchored)) ===
      JSON.stringify(interval(1955, 1965))
  );

  // One interval shape for all three origin states.
  const cases: [string, CONTINUOUS_TYPE, unknown][] = [
    ["free [0, 10]", CONTINUOUS(interval(0, 10), "free"), interval(0, 10)],
    ["pinned [5, 9]", CONTINUOUS(interval(5, 9), "pinned"), interval(5, 9)],
    ["none [0, 7]", CONTINUOUS(interval(0, 7), "none"), interval(0, 7)],
  ];
  for (const [label, sp, expectedInterval] of cases) {
    ok(
      `${label} carries the expected data interval`,
      JSON.stringify(sp.dataInterval) === JSON.stringify(expectedInterval)
    );
  }
}

console.log("# space: an empty-ORDINAL sibling vetoes SIZE self-scaling");
{
  // A SIZE (sized bar) overlaid with an empty ORDINAL([]) — the latter is what
  // an unresolved `ref()` contributes. The empty ORDINAL is NOT a magnitude, so
  // the overlay is NOT a pure-magnitude self-scaling region: it must stay
  // unanchored (DIFFERENCE, no baseline → not self-scaled), exactly as before
  // the 3-kind collapse. Filtering to CONTINUOUS-only would silently drop the
  // ORDINAL and wrongly self-scale.
  const sized = CONTINUOUS(interval(0, 40), "free");
  const composed = unionChildSpaces([onY(sized), onY(ORDINAL([]))], 1);
  ok(
    "SIZE + empty-ORDINAL overlay is a DIFFERENCE (unanchored), not a free magnitude",
    originIs(composed, "none") && !originIs(composed, "free")
  );
  // Sanity: SIZE alone (or with an UNDEFINED sibling) DOES stay a free magnitude.
  const magOnly = unionChildSpaces([onY(sized), onY(UNDEFINED)], 1);
  ok(
    "SIZE + UNDEFINED overlay stays a free baseline magnitude",
    originIs(magOnly, "free")
  );
}

console.log("# space: a free extent keeps its ascent and descent (#773)");
{
  // A group of signed bars (values 30 and −20): the overlay keeps each side of
  // the baseline. The type carries the data extent; the claim carries the
  // σ-affine sides, pixel intercepts intact.
  const up = CONTINUOUS(interval(0, 30), "free");
  const down = CONTINUOUS(interval(-20, 0), "free");
  const upClaim = Extent(Pwl.affine(30, 4));
  const downClaim = Extent(Pwl.ZERO, Pwl.affine(20, 6));
  const u = unionChildSpaces([onY(up), onY(down)], 1) as CONTINUOUS_TYPE;
  ok("signed overlay stays a free baseline magnitude", originIs(u, "free"));
  ok(
    "the data interval spans both sides of the baseline",
    JSON.stringify(u.dataInterval) === JSON.stringify(interval(-20, 30))
  );
  const claim = unionChildExtents(
    [
      [undefined, upClaim],
      [undefined, downClaim],
    ],
    [
      [UNDEFINED, up],
      [UNDEFINED, down],
    ],
    1,
    u
  )!;
  ok(
    "the claim's ascent is the max of the ascents, descent the max of the descents",
    Pwl.at(claim.ascent, 2) === 64 && Pwl.at(claim.descent, 2) === 46
  );
  ok("the claim's width is ascent + descent", Pwl.at(claim.width, 2) === 110);
  const span = CONTINUOUS(interval(0, -20), "free") as CONTINUOUS_TYPE;
  ok(
    "baselineSpan of a negative length is all descent",
    JSON.stringify(span.dataInterval) === JSON.stringify(interval(-20, 0))
  );
  ok(
    "anchorAt puts the baseline at the coordinate",
    JSON.stringify(continuousInterval(anchorAt(u, 100))) ===
      JSON.stringify(interval(80, 130))
  );
}

console.log("# space: a type implies a claim with no pixel overhead");
{
  const implied = impliedExtent(CONTINUOUS(interval(0, -20), "free"))!;
  ok(
    "a free type's implied claim is its data sides times σ",
    Pwl.at(implied.ascent, 3) === 0 && Pwl.at(implied.descent, 3) === 60
  );
  ok(
    "a pinned type's implied claim is its data width times σ",
    Pwl.at(impliedExtent(CONTINUOUS(interval(5, 9), "pinned"))!.width, 2) === 8
  );
  ok(
    "an ordinal type implies no claim",
    impliedExtent(ORDINAL(["a"])) === undefined
  );
}

console.log("# space: a type hook cannot read a claim");
{
  const layout = () => ({
    intrinsicDims: [{}, {}],
    transform: { translate: [undefined, undefined] },
  });
  const leaf = new GoFishNode(
    {
      type: "leaf",
      resolveUnderlyingSpace: () => [
        CONTINUOUS(interval(0, 5), "free"),
        UNDEFINED,
      ],
      layout,
    },
    []
  );
  const cheat = new GoFishNode(
    {
      type: "cheat",
      resolveUnderlyingSpace: (_spaces, childNodes) => {
        (childNodes[0] as GoFishNode).resolveExtent();
        return [UNDEFINED, UNDEFINED];
      },
      layout,
    },
    [leaf]
  );
  const msg = throws(() => cheat.resolveUnderlyingSpace());
  ok(
    "reading a claim during type inference throws",
    msg !== null && /during type inference/.test(msg),
    msg ?? "did not throw"
  );
  ok(
    "the claim walk runs after the types",
    Pwl.at(leaf.resolveExtent()[0]!.width, 2) === 10
  );
}

console.log("# space: position moves a claim with its data");
{
  // position({ y: 10 }, rect({ h: −20 })) is pinned over [−10, 10]. Every
  // claim is measured from data 0, so its claim moves with it: 10σ on each
  // side, 20σ in all. Overlaid with a pinned point at 5 it still claims 20σ
  // (it once passed the free claim through unchanged, read as 35σ).
  const bar = new GoFishNode(
    {
      type: "bar",
      resolveUnderlyingSpace: () => [
        UNDEFINED,
        CONTINUOUS(interval(-20, 0), "free"),
      ],
      layout: () => ({
        intrinsicDims: [{}, {}],
        transform: { translate: [undefined, undefined] },
      }),
    },
    []
  );
  const placed = positionNode({ y: value(10) }, [bar]);
  // Standalone, with no render session: the walk's root owns its units.
  const [, space] = placed.resolveUnderlyingSpace();
  const [, claim] = placed.resolveExtent();
  ok(
    "the claim reaches 10σ above and below data 0",
    JSON.stringify((space as CONTINUOUS_TYPE).dataInterval) ===
      JSON.stringify(interval(-10, 10)) &&
      Pwl.at(claim!.ascent, 1) === 10 &&
      Pwl.at(claim!.descent, 1) === 10
  );
  const point = CONTINUOUS(interval(5, 5), "pinned");
  const overlay = unionChildSpaces([onY(space), onY(point)], 1);
  const overlayClaim = unionChildExtents(
    [
      [undefined, claim],
      [undefined, impliedExtent(point)],
    ],
    [onY(space), onY(point)],
    1,
    overlay
  )!;
  ok(
    "overlaid with a pinned point at 5 it claims 20σ",
    Pwl.at(overlayClaim.width, 1) === 20,
    `${Pwl.at(overlayClaim.width, 1)}`
  );
}

console.log("# space: an axis is named by the innermost coordinate space");
{
  const layout = () => ({
    intrinsicDims: [{}, {}],
    transform: { translate: [undefined, undefined] },
  });
  const leaf = new GoFishNode({ type: "leaf", layout }, []);
  const linear = new GoFishNode({ type: "coord", layout }, [leaf]);
  linear._space = { type: "linear", coordinates: PIXEL_COORDINATES };
  const polar = new GoFishNode({ type: "coord", layout }, [linear]);
  polar._space = { type: "polar", coordinates: POLAR_COORDINATES };
  ok(
    "inside polar, the axes are theta and r",
    linear.parent === polar &&
      polar.axisName(0) === "theta" &&
      polar.axisName(1) === "r"
  );
  ok(
    "a space that declares no names inside polar leaves x and y",
    leaf.axisName(0) === "x" && leaf.axisName(1) === "y",
    `${leaf.axisName(0)}, ${leaf.axisName(1)}`
  );
}

console.log("# space: one seating rule");
{
  const frame = { sigma: 2, originPx: 30 };
  const pinned = seatInScope(frame, CONTINUOUS(interval(5, 9), "pinned"));
  const free = seatInScope(frame, CONTINUOUS(interval(0, 9), "free"));
  const none = seatInScope(frame, CONTINUOUS(interval(0, 9), "none"));
  const ordinal = seatInScope(
    { sigma: 2, originPx: undefined, startPx: 0 },
    CONTINUOUS(interval(0, 9), "free")
  );
  ok(
    "a pinned child sits at 0 and shares the frame",
    pinned.seat.px === 0 &&
      pinned.seat.anchor === "baseline" &&
      pinned.childMap === frame
  );
  ok(
    "a free child sits at the pixel of data 0, in a frame of its own",
    free.seat.px === 30 &&
      free.seat.anchor === "baseline" &&
      free.childMap?.sigma === 2 &&
      free.childMap?.originPx === 0
  );
  ok(
    "a child with no data 0 sits at 0 with no frame",
    none.seat.px === 0 && none.childMap === undefined
  );
  ok(
    "a scope with no data 0 seats its content's box at its start edge",
    ordinal.seat.px === 0 &&
      ordinal.seat.anchor === "min" &&
      ordinal.childMap === undefined
  );
}

console.log(
  "# space: equal measure makes the box its content's size on the axis that did not bind"
);
{
  // x and y share a declared unit, so both take the binding σ (x's, 100).
  // At that σ y's content is 200 px of its 300 px box: its box becomes
  // 200 px, with no leftover, and the scope seats its content's box (it has
  // no data 0) at the start edge. x, which binds, keeps its 400 px.
  const scopes = new ScopeRegistry();
  const u = declared("plane");
  const x = CONTINUOUS(interval(0, 4), "pinned", u);
  const y = CONTINUOUS(interval(0, 2), "none", u);
  const [ex, ey] = scopes.equalizeMeasure("t", [
    { space: x, claim: impliedExtent(x)!, box: 400, sigma: 100 },
    { space: y, claim: impliedExtent(y)!, box: 300, sigma: 150 },
  ])!;
  const seat = seatInScope(ey.solution, y).seat;
  ok(
    "the axis that did not bind has its content's box at the shared σ",
    ey.solution.sigma === 100 && ey.box === 200 && ex.box === 400,
    `${ex.box}, ${ey.box}`
  );
  ok(
    "the content's box starts at the start edge",
    seat.px === 0 && seat.anchor === "min",
    JSON.stringify(seat)
  );
}

console.log("# space: a one-value axis does not bind equal measure");
{
  // Points along x at one y, in one declared unit. y has no data width, so
  // solveScope gives it σ = 0 and its value the middle of its box. Equal
  // measure keeps x's σ, hands it to y, and keeps y's value at the middle.
  const scopes = new ScopeRegistry();
  const meta = { kind: "root" as const, rootKey: "t", axis: 1 as const };
  const u = declared("plane");
  const x = CONTINUOUS(interval(0, 10), "pinned", u);
  const y = CONTINUOUS(interval(5, 5), "pinned", u);
  // A circle of radius 3 at y = 5, measured from data 0.
  const yClaim = Extent(Pwl.affine(5, 3), Pwl.affine(-5, 3));
  const ySolved = scopes.solveScope(meta, y, yClaim, 200)!;
  const [ex, ey] = scopes.equalizeMeasure("t", [
    { space: x, claim: impliedExtent(x)!, box: 300, sigma: 30 },
    { space: y, claim: yClaim, box: 200, sigma: ySolved.sigma },
  ])!;
  ok(
    "the axis with a data width keeps its σ, and the one-value axis takes it",
    ySolved.sigma === 0 && ex.solution.sigma === 30 && ey.solution.sigma === 30,
    `${ex.solution.sigma}, ${ey.solution.sigma}`
  );
  ok(
    "the one-value axis keeps its box",
    ey.box === 200,
    String(ey.box)
  );
  ok(
    "the one value stays at the middle of its box",
    Math.abs(pxOf({ sigma: 30, originPx: ey.solution.originPx! }, 5) - 100) <
      1e-9,
    String(ey.solution.originPx)
  );
  ok(
    "two one-value axes leave both scopes as solved",
    scopes.equalizeMeasure("t", [
      { space: y, claim: yClaim, box: 300, sigma: 0 },
      { space: y, claim: yClaim, box: 200, sigma: 0 },
    ]) === undefined
  );
}

console.log(
  "# space: fit takes the one rule for a claim in its slot (Pwl.fill)"
);
{
  const scopes = new ScopeRegistry();
  const meta = { kind: "root" as const, rootKey: "t", axis: 1 as const };
  const space = CONTINUOUS(interval(0, 10), "none");
  // No session: a fit that warned would find nowhere to put it, so a node
  // with none stands in.
  const node = {
    tryGetRenderSession: () => undefined,
  } as unknown as GoFishNode;
  const fitIn = (claim: Pwl.Value, px: number, limit: boolean) =>
    scopes.fit(meta, node, space, Extent(claim), { px, limit })!;
  // 100.3 px of fixed parts in 100 px: they fill the slot up to rounding,
  // so σ = 0 and the box is the slot, not σ = 10 and 200.3 px.
  const band = fitIn(Pwl.affine(10, 100.3), 100, true);
  ok(
    "fixed parts past the slot by less than rounding take σ = 0",
    band.scope?.sigma === 0 && band.box === 100,
    JSON.stringify(band)
  );
  // Past the slot by more than rounding: what grows fills the slot alone,
  // and the box holds the claim at that σ. (In a limit the fit also warns,
  // which needs a laid-out node: the render tests in lengths.test.ts.)
  const over = fitIn(Pwl.affine(10, 30), 20, false);
  ok(
    "fixed parts past the slot take the σ of what grows, and the box holds it",
    over.scope?.sigma === 2 && over.box === 50,
    JSON.stringify(over)
  );
  const fits = fitIn(Pwl.affine(10, 30), 100, true);
  ok(
    "a claim that fits its slot solves there, and its box is the slot",
    fits.scope?.sigma === 7 && fits.box === 100,
    JSON.stringify(fits)
  );
}

console.log(
  "# space: solveScope centers a one-value domain despite float noise"
);
{
  // #1176 comment 2: a slope of ~1e-15 used to solve σ ≈ 1e16.
  const scopes = new ScopeRegistry();
  const meta = { kind: "root" as const, rootKey: "t", axis: 1 as const };
  const y = CONTINUOUS(
    interval(16.000000000000004, 16.000000000000004),
    "pinned"
  );
  const claim = Extent(Pwl.affine(16.000000000000004, 3), Pwl.affine(-16, 3));
  const solved = scopes.solveScope(meta, y, claim, 200);
  ok(
    "σ is 0 and the value sits at the middle of the box",
    solved?.sigma === 0 &&
      solved.originPx !== undefined &&
      Math.abs(solved.originPx - 100) < 1e-9,
    JSON.stringify(solved)
  );
}

console.log("# space: a scope solves σ from its claim, and the pixel of 0");
{
  const scopes = new ScopeRegistry();
  const meta = { kind: "root" as const, rootKey: "t", axis: 0 as const };
  const pinned = CONTINUOUS(interval(10, 147), "pinned");
  // No overhead: the domain fills the box, as before.
  const plain = scopes.solveScope(meta, pinned, impliedExtent(pinned), 400)!;
  ok(
    "with no overhead the domain fills the box",
    Math.abs(plain.sigma - 400 / 137) < 1e-12 &&
      Math.abs(plain.originPx! + 10 * plain.sigma) < 1e-9
  );
  // 100 px of spacing in the claim keeps its pixels. The claim is measured
  // from data 0: the domain's low edge lies 10σ above it.
  const spaced = scopes.solveScope(
    meta,
    pinned,
    Extent(Pwl.affine(147, 100), Pwl.affine(-10, 0)),
    400
  )!;
  const map = { sigma: spaced.sigma, originPx: spaced.originPx! };
  ok(
    "pixel overhead takes its pixels; the data gets the rest",
    Math.abs(spaced.sigma - 300 / 137) < 1e-12 &&
      Math.abs(pxOf(map, 147) - 300) < 1e-9
  );
  // A free scope's data 0 sits its descent claim (overhead included) above
  // the box's low edge.
  const free = scopes.solveScope(
    meta,
    CONTINUOUS(interval(-20, 30), "free"),
    Extent(Pwl.affine(30, 0), Pwl.affine(20, 5)),
    105
  )!;
  ok(
    "a free scope seats data 0 at its descent claim",
    free.sigma === 2 && free.originPx === 45
  );
  // An origin-less scope has a slope and no pixel of 0.
  const none = scopes.solveScope(
    meta,
    CONTINUOUS(interval(0, 50), "none"),
    impliedExtent(CONTINUOUS(interval(0, 50), "none")),
    100
  )!;
  ok(
    "an origin-less scope has σ and no originPx",
    none.sigma === 2 && none.originPx === undefined
  );
  // A one-value domain (#1107): no σ fits it, so its value maps to the
  // middle of the box. A circle of radius 3 at data 5 claims 3 px on each
  // side of its value, measured from data 0 at σ = 0.
  const one = scopes.solveScope(
    meta,
    CONTINUOUS(interval(5, 5), "pinned"),
    Extent(Pwl.affine(5, 3), Pwl.affine(-5, 3)),
    400
  )!;
  ok(
    "a one-value domain maps its value to the middle of the box",
    one.sigma === 0 &&
      pxOf({ sigma: one.sigma, originPx: one.originPx! }, 5) === 200
  );
  // Nicing widens the claim to hold the niced domain: a claim is the hull
  // of what the content draws, so each side reaches the farther of the
  // claim and the domain's end. Content drawing 6 px past its top datum
  // (a mark's size at it) needs those pixels while the niced top is closer
  // than 6 px (σ = 2), and nothing more once it is farther (σ = 10).
  const [niced, nicedClaim] = niceScope(
    CONTINUOUS(interval(-3, 44), "pinned"),
    Extent(Pwl.affine(44, 6), Pwl.affine(3, 0)),
    DEFAULT_AXIS_TICKS
  );
  ok(
    "nicing widens the claim to the hull of the claim and the niced domain",
    JSON.stringify(continuousInterval(niced!)) ===
      JSON.stringify(interval(-5, 45)) &&
      Pwl.at(nicedClaim!.width, 2) === 2 * 44 + 6 + 2 * 5 &&
      Pwl.at(nicedClaim!.width, 10) === 10 * 50
  );
  // A pinned child's claim reaches the union whole.
  const u = unionChildExtents(
    [[Extent(Pwl.affine(10, 25)), undefined]],
    [[CONTINUOUS(interval(2, 12), "pinned"), UNDEFINED]],
    0,
    CONTINUOUS(interval(2, 12), "pinned")
  )!;
  ok(
    "a pinned child spans its data min then its whole claim",
    Pwl.at(u.width, 1) === 10 + 25
  );
}

console.log(
  "# space: the type walk's root owns its units, and layout reads them"
);
{
  // An unknown unit "lo" read in the type hook and again in the layout
  // hook, of a node with no render session: both reads are one variable.
  const lo = () => valueUnits(new DatumValueImpl(1, { name: "lo" }))!.unit!;
  let inType: UnitVar | undefined;
  let inLayout: UnitVar | undefined;
  const leaf = new GoFishNode(
    {
      type: "leaf",
      resolveUnderlyingSpace: () => {
        inType = lo();
        return [UNDEFINED, UNDEFINED];
      },
      layout: () => {
        inLayout = lo();
        return {
          intrinsicDims: [{}, {}],
          transform: { translate: [undefined, undefined] },
        };
      },
    },
    []
  );
  const root = new GoFishNode(
    {
      type: "root",
      resolveUnderlyingSpace: () => [UNDEFINED, UNDEFINED],
      layout: (size, scales, children) => {
        children[0].layout(size, scales);
        return {
          intrinsicDims: [{}, {}],
          transform: { translate: [undefined, undefined] },
        };
      },
    },
    [leaf]
  );
  const standalone = throws(() => {
    root.resolveUnderlyingSpace();
    root.layout([100, 100], [undefined, undefined]);
  });
  ok(
    "a standalone walk and layout need no session",
    standalone === null,
    standalone ?? ""
  );
  ok(
    "layout reads the type walk's unit variables",
    inType !== undefined &&
      inLayout !== undefined &&
      sameUnitVar(inType, inLayout)
  );
  const log = console.log;
  const group = console.group;
  console.log = console.group = () => {};
  const dump = throws(() => debugUnderlyingSpaceTree(root));
  console.log = log;
  console.group = group;
  ok("the debug dump of a standalone node works", dump === null, dump ?? "");
}

console.log("# space: a measure clash says what to do");
{
  const gross = throws(() =>
    unionChildSpaces(
      [
        onY(
          CONTINUOUS(
            interval(0, 10),
            "free",
            declared("Worldwide Gross", "USD")
          )
        ),
        onY(CONTINUOUS(interval(0, 5), "free", declared("Revenue", "EUR"))),
      ],
      1
    )
  );
  ok(
    "the message names the axis, both units and their columns, and the composition",
    gross !== null &&
      gross.startsWith(
        'The y axis combines two different units, "USD" ("Worldwide Gross") ' +
          'and "EUR" ("Revenue") (where marks are drawn on top of each ' +
          "other). One axis can show only one unit."
      ),
    gross ?? "did not throw"
  );
  ok(
    "and suggests one declared unit or a chart placed apart",
    gross !== null &&
      gross.includes('values: { "Worldwide Gross": "EUR" }') &&
      gross.includes("place one chart apart from the other")
  );
  // A node names the axis from where it sits: inside a polar coord, the y
  // axis is `r`.
  const layout = () => ({
    intrinsicDims: [{}, {}],
    transform: { translate: [undefined, undefined] },
  });
  const leaf = (m: string) =>
    new GoFishNode(
      {
        type: "leaf",
        resolveUnderlyingSpace: () => [
          UNDEFINED,
          CONTINUOUS(interval(0, 1), "free", declared(m)),
        ],
        layout,
      },
      []
    );
  const overlayNode = new GoFishNode(
    {
      type: "overlay",
      resolveUnderlyingSpace: (spaces) => [
        UNDEFINED,
        unionChildSpaces(spaces, 1),
      ],
      layout,
    },
    [leaf("a"), leaf("b")]
  );
  const polar = new GoFishNode(
    {
      type: "coord",
      resolveUnderlyingSpace: () => [UNDEFINED, UNDEFINED],
      layout,
    },
    [overlayNode]
  );
  polar._space = { coordinates: POLAR_COORDINATES, type: "polar" };
  const inPolar = throws(() => overlayNode.resolveUnderlyingSpace());
  ok(
    "inside a coordinate space the axis takes the space's name",
    inPolar !== null && inPolar.startsWith("The r axis combines"),
    inPolar ?? "did not throw"
  );
}

console.log("# space: one fold for every origin");
{
  const chainOpts = {
    axis: 0 as const,
    baseline: { kind: "start" },
  };
  // A spread separates: along its direction its result is a sequence of
  // separate spaces, never one continuous space, whatever its targets.
  const pinnedTargets = [
    CONTINUOUS(interval(5, 9), "pinned"),
    CONTINUOUS(interval(100, 103), "pinned"),
  ];
  const freeTargets = [
    CONTINUOUS(interval(0, 4), "free"),
    CONTINUOUS(interval(0, 3), "free"),
  ];
  ok(
    "an unkeyed spread is no continuous space, of pinned or free targets",
    distributeSpaceFold(pinnedTargets, [undefined, undefined], chainOpts)
      .kind === "undefined" &&
      distributeSpaceFold(freeTargets, [undefined, undefined], chainOpts)
        .kind === "undefined"
  );
  ok(
    "a keyed spread is ordinal, of pinned or free targets",
    distributeSpaceFold(pinnedTargets, ["a", "b"], chainOpts).kind ===
      "ordinal" &&
      distributeSpaceFold(freeTargets, ["a", "b"], chainOpts).kind === "ordinal"
  );
  // Its room is its layer's plan's (claimLayout.test.ts).
  // A stack lays out pinned and free parts alike.
  const mixed = distributeSpaceFold(
    [
      CONTINUOUS(interval(0, 4), "free"),
      CONTINUOUS(interval(10, 13), "pinned"),
    ],
    [undefined, undefined],
    { ...chainOpts, glue: true }
  );
  ok(
    "a stack of free and pinned parts is pinned over their running sums",
    originIs(mixed, "pinned") &&
      JSON.stringify(mixed.dataInterval) === JSON.stringify(interval(0, 7))
  );
  // A nest pads a pinned inner the same way as a free one.
  const inner = CONTINUOUS(interval(5, 9), "pinned");
  ok(
    "a nest's outer takes a pinned inner's type",
    nestedSpace(UNDEFINED, inner) === inner
  );
  const padded = nestedExtent(undefined, inner, impliedExtent(inner), 3)!;
  ok(
    "and pads its claim on both sides, measured from data 0",
    Pwl.at(padded.width, 1) === 10 &&
      Pwl.at(padded.ascent, 1) === 12 &&
      Pwl.at(padded.descent, 1) === -2
  );
  // An origin-less child has no data coordinates to add to a pinned overlay.
  const overlaid = unionChildSpaces(
    [
      onY(CONTINUOUS(interval(30, 50), "pinned")),
      onY(CONTINUOUS(interval(0, 500), "none")),
    ],
    1
  );
  ok(
    "a pinned overlay's data interval ignores an origin-less child",
    JSON.stringify(continuousInterval(overlaid)) ===
      JSON.stringify(interval(30, 50))
  );
  // A layer's datum domain overlays a free child union too (the layer seats
  // free children at data 0).
  const [, withDatum] = resolveLayerBaseSpaces(
    [[UNDEFINED, CONTINUOUS(interval(-20, 40), "free")]],
    { y: interval(10, 15) }
  );
  ok(
    "a datum domain is unioned with a free child union",
    JSON.stringify(continuousInterval(withDatum)) ===
      JSON.stringify(interval(-20, 40))
  );
  // An ordinal's measure is its grouping field, not a unit: a datum position
  // in dollars beside a category spread by "genre" is no measure clash.
  const genreThenDollars = throws(() =>
    resolveLayerBaseSpaces([[UNDEFINED, ORDINAL(["a", "b"], "genre")]], {
      y: interval(0, 5),
      yMeasure: declared("dollars"),
    })
  );
  ok(
    "a datum measure does not clash with an ordinal's grouping field",
    genreThenDollars === null,
    genreThenDollars ?? ""
  );
  const stackOfGenre = throws(() =>
    distributeSpaceFold(
      [
        ORDINAL(["a"], "genre"),
        CONTINUOUS(interval(0, 3), "free", declared("dollars")),
      ],
      ["p", "q"],
      {
        axis: 1,
        baseline: { kind: "start" },
      }
    )
  );
  ok(
    "a spread's unit check skips an ordinal target's grouping field",
    stackOfGenre === null,
    stackOfGenre ?? ""
  );
}

console.log("# space: nicing is gated on an axis over the interval");
{
  // A space with no origin is a length scale: it draws no axis, so it is
  // not niced, and its widths fill the scope that maps them.
  const [delta, deltaClaim] = niceScope(
    CONTINUOUS(interval(0, 137), "none"),
    Extent(Pwl.affine(137, 0)),
    DEFAULT_AXIS_TICKS
  );
  ok(
    "a length scale is not niced, and its claim is left as it is",
    JSON.stringify(delta!.dataInterval) === JSON.stringify(interval(0, 137)) &&
      Pwl.at(deltaClaim!.width, 1) === 137
  );
  // A free magnitude renders the absolute axis of the scope that places its
  // baseline, so it nices as that axis does, about its own 0, and each side
  // of its claim widens by its own niced end.
  const [free, freeClaim] = niceScope(
    CONTINUOUS(interval(-28, 137), "free"),
    Extent(Pwl.affine(137, 0), Pwl.affine(28, 0)),
    DEFAULT_AXIS_TICKS
  );
  ok(
    "a free magnitude nices about its 0, each side by its own end",
    JSON.stringify(free!.dataInterval) === JSON.stringify(interval(-40, 140)) &&
      free!.origin === "free" &&
      Pwl.at(freeClaim!.ascent, 1) === 140 &&
      Pwl.at(freeClaim!.descent, 1) === 40
  );
}

console.log("# space: the chain fold over functions");
{
  // The chain fold before it ran over functions: one number per side.
  const scalarFold = (
    parts: { ascent: number; descent: number }[],
    origin: { part: number; fraction: number }
  ) => {
    const up = [0];
    const down = [0];
    let at = 0;
    let zero = 0;
    parts.forEach((part, k) => {
      const step = part.ascent - part.descent;
      up.push(at + part.ascent);
      down.push(part.descent - at);
      if (k === origin.part) zero = at + origin.fraction * step;
      at += step;
    });
    return {
      ascent: Math.max(...up) - zero,
      descent: Math.max(...down) + zero,
    };
  };
  // A seeded generator, so a failure reproduces.
  let seed = 12345;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const value = () =>
    rand() < 0.2
      ? 0
      : Math.round((rand() - 0.4) * 1000) / (rand() < 0.5 ? 7 : 1);
  let same = 0;
  let firstDiff = "";
  const cases = 500;
  for (let c = 0; c < cases; c++) {
    const n = 1 + Math.floor(rand() * 6);
    const parts = Array.from({ length: n }, () => {
      const ascent = Math.abs(value());
      return { ascent, descent: rand() < 0.3 ? Math.abs(value()) / 3 : 0 };
    });
    const origin = {
      part: Math.floor(rand() * n),
      fraction: [0, 0.5, 1, 1 / 3, rand()][Math.floor(rand() * 5)],
    };
    const want = scalarFold(parts, origin);
    const got = chainFold(
      parts.map((p) => F.constant(p)),
      { kind: "at", part: origin.part, point: origin.fraction }
    );
    const ascent = F.maximum(F.field(got, "ascent"));
    const descent = F.maximum(F.field(got, "descent"));
    if (Object.is(ascent, want.ascent) && Object.is(descent, want.descent))
      same++;
    else if (!firstDiff)
      firstDiff = `${JSON.stringify({ parts, origin })}: ${ascent}, ${descent} vs ${want.ascent}, ${want.descent}`;
  }
  ok(
    "over constant functions the chain fold gives the scalar fold's numbers, bit for bit",
    same === cases,
    firstDiff
  );
  ok(
    "and its result is constant",
    F.isConstant(
      chainFold(
        [
          F.constant({ ascent: 3, descent: 1 }),
          F.constant({ ascent: 2, descent: 0 }),
        ],
        { kind: "start" }
      )
    )
  );
  const stack = distributeSpaceFold(
    [CONTINUOUS(interval(0, 30), "free"), CONTINUOUS(interval(-25, 0), "free")],
    [undefined, undefined],
    {
      axis: 1,
      glue: true,
      baseline: { kind: "start" },
    }
  ) as CONTINUOUS_TYPE;
  ok(
    "a stack of boxes stores no profile",
    stack.profile === undefined &&
      JSON.stringify(stack.dataInterval) === JSON.stringify(interval(0, 30))
  );

  // Two bands over x in [0, 2], each a free extent [0, h(x)]: the stack's
  // reach is the largest of the pointwise sum, not the sum of the largest.
  const band = (h: number[]): CONTINUOUS_TYPE =>
    withProfile(
      CONTINUOUS(interval(0, Math.max(...h)), "free"),
      F.record({
        min: F.constant(0, { min: 0, max: 2 }),
        max: F.through([0, 1, 2], h, { kind: "linear" }),
      })
    );
  const bands = distributeSpaceFold(
    [band([1, 4, 1]), band([4, 1, 4])],
    [undefined, undefined],
    { axis: 1, glue: true, baseline: { kind: "start" } }
  ) as CONTINUOUS_TYPE;
  ok(
    "a stack of bands spans the largest pointwise sum",
    bands.dataInterval.min === 0 && bands.dataInterval.max === 5,
    JSON.stringify(bands.dataInterval)
  );
  ok(
    "and keeps its cross-section",
    bands.profile !== undefined &&
      bands.profile.at(0).max === 5 &&
      bands.profile.at(1).max === 5 &&
      bands.profile.at(0.5).max === 5
  );
  ok(
    "a space with no profile is read as its interval at every u",
    crossSectionOf(CONTINUOUS(interval(-2, 7), "free")).at(1e6).min === -2
  );
  const shifted = anchorAt(band([1, 4, 1]), 10);
  ok(
    "anchorAt moves the profile with the interval",
    shifted.profile !== undefined &&
      shifted.profile.at(1).max === 14 &&
      shifted.profile.at(1).min === 10 &&
      shifted.profile.domain.max === 2
  );

  // An overlay unions its parts' cross-sections at every u.
  const overlaid = unionChildSpaces(
    [onY(band([1, 4, 1])), onY(band([4, 1, 4]))],
    1
  ) as CONTINUOUS_TYPE;
  ok(
    "an overlay of bands takes the upper envelope of their edges",
    overlaid.profile !== undefined &&
      overlaid.profile.at(0).max === 4 &&
      overlaid.profile.at(1).max === 4 &&
      overlaid.profile.at(0.5).max === 2.5 &&
      overlaid.dataInterval.max === 4
  );
  const started = resolveAlignmentSpace(
    [
      withProfile(
        CONTINUOUS(interval(2, 6), "free"),
        F.record({
          min: F.constant(2, { min: 0, max: 1 }),
          max: F.through([0, 1], [3, 6], { kind: "linear" }),
        })
      ),
      CONTINUOUS(interval(0, 1), "free"),
    ],
    "start",
    1
  ) as CONTINUOUS_TYPE;
  ok(
    "a start alignment seats a profiled part by its box",
    started.profile !== undefined &&
      started.profile.at(0).min === 0 &&
      started.profile.at(1).max === 4
  );
  ok(
    "an overlay of boxes stores no profile",
    (
      unionChildSpaces(
        [
          onY(CONTINUOUS(interval(0, 3), "free")),
          onY(CONTINUOUS(interval(-1, 2), "free")),
        ],
        1
      ) as CONTINUOUS_TYPE
    ).profile === undefined
  );
}

console.log("# space: a wiggle stack's 0");
{
  // d3's stackOffsetWiggle, as d3-shape writes it: the bottom of the stack
  // at each sample j, over series values `values[i][j]`, the stack laid in
  // series order.
  const d3Wiggle = (values: number[][]): number[] => {
    const n = values.length;
    const m = values[0].length;
    const bottoms = [0];
    let y = 0;
    for (let j = 1; j < m; ++j) {
      let s1 = 0;
      let s2 = 0;
      for (let i = 0; i < n; ++i) {
        const sij0 = values[i][j];
        const sij1 = values[i][j - 1];
        let s3 = (sij0 - sij1) / 2;
        for (let k = 0; k < i; ++k) s3 += values[k][j] - values[k][j - 1];
        s1 += sij0;
        s2 += s3 * sij0;
      }
      if (s1) y -= s2 / s1;
      bottoms.push(y);
    }
    return bottoms;
  };
  // Three smooth series over u in [0, 2].
  const curves = [
    (u: number) => 1 + u * u,
    (u: number) => 2 + Math.sin(2 * u),
    (u: number) => 3 - u,
  ];
  const domain = { min: 0, max: 2 };
  const zeroOf = (parts: F.Fun<number>[]) => {
    const middles: F.Fun<number>[] = [];
    let below: F.Fun<number> = F.constant(0, domain);
    for (const p of parts) {
      middles.push(F.add(below, F.scale(p, 0.5)));
      below = F.add(below, p);
    }
    return wiggleZero(middles, parts);
  };
  const exactZero = zeroOf(curves.map((c) => F.opaque(c, { domain })));
  // d3's bottom is minus the 0 measured from the stack's start, and its
  // backward differences converge to the slope the 0 is the integral of.
  const gap = (samples: number) => {
    const us = Array.from({ length: samples + 1 }, (_, j) => (2 * j) / samples);
    const bottoms = d3Wiggle(curves.map((c) => us.map(c)));
    return Math.max(
      ...us.map((u, j) => Math.abs(bottoms[j] + exactZero.at(u)))
    );
  };
  const coarse = gap(50);
  const fine = gap(5000);
  ok(
    "the wiggle 0 is d3's stackOffsetWiggle in the limit of fine samples",
    fine < 1e-3 && fine < coarse / 50,
    JSON.stringify({ coarse, fine })
  );
  // The same polylines with more knots on them: the same functions.
  const knots = [0, 0.5, 1.25, 2];
  const polylines = (ks: number[]) =>
    curves.map((c) =>
      F.through(
        ks,
        ks.map((u) =>
          // The value of the coarse polyline at u.
          F.through(knots, knots.map(c), { kind: "linear" }).at(u)
        ),
        { kind: "linear" }
      )
    );
  const refined = [...knots, 0.25, 0.8, 1.6, 1.9].sort((a, b) => a - b);
  const coarseZero = zeroOf(polylines(knots));
  const refinedZero = zeroOf(polylines(refined));
  const us = Array.from({ length: 41 }, (_, j) => j / 20);
  ok(
    "refining the knots of the same curves does not move the 0",
    us.every((u) => Math.abs(coarseZero.at(u) - refinedZero.at(u)) < 1e-9),
    JSON.stringify(us.map((u) => coarseZero.at(u) - refinedZero.at(u)))
  );
  ok(
    "over boxes the wiggle is the start",
    JSON.stringify(
      chainFold(
        [
          F.constant({ ascent: 3, descent: 0 }),
          F.constant({ ascent: 2, descent: 0 }),
        ],
        { kind: "wiggle" }
      ).at(0)
    ) === JSON.stringify({ ascent: 5, descent: 0 })
  );
  // A box is one interval over the whole line; beside a band of changing
  // thickness the wiggle zero is drawn over the band's interval, so the
  // fold reads, and the layer names the box as a part it cannot move.
  const boxAndBand = chainFold(
    [
      F.constant({ ascent: 3, descent: 0 }),
      F.record({
        ascent: F.through([0, 1, 2], [1, 3, 2], { kind: "linear" }),
        descent: F.constant(0, { min: 0, max: 2 }),
      }),
    ],
    { kind: "wiggle" }
  ).at(1);
  ok(
    "a wiggle over a box and a band of changing thickness is read",
    Number.isFinite(boxAndBand.ascent) && Number.isFinite(boxAndBand.descent),
    JSON.stringify(boxAndBand)
  );
  const middled = chainFold(
    [
      F.constant({ ascent: 3, descent: 0 }),
      F.constant({ ascent: 2, descent: 0 }),
    ],
    { kind: "middle" }
  ).at(0);
  ok(
    "a middle stack's 0 is halfway along its chain",
    middled.ascent === 2.5 && middled.descent === 2.5
  );
  const ended = chainFold(
    [
      F.constant({ ascent: 3, descent: 0 }),
      F.constant({ ascent: 2, descent: 0 }),
    ],
    { kind: "end" }
  ).at(0);
  ok(
    "an end stack's 0 is its last part's head",
    ended.ascent === 0 && ended.descent === 5
  );
  const anchored = chainFold(
    [
      F.constant({ ascent: 3, descent: 1 }),
      F.constant({ ascent: 2, descent: 0 }),
    ],
    { kind: "at", part: 0, point: "start" }
  ).at(0);
  ok(
    'at(part, "start") is the start of the part\'s box, below its tail',
    anchored.ascent === 5 && anchored.descent === 0,
    JSON.stringify(anchored)
  );
  const centered = distributeSpaceFold(
    [CONTINUOUS(interval(0, 30), "free"), CONTINUOUS(interval(0, 10), "free")],
    [undefined, undefined],
    { axis: 1, glue: true, baseline: { kind: "middle" } }
  ) as CONTINUOUS_TYPE;
  ok(
    "a middle stack has no data 0 (its axis measures differences), not mirrored",
    centered.origin === "none" &&
      centered.mirrored === undefined &&
      JSON.stringify(centered.dataInterval) ===
        JSON.stringify({ min: -20, max: 20 }),
    JSON.stringify(centered)
  );
}

console.log("# space: HasVector, an axis of lengths");
{
  // A size channel sets it; a position does not, nor a size placed at one.
  const bar = magnitude(value(30));
  const width = magnitude(value(7), "none");
  const dot = pointOrMagnitude(value(4), undefined);
  ok(
    "a size sets HasVector, free or origin-less",
    bar.hasVector === true && width.hasVector === true
  );
  ok(
    "a position does not, nor a size placed at a position (anchorAt)",
    (dot as CONTINUOUS_TYPE).hasVector === undefined &&
      anchorAt(bar, 5).hasVector === undefined
  );
  // A stack keeps it when every part has it: lengths end to end are a length.
  const stackOpts = {
    axis: 0 as const,
    glue: true,
    baseline: { kind: "start" },
  } as const;
  const stacked = distributeSpaceFold(
    [bar, magnitude(value(10))],
    [undefined, undefined],
    stackOpts
  ) as CONTINUOUS_TYPE;
  const stackedMix = distributeSpaceFold(
    [bar, CONTINUOUS(interval(10, 13), "pinned")],
    [undefined, undefined],
    stackOpts
  ) as CONTINUOUS_TYPE;
  ok(
    "a stack of lengths keeps HasVector, pinned as it is; a stack with a position part drops it",
    stacked.origin === "pinned" &&
      stacked.hasVector === true &&
      stackedMix.hasVector === undefined,
    JSON.stringify([stacked.hasVector, stackedMix.hasVector])
  );
  // A union keeps it only when every part has it: lengths and positions on
  // one axis are positions.
  const bars = unionChildSpaces([onY(bar), onY(magnitude(value(10)))], 1);
  const barsAndDots = unionChildSpaces([onY(bar), onY(dot)], 1);
  ok(
    "a union of lengths keeps HasVector; lengths with a position drop it",
    (bars as CONTINUOUS_TYPE).hasVector === true &&
      (barsAndDots as CONTINUOUS_TYPE).hasVector === undefined,
    JSON.stringify([bars, barsAndDots])
  );
  // A glyph's data size beside no data position is amounts; about a data
  // position it is the width of an interval of positions.
  const glyphAlone = glyphAxis(undefined, value(7));
  const glyphAtData = glyphAxis(value(4), value(7));
  ok(
    "a glyph's data size alone is a length; about a data position it is not",
    hasVector(glyphAlone) &&
      !hasVector(glyphAtData) &&
      (glyphAtData as CONTINUOUS_TYPE).origin === "none",
    JSON.stringify([glyphAlone, glyphAtData])
  );
  // An area's values are amounts from its baseline, as a bar's are; a
  // line's are positions.
  const rows = [
    { x: 0, h: 2 },
    { x: 1, h: 5 },
  ];
  const valueSpace = async (
    mark: ReturnType<typeof ribbon> | ReturnType<typeof line>
  ) => {
    const root = (await chart(rows).mark(mark).resolve()) as GoFishNode;
    await root.toDisplayList({ w: 200, h: 100, axes: false });
    const find = (n: GoFishNode): GoFishNode | undefined =>
      n.type === "ribbon" || n.type === "line"
        ? n
        : n.children
            .filter((c): c is GoFishNode => c instanceof GoFishNode)
            .map(find)
            .find((f) => f !== undefined);
    return find(root)!._underlyingSpace![1];
  };
  const area = await valueSpace(ribbon({ x: "x", h: "h", curve: linear() }));
  const path = await valueSpace(line({ x: "x", y: "h", curve: linear() }));
  ok(
    "an area of amounts has HasVector; a line of positions does not",
    hasVector(area) && !hasVector(path),
    JSON.stringify([area, path])
  );
  // A spread is ordinal along its direction: its slots keep their spaces.
  ok(
    "a spread of lengths is ordinal, with no HasVector of its own",
    distributeSpaceFold([bar, bar], ["a", "b"], {
      axis: 0,
      baseline: { kind: "start" },
    }).kind === "ordinal"
  );
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
