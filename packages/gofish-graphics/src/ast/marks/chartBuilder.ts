import type { AttachOptions } from "../graphicalOperators/attach";
import { Frontend } from "gofish-ir";
import { checkScales, type Scales } from "../scaleScopes";
import { GoFishNode, type Background } from "../_node";
import { checkLengths, type LengthValue } from "../length";
import { CoordinateTransform } from "../coordinateTransforms/coord";
import { type ColorConfig } from "../colorSchemes";
import { applySchema } from "../schema";
import { withKindValues } from "../strategyKind";
import { rowsReached } from "../datumProjection";
import type {
  AxesOptions,
  AxisOptions,
  CoordAxesOptions,
  LegendOptions,
} from "../gofish";
import { keyBySlot, resolveAxisName } from "../dims";
import type { GridOptions } from "../axes/coordGuides";
import { Mark, MarkChild, Operator } from "../types";
import { layer as Layer } from "../graphicalOperators/layer";
import { applyFilter, displayFilter, type EffectValue } from "../drawEffect";
import { GoFishRef, isInside, visibleNodes } from "../_ref";
import { ref } from "../shapes/ref";
import { fieldNameOf, isField } from "../data";
import {
  type SplitBy,
  type InferredRelational,
  type TimeTier,
} from "../datumProjection";
import type { RenderPass } from "../../interaction/renderTerminal";
import {
  attachBuilderTerminals,
  type RenderOptions,
  type TerminalMethods,
} from "./terminals";
import { expandComposedOperator } from "./compose";
import { isSelection, resolveRefData, selectionsOf } from "./resolveRefData";
import { nameableMark, type RegistrationTag } from "./createOperator";
import type { RelationalMark } from "./chart";
import {
  layerKey,
  NO_ROWS,
  resolveMarkResult,
  stashLayerName,
  LayerContext,
  datumOfInput,
  markContext,
} from "./markResult";
import { markDataTime, chainedUpdates } from "../../animation/transition";
import {
  installBuildIn,
  type BuildClockOptions,
} from "../../animation/install";
import { wireOf } from "../wire";
import {
  Choice,
  rejectChoices,
  someAlternative,
  straightline,
  type Choosable,
  type Straightline,
} from "../choice/firstFit";
import { checkMinimize } from "../choice/cost";
import type { Cost } from "../../families/cost";
import { createName } from "../createName";
import { DomainSource, lateNode, scaleAt } from "../legends/domainSource";

/**
 * Sentinel chart-data for an empty `Chart()` scope used inside `.layer(...)`:
 * "inherit the previous tier's marks". `LayerBuilder` wires it by naming the
 * previous tier's mark and pointing this tier's data at `selectAll(thatName)`.
 */
export const PREVIOUS_LAYER_MARKS = Symbol("gofish-previous-layer-marks");

/** The options of `anchor(...)`: `attach`'s, the edge of the
 *  mark the anchors go on (`at`) and where they sit in its length
 *  (`alignment`), and each anchor's `size`. */
export type AnchorSinkOptions = AttachOptions & {
  /** Each anchor's length along the edge (a field, a number of pixels, or a
   *  length such as `fr(1)`). None: each anchor is a point. */
  size?: unknown;
};

/** Anchors to hang on an edge (`anchor(...)`, `flow(...).anchor(...)`): the
 *  chart that makes them, and where they go. The value of one key of a mark's `.anchors({ ... })`. */
export type AnchorSink = AnchorSinkOptions & {
  flow: ChartBuilder<any, any>;
};

export type ChartOptions = {
  /** The plot's width: pixels, a percent of the room the chart is laid out
   *  in, or an `fr` weight in its nearest scope (#1176 step 6). */
  w?: number | LengthValue;
  /** The plot's height, as {@link ChartOptions.w}. */
  h?: number | LengthValue;
  coord?: CoordinateTransform;
  /**
   * Whether to render axes for this chart. Default `true`.
   * - `true`  — auto-infer axes from underlying space (default inference rules apply).
   * - `false` — suppress all axis rendering for this chart.
   * - `{ x?, y? }` — control x and y independently. Under a `coord`, the
   *   keys are its coordinates' names (`theta`, `r`; `lon`, `lat`) or `x`
   *   and `y`, and each axis takes `title` and `at` (`axes/coordGuides.tsx`).
   *
   * It applies at this chart: a chart nested in another reads its own option
   * and draws only the axes of the domains it owns. An axis a chart turns off
   * is hidden; no chart inside it draws that axis instead. A render's own
   * `axes` option, if given, overrides only the outermost chart's.
   *
   * Manual `axis: true/false` overrides on individual operators within the chart
   * are still respected when `axes: true`.
   */
  axes?: CoordAxesOptions;
  /** Under a `coord`, grid lines at the ticks of each continuous axis: for
   *  every coordinate, or per coordinate name. Default `false`. */
  grid?: GridOptions;
  /**
   * This chart's legend block. A legend holds the guides of the scales
   * that have no place in the plot: a color scale (swatches, or a ramp for
   * a gradient), and a length scale (the widths of a space with no origin,
   * such as a streamgraph's thickness), drawn as a bracket of a round
   * amount. Scales that have positions get axes instead (`axes`). What
   * each scale's guide is, or that it has none, is its `scales` entry's
   * `legend`.
   * - `true` draws the block where it goes by default, right of the plot;
   *   `false` draws none. The scales still paint the marks: only the
   *   guides are dropped.
   * - `{ side, align, title }` places the block and heads it.
   * - `{ example }` hangs the guides on one example of the chart's own
   *   mark instead of listing them: `true`, or `{ where, w, h }`, the rows
   *   it draws and its room (`legends/example.ts`).
   */
  legend?: LegendOptions;
  /** A margin (px) between a coordinate space's drawing (a polar disc, a
   *  map) and the edge of the chart's box. Default 0. */
  padding?: number;
  /** A page under the chart's whole box, its axes, titles, legend and
   *  labels included: a rect painted with this paint, nested around the
   *  chart and drawn below it (`elaborateChrome`), or a record
   *  `{ fill, padding }` whose padding (px, default 0) grows the page, and
   *  the chart's box, past the chart on each side. A role such as
   *  `Tone("background")` is read in the chart's own `scales`. Default none: the
   *  chart is transparent. */
  background?: Background;
  /** What is best, for the `bestFit` choices and the wraps in this chart: a
   *  list of `Cost` terms, compared in order (`choice/cost.ts`). They are all
   *  settled together by it, and what is outside the chart sees only the box
   *  that results. A chart that states none is part of the solve around it, and
   *  the whole render is one with `[Cost.overflow(), Cost.overlap(),
   *  Cost.shrink(), Cost.rows()]`. */
  minimize?: Cost;
  /** A filter over the whole figure, its axes, titles and legend included
   *  (`drawEffect.ts`): an `Effect` strategy or a list of them. It moves
   *  onto the chart's outermost chrome ring. */
  effect?: EffectValue;
  /**
   * This chart's scales (`scaleScopes.ts`). `"shared"`, the default, owns
   * none; `"independent"` owns every unit's; a record has one entry per
   * unit, keyed by the unit's name (a declared unit's, or a plain
   * column's, which is its own unit), stating
   * the parts of its scale it sets: `{ rain: { domain: "independent" } }`
   * owns the unit's domain, `{ species: { color: Color.palette(...) } }`
   * gives its color range. The kind keys `discrete` and `continuous` give
   * the color range of every unit with none of its own: a palette for
   * discrete values, a gradient for numbers. A chart that owns a unit's
   * domain fits it over its own marks, in the room it is given, and draws
   * its own axis for it. A key that names no unit under the chart is an
   * error.
   */
  scales?: Scales;
};

/**
 * File each node of a finished chart that a `.name(...)` tagged with
 * `__layerRegistration` in the chart's registry, under each of its names. The
 * order they are filed in does not matter: the registry gives them in tree
 * order (`NamedMarks` in markResult.ts).
 *
 * Layer names follow the same component-boundary hygiene as ref/selectAll:
 * names registered *inside* a `createMark` component (a child with
 * `_isComponent === true`) are internal to that component and not selectable
 * from outside. Both this registry and string-name lookup
 * (`lookupName`) ride the single bounded walk `visibleNodes` in
 * _ref.tsx, so the component boundary means the same thing for both — the
 * walk does not descend into a
 * component child's subtree, but the component child's OWN
 * `__layerRegistration` is still registered (a leaf component, e.g. a `rect`
 * produced by createMark, can itself carry a name).
 */
function registerLayerNode(node: GoFishNode, layerContext: LayerContext): void {
  const tagged = node as RegistrationTag;
  const keys = tagged.__layerRegistration;
  if (keys) {
    // A node is filed under each name it was given: a mark's own, and the
    // name of each named operator whose group it is.
    for (const key of keys) layerContext.register(key, node);
    // One-shot — repeat resolves (e.g. embedded Layer renders) would
    // otherwise re-push the same node.
    tagged.__layerRegistration = undefined;
  }
}

function collectLayerRegistrations(
  node: GoFishNode,
  layerContext: LayerContext
): void {
  for (const n of visibleNodes(node)) {
    if (n instanceof GoFishNode) registerLayerNode(n, layerContext);
  }
}

/* ---- Default grouping for relational marks in a flow (issue #752) ----
 *
 * See `notes/design/relational-mark-default-split.md` for the full rule.
 * Summary: a fused relational mark (`line`/`ribbon`) with no explicit `by`
 * gets a default split computed from the flow it fuses over, and its
 * `Connect` direction gets the computed travel axis. The computation lives
 * here (not in chart.ts, which this module is imported FROM) because it needs
 * the flow tiers, which only `ChartBuilder` has in hand.
 *
 * `InferredRelational` (the cell this computation writes into) lives in
 * `datumProjection.ts` so both modules that need the shape (chart.ts tags
 * every relational mark with a cell of it; this module computes into it)
 * import the same declaration — a type-only import creates no runtime cycle.
 */

/** The `__relationalFusable` descriptor shape this module reads/writes —
 *  see `tagRelationalFusable` in chart.ts, which builds and tags every
 *  instance and imports this type back (type-only, no runtime cycle: chart.ts
 *  already depends on this module at runtime) so the two sides can't drift. */
export type RelationalFusable = {
  type: string;
  opts: Record<string, any>;
  inferred: InferredRelational;
  anchorKeys: string[];
  makeAnchor: () => Mark<any>;
  /** A temporal connector (`time.transition()`) — see `applyDefaultRelational`. */
  temporal?: boolean;
};

/** The flow's temporal tier: the last `time.sequence(...)` in it. A sequence
 *  tags its operator with the tier (field plus clock) it contributes — the
 *  temporal counterpart of the `__arrangement` tag every spatial operator
 *  declares, and read here for the same reason: only `ChartBuilder` has the
 *  flow tiers in hand. */
function findTimeTier(operators: Operator<any, any>[]): TimeTier | undefined {
  for (let i = operators.length - 1; i >= 0; i--) {
    const tier = (operators[i] as any).__timeTier as TimeTier | undefined;
    if (tier !== undefined) return tier;
  }
  return undefined;
}

/** How one flow tier (`spread`/`stack`/`scatter`/`group`/other) relates to
 *  the travel-axis rule. Each operator DECLARES its own class through
 *  `createOperator`'s `arrangement` config, which tags the built operator with
 *  `__arrangement`; a tier that declares nothing is "none".
 *   - "arrangement" (spread/stack): `dir` is the axis the tier LAYS ITS
 *     GROUPS OUT ALONG — walking that sequence IS a natural path, so a
 *     connector traveling along `dir` reads as "connect consecutive groups
 *     of this spread". A bare fallback (no h/w, no explicit dir anywhere)
 *     resolves to this SAME axis. NOT the design note's general "one axis
 *     positioned -> travel the OTHER axis" rule, which holds for scatter's
 *     continuous x/y (see "value" below) but would send the layered-area
 *     ribbon travelling vertically through a single horizontally-spread
 *     tier — rejected by that note's own worked example.
 *   - "value" (scatter): `x`/`y` are literal per-item coordinates, i.e. a
 *     continuous VALUE channel exactly like an anchor's `h`/`w` — so the
 *     travel axis is the axis it does NOT position (mirrors step 2's h/w
 *     rule: a value on one axis puts travel on the other).
 *   - "none" (group, derive, anything unrecognized): positions nothing, and
 *     — for group specifically — may still carry a `by` that's eligible to
 *     split.
 */
export type OperatorClass = {
  kind: "arrangement" | "value" | "none";
  positions: { x: boolean; y: boolean };
  by?: SplitBy;
  /** The field each axis is placed by, as the operator's `axisFields`
   *  reports it (spread's `by` on its `dir`, scatter's `x`/`y`). */
  fields?: Record<string, string | undefined>;
};

function classifyOperator(op: Operator<any, any>): OperatorClass {
  return (
    ((op as any).__arrangement as OperatorClass | undefined) ?? {
      kind: "none",
      positions: { x: false, y: false },
    }
  );
}

/** A field name or `field(...)` accessor — a data-driven h/w — as opposed to
 *  a literal number, a `Value`, or `undefined`. Step 2 of the travel-axis
 *  rule: only a data-driven h/w carries a value-channel signal. */
function isDataDrivenSize(v: unknown): boolean {
  return typeof v === "string" || isField(v);
}

/** Innermost (last in flow order) tier that positions anchors on either
 *  axis, skipping non-positioning tiers (group, derive, ...). `classified` is
 *  each flow tier's `classifyOperator(...)` result, precomputed once by
 *  `applyDefaultRelational` and threaded through — this whole file's helpers
 *  only ever need the classification, never the raw operator. */
function innermostPositioning(
  classified: OperatorClass[]
): { index: number; cls: OperatorClass } | undefined {
  for (let i = classified.length - 1; i >= 0; i--) {
    const cls = classified[i];
    if (cls.positions.x || cls.positions.y) return { index: i, cls };
  }
  return undefined;
}

/** Step 3 of the travel-axis rule: the innermost positioning tier decides.
 *  Positions both axes -> "flow order" (no concrete axis — `undefined`, so
 *  the caller leaves `dir` unset and line/ribbon's own `?? "x"` applies).
 *  Otherwise see `OperatorClass`'s doc comment for the arrangement/value
 *  split. */
function flowOrderTravelAxis(
  classified: OperatorClass[]
): "x" | "y" | undefined {
  const found = innermostPositioning(classified);
  if (!found) return undefined;
  const { cls } = found;
  if (cls.positions.x && cls.positions.y) return undefined;
  if (cls.kind === "arrangement") return cls.positions.x ? "x" : "y";
  // "value" (scatter) positioning exactly one axis: travel is the other.
  return cls.positions.x ? "y" : "x";
}

/** The path tier: the innermost flow tier that positions along the travel
 *  axis; if none does, the innermost positioning tier of ANY axis (mirrors
 *  the "flow order" fallback). `undefined` only when nothing in the flow
 *  positions anything. */
function findPathTierIndex(
  classified: OperatorClass[],
  travelAxis: "x" | "y" | undefined
): number | undefined {
  if (travelAxis !== undefined) {
    for (let i = classified.length - 1; i >= 0; i--) {
      if (classified[i].positions[travelAxis]) return i;
    }
  }
  return innermostPositioning(classified)?.index;
}

/** Explicit `along`: pin the path tier to the flow tier whose `by` names the
 *  given field, instead of inferring it. A function-form `by` names no field
 *  and so never matches (the design note's "Matching" clause — a function
 *  receives the raw bag element, not a field). Throws a loud error naming the
 *  field and the flow's available keys when no tier matches — `along` never
 *  silently falls back to inference. */
function findTierIndexByAlong(
  classified: OperatorClass[],
  along: string,
  markType: string
): number {
  for (let i = classified.length - 1; i >= 0; i--) {
    if (fieldNameOf(classified[i].by) === along) return i;
  }
  const available = Array.from(
    new Set(
      classified
        .map((cls) => fieldNameOf(cls.by))
        .filter((n): n is string => n !== undefined)
    )
  );
  throw new Error(
    `${markType}({ along: "${along}" }): no flow tier groups by "${along}" ` +
      (available.length > 0
        ? `— this flow's tiers group by: ${available.map((n) => `"${n}"`).join(", ")}.`
        : `— this flow has no grouping tiers to name.`)
  );
}

/** The travel axis an explicitly-`along`-named tier implies, mirroring
 *  `classifyOperator`'s arrangement/value split: an arrangement tier
 *  (`spread`/`stack`) travels its own `dir`; a scatter (or any non-
 *  arrangement) tier travels flow order — leave `dir` unset so line/ribbon's
 *  own `?? "x"` applies. */
function alongTravelAxis(cls: OperatorClass): "x" | "y" | undefined {
  if (cls.kind !== "arrangement") return undefined;
  return cls.positions.x ? "x" : "y";
}

/** Resolve the travel axis (steps 1-3 of the rule) and the path tier index
 *  it implies. `markOpts` is the connector's own opts; `anchorOpts` is the
 *  previous tier's mark opts when fusing via `.layer()` sugar (undefined at
 *  `.mark()`-position fusion time, where the anchor hasn't been split off
 *  yet and `markOpts` itself still carries `h`/`w`). */
function resolveTravelAxis(
  markOpts: Record<string, any>,
  anchorOpts: Record<string, any> | undefined,
  classified: OperatorClass[]
): "x" | "y" | undefined {
  // Step 1: an explicit `dir` on the mark names the travel axis directly.
  if (markOpts.dir === "x" || markOpts.dir === "y") return markOpts.dir;

  // Step 2: a data-driven h/w on the mark or the anchor tier. h -> travel x
  // (the value lives in y); w -> travel y. Both driven -> fall through.
  const hDriven =
    isDataDrivenSize(markOpts.h) ||
    (anchorOpts !== undefined && isDataDrivenSize(anchorOpts.h));
  const wDriven =
    isDataDrivenSize(markOpts.w) ||
    (anchorOpts !== undefined && isDataDrivenSize(anchorOpts.w));
  if (hDriven && !wDriven) return "x";
  if (wDriven && !hDriven) return "y";

  // Step 3: the innermost positioning flow tier.
  return flowOrderTravelAxis(classified);
}

/** The default split: every flow tier's `by` EXCEPT the path tier's (which
 *  orders the path and never splits), outermost first, read off the bag by
 *  `splitByTiers`, which keys each ref by the key each tier's split gave its
 *  mark. `undefined` when there's nothing to split on (no other grouping
 *  tier). */
function computeDefaultSplit(
  classified: OperatorClass[],
  pathTierIndex: number | undefined
): SplitBy[] | undefined {
  const tiers: SplitBy[] = [];
  classified.forEach((cls, i) => {
    if (cls.by === undefined || i === pathTierIndex) return;
    tiers.push(cls.by);
  });
  return tiers.length === 0 ? undefined : tiers;
}

/**
 * Compute the default split/travel-direction for a fused relational mark, and
 * the path tier's key it threads along, and write them into
 * `fusable.inferred` — NEVER into `fusable.opts` (the record
 * of what the user wrote; see `tagRelationalFusable`'s doc comment in
 * chart.ts). A no-op when a default was already computed for this connector
 * (`inferred.resolved` — set so the `.mark()` fusion rewrite's internal
 * `.layer(...)` call, which re-enters `ChartBuilder.layer()` below, doesn't
 * recompute).
 *
 * An explicit `along` beats inference entirely: it pins the path tier
 * (`findTierIndexByAlong`, throwing if no tier matches) instead of running
 * the travel-axis/path-tier inference (steps 1-3). `dir` still composes
 * independently — an explicit `dir` still wins for the travel axis even when
 * `along` picks the path tier (mirrored by checking `fusable.opts.dir` first
 * below, same as step 1 of the inferred path).
 *
 * Classifies every flow tier once and threads that array through the rest of
 * the resolution: the helpers below all take the precomputed classification,
 * never the raw operators.
 */
function applyDefaultRelational(
  fusable: RelationalFusable,
  operators: Operator<any, any>[],
  anchorOpts: Record<string, any> | undefined
): void {
  if (fusable.inferred.resolved) return;
  // A TEMPORAL connector threads the flow's time tier, which is the one thing
  // it cannot infer from the spatial arrangement: the sequence positions
  // nothing in x or y. So the time tier names the path tier — the same job
  // `along` does for a spatial connector, which is why it resolves into the
  // same variable and the rest of the rule (split = the complement of the
  // path tier) runs unchanged.
  const timeTier = fusable.temporal ? findTimeTier(operators) : undefined;
  if (fusable.temporal) {
    // A written-out `at` (a raw clock) replaces the sequence's own, and a
    // written-out `along` replaces the field it names, so a flow of plain
    // `group(...)` tiers is enough once both are spelled. Unless BOTH halves
    // are written out, the transition needs a sequence to read: with only
    // `at` written, nothing would name the path tier.
    const spelledOut =
      fusable.opts.at !== undefined && fusable.opts.along !== undefined;
    if (timeTier === undefined && !spelledOut) {
      throw new Error(
        `${fusable.type}(): this chart's flow has no time.sequence(...), so ` +
          `there are no keyframes to move between. Add one — ` +
          `\`.flow(time.sequence({ by: "year" }), ...)\` — or write the two ` +
          `halves out yourself with ` +
          `\`${fusable.type}({ along: "year", at: clock })\` — or use ` +
          `line({ along: "year" }) for a static path through the marks.`
      );
    }
    if (timeTier !== undefined) fusable.inferred.time = timeTier;
  }
  const along =
    ((fusable.opts as any).along as string | undefined) ?? timeTier?.by;
  const classified = operators.map(classifyOperator);

  let travelAxis: "x" | "y" | undefined;
  let pathTierIndex: number | undefined;
  if (along !== undefined) {
    pathTierIndex = findTierIndexByAlong(classified, along, fusable.type);
    travelAxis =
      fusable.opts.dir === "x" || fusable.opts.dir === "y"
        ? fusable.opts.dir
        : alongTravelAxis(classified[pathTierIndex]);
  } else {
    travelAxis = resolveTravelAxis(fusable.opts, anchorOpts, classified);
    pathTierIndex = findPathTierIndex(classified, travelAxis);
  }

  const split = computeDefaultSplit(classified, pathTierIndex);
  if (split !== undefined) fusable.inferred.split = split;
  const pathBy =
    pathTierIndex === undefined ? undefined : classified[pathTierIndex].by;
  if (pathBy !== undefined) fusable.inferred.along = pathBy;
  // The path tier draws its own `by` when it places its groups on an axis by
  // that same field: a line chart over years. A `step` curve reads it.
  const pathField = fieldNameOf(pathBy);
  const pathFields =
    pathTierIndex === undefined ? undefined : classified[pathTierIndex].fields;
  if (pathField !== undefined && pathFields !== undefined) {
    const drawn = (["x", "y"] as const).find(
      (axis) => pathFields[axis] === pathField
    );
    if (drawn !== undefined) fusable.inferred.parameterAxis = drawn;
  }
  if (travelAxis !== undefined && fusable.opts.dir === undefined) {
    fusable.inferred.dir = travelAxis;
  }
  fusable.inferred.resolved = true;
}

/** Loud guard for `along` used where the mark does not fuse over this
 *  chart's own flow (a refs-bag chart, or the `{from,to}` pairwise form —
 *  see the design note's "Matching" clause). `applyDefaultRelational` is
 *  never reached on these paths, so `along` would otherwise silently no-op;
 *  call this wherever fusion is skipped but the mark could still carry
 *  `along`.
 *
 *  A TEMPORAL connector is exempt, and that is a difference in what the word
 *  names rather than an exception to the rule. On a spatial connector `along`
 *  names a tier of the flow, which a refs-bag chart does not have. On
 *  `time.transition()` it names the field each keyframe's own datum carries
 *  its time in, which the refs carry with them, so it still does exactly its
 *  job over a bag of already-placed marks. */
function rejectAlongWithoutFlow(
  fusable:
    | { type: string; opts: Record<string, any>; temporal?: boolean }
    | undefined
): void {
  if (fusable?.temporal) return;
  if (fusable && fusable.opts.along !== undefined) {
    throw new Error(
      `${fusable.type}({ along: "${fusable.opts.along}" }): along names a ` +
        `tier of this chart's flow; this chart has no flow / is over refs — ` +
        `use flow(group({ by })) instead.`
    );
  }
}

/** Check a relational mark that connects EXISTING marks instead of fusing:
 *  one in `.mark(...)` of a chart over refs, or of an empty `chart()` scope
 *  bound to the previous `.layer(...)` tier's marks. `along` (which names a
 *  tier of a flow that doesn't apply here) and any anchor keys the mark
 *  carries (`w`/`h`/`emX`/`emY`, which have nothing to anchor) would
 *  otherwise silently do nothing, so each is a loud error. A no-op for any
 *  other mark. */
function rejectUnfusedOptions(fusable: RelationalFusable | undefined): void {
  rejectAlongWithoutFlow(fusable);
  if (fusable && fusable.anchorKeys.length > 0) {
    const keys = fusable.anchorKeys;
    const plural = keys.length > 1;
    throw new Error(
      `${fusable.type}({ ${keys.join(", ")} }): anchor channel${plural ? "s" : ""} ` +
        `(${keys.join(", ")}) ${plural ? "have" : "has"} no effect here — this ` +
        `${fusable.type} connects EXISTING marks (an empty-scope chart() tier ` +
        `in .layer(...), or a chart over refs), so there's nothing to anchor. ` +
        `Remove ${plural ? "them" : "it"}, or chart() over raw rows so ` +
        `${fusable.type} can synthesize its own anchor tier.`
    );
  }
}

/* ---- END default grouping for relational marks ---- */

/** The chart-level config a builder threads through to every terminal. */
type RenderMeta = {
  axes?: Choosable<AxesOptions>;
  legend?: LegendOptions;
  /** The root tier's coordinate space, read by `LayerBuilder.resolve` so it can
   *  HOIST it over every tier rather than let the root tier keep it. */
  coord?: CoordinateTransform;
  padding?: number;
};

/**
 * The base both builder surfaces extend: it supplies the export terminals
 * (`render`, `toSVG`, `toSVGElement`, `save`, `toDisplayList`) from the shared
 * registry, attached once to this prototype and inherited by each subclass. A
 * subclass provides only the two pieces `resolveForRender` needs — how to
 * resolve itself to a node, and the chart-level config to render it with.
 *
 * Both builders sit wherever a chart can, by one rule: at the root, or in a
 * mark position (`.mark(...)`, a combinator's child), where an empty scope
 * binds the rows of the partition it sits in ({@link inScope}, which
 * `resolveMarkResult` applies wherever a mark position resolves its child).
 * So each also says whether it is an empty scope (`usesPreviousLayerMarks`),
 * binds data to it (`inScope` for a partition's rows, `withData` for a
 * `.layer(...)` chain's previous tier's marks), and resolves into an
 * enclosing scope's registry (`withLayerContext`).
 *
 * The two bindings differ in one way: what a relational mark placed directly
 * in the empty scope's `.mark(...)` does. Over rows it fuses (it draws its
 * own anchors); over the previous tier's marks it connects them. Which one an
 * empty scope gets is known only where it is bound, so `ChartBuilder.mark`
 * defers that decision to the binding (#1232).
 *
 * The methods are `declare`d (their bodies come from `attachBuilderTerminals`
 * below) so the terminal list stays defined in exactly one place. Their
 * options also take the build-in clock's (`BuildClockOptions`), which
 * `resolveForRender` reads.
 */
export abstract class RenderableBuilder {
  abstract resolve(): Promise<GoFishNode>;
  abstract renderMeta(): RenderMeta;
  /** True when this builder's rows are the enclosing scope's: an empty
   *  `chart()`, or a chain whose first tier is one. */
  abstract usesPreviousLayerMarks(): boolean;
  /** A copy of this builder with the previous `.layer(...)` tier's marks bound
   *  to its empty scope. A relational mark in that scope connects them. */
  abstract withData(data: unknown): RenderableBuilder;
  /** A copy of this builder that resolves into `layerContext`. */
  abstract withLayerContext(layerContext: LayerContext): RenderableBuilder;

  /** This builder in a mark position whose partition holds `rows`: an empty
   *  scope binds them, and a relational mark in it fuses over them; any other
   *  builder keeps its own data. */
  abstract inScope(rows: unknown): RenderableBuilder;

  declare render: TerminalMethods<BuildClockOptions>["render"];
  declare toSVG: TerminalMethods<BuildClockOptions>["toSVG"];
  declare toSVGElement: TerminalMethods<BuildClockOptions>["toSVGElement"];
  declare save: TerminalMethods<BuildClockOptions>["save"];
  declare toDisplayList: TerminalMethods<BuildClockOptions>["toDisplayList"];
}

/** Everything a `ChartBuilder` carries. The builder is immutable: every
 *  chaining method copies this state with one field changed (`with`). */
type ChartBuilderState<TInput, TOutput> = {
  data: TInput;
  options?: Choosable<ChartOptions>;
  operators: Operator<any, any>[];
  /** A mark, or a chart or chain in the mark position (resolved by
   *  `resolveMarkResult` against each partition's rows). */
  finalMark?: Mark<TOutput> | RenderableBuilder | Choice<MarkChild>;
  layerContext: LayerContext;
  nodeZOrder?: number;
  nodeHidden?: boolean;
  nodeName?: string;
};

export class ChartBuilder<TInput, TOutput = TInput> extends RenderableBuilder {
  private readonly state: ChartBuilderState<TInput, TOutput>;

  constructor(state: ChartBuilderState<TInput, TOutput>) {
    super();
    this.state = state;
  }

  /** A copy of this builder with some state replaced. */
  private with(
    patch: Partial<ChartBuilderState<TInput, TOutput>>
  ): ChartBuilder<TInput, TOutput> {
    return new ChartBuilder({ ...this.state, ...patch });
  }

  /** {@link with}, carrying none of this chart's name, z-order or hiding:
   *  the same chart drawn again, whose node another holds them for. */
  private undressed(
    patch: Partial<ChartBuilderState<TInput, TOutput>>
  ): ChartBuilder<TInput, TOutput> {
    return this.with({
      ...patch,
      nodeName: undefined,
      nodeZOrder: undefined,
      nodeHidden: undefined,
    });
  }

  // flow accumulates operators and returns a new builder for chaining
  flow<T1>(op1: Operator<TInput, T1>): ChartBuilder<TInput, T1>;
  flow<T1, T2>(
    op1: Operator<TInput, T1>,
    op2: Operator<T1, T2>
  ): ChartBuilder<TInput, T2>;
  flow<T1, T2, T3>(
    op1: Operator<TInput, T1>,
    op2: Operator<T1, T2>,
    op3: Operator<T2, T3>
  ): ChartBuilder<TInput, T3>;
  flow<T1, T2, T3, T4>(
    op1: Operator<TInput, T1>,
    op2: Operator<T1, T2>,
    op3: Operator<T2, T3>,
    op4: Operator<T3, T4>
  ): ChartBuilder<TInput, T4>;
  flow<T1, T2, T3, T4, T5>(
    op1: Operator<TInput, T1>,
    op2: Operator<T1, T2>,
    op3: Operator<T2, T3>,
    op4: Operator<T3, T4>,
    op5: Operator<T4, T5>
  ): ChartBuilder<TInput, T5>;
  flow<T1, T2, T3, T4, T5, T6>(
    op1: Operator<TInput, T1>,
    op2: Operator<T1, T2>,
    op3: Operator<T2, T3>,
    op4: Operator<T3, T4>,
    op5: Operator<T4, T5>,
    op6: Operator<T5, T6>
  ): ChartBuilder<TInput, T6>;
  flow<T1, T2, T3, T4, T5, T6, T7>(
    op1: Operator<TInput, T1>,
    op2: Operator<T1, T2>,
    op3: Operator<T2, T3>,
    op4: Operator<T3, T4>,
    op5: Operator<T4, T5>,
    op6: Operator<T5, T6>,
    op7: Operator<T6, T7>
  ): ChartBuilder<TInput, T7>;
  flow(...ops: Operator<any, any>[]): ChartBuilder<TInput, any> {
    ops.forEach((op) => rejectChoices(op, "a .flow(...) step"));
    return this.with({
      operators: [
        ...this.state.operators,
        ...ops.flatMap(expandComposedOperator),
      ],
    });
  }

  // mark stores the mark and returns a new builder for chaining. A nested
  // `ChartBuilder` may be passed directly instead of a `(data) => Chart(...)`
  // callback (issue #243): an empty-scope child (`chart()` / `chart(options)`)
  // inherits the incoming partition datum; a child with its own data is drawn
  // as-is per partition. A `.layer(...)` chain goes through the same path
  // (#1181): a chain whose first tier is an empty scope binds that tier to
  // the partition, and every later tier sees the previous tier's marks, as
  // at the root.
  //
  // Blank-fusion sugar: a relational mark (`line()`/`ribbon()`) placed
  // directly here elaborates to an invisible anchor tier plus a connector
  // tier —
  //
  //   .mark(R(opts))  ⇒  .mark(blank(anchor(opts))).layer(R(opts))
  //
  // `createRelationalMark` (chart.ts) tags every bag-form / by-split-form
  // mark it produces with `__relationalFusable = { opts, makeAnchor }` —
  // never the pairwise `{from, to}` form, which already consumes ref-bearing
  // rows directly in `.mark()` position and keeps its existing (unfused)
  // meaning. `makeAnchor()` is a pre-bound `blank({w, h, emX, emY})` call (the
  // anchor-key subset of `opts`); the connector tier is simply `mark` AS
  // GIVEN — the factory's `produce` only reads the fields it knows about, so
  // the leftover spatial keys are inert there. Any `.name()`/`.label()`/
  // `.zOrder()` already chained onto `mark` rides along unchanged and applies
  // to the CONNECTOR; the anchor tier gets `LayerBuilder`'s usual
  // auto-naming. This returns a `LayerBuilder`, not a `ChartBuilder` — like
  // the explicit two-tier form it desugars to, the result supports further
  // `.layer(...)` chaining and the render/toSVG/... terminals, but not
  // `ChartBuilder`-only methods (`.name()` on the chart itself, further
  // `.mark()`/`.flow()`) or use as a nested `.layer(...)` tier.
  //
  // The overloads say this in the types: only a `RelationalMark` can fuse, so
  // only it gets the `ChartBuilder | LayerBuilder` result (fusion also
  // depends on `hasOwnFlow()`, which the types do not track). Every other
  // mark returns this `ChartBuilder`, so `.name(...)` stays available on it.
  //
  // An empty scope (`chart()`) does not know its data yet, so it cannot
  // decide (#1232). Bound to a partition's rows in a mark position
  // (`inScope`), the rows need anchors and the mark fuses; bound to the
  // previous tier's marks by `.layer(...)` (`withData`), it connects them. So
  // here the mark is kept as given, and the binding decides: `inScope`
  // replays this call once the rows are bound, and `withData` checks the
  // mark the way a chart over refs is checked here (`rejectUnfusedOptions`).
  mark(mark: RelationalMark): ChartBuilder<TInput, TOutput> | LayerBuilder;
  mark(
    mark:
      | Mark<TOutput>
      | ChartBuilder<any, any>
      | LayerBuilder
      | Choice<MarkChild>
  ): ChartBuilder<TInput, TOutput>;
  mark(
    mark:
      | Mark<TOutput>
      | ChartBuilder<any, any>
      | LayerBuilder
      | Choice<MarkChild>
  ): ChartBuilder<TInput, TOutput> | LayerBuilder {
    // A chart or chain is the mark itself, as in any mark position. So is a
    // choice among marks: `resolveMarkResult` resolves the alternative the
    // build's straightline spec gives it.
    if (mark instanceof Choice) {
      // A relational mark (a line, a ribbon) over this chart's own rows
      // fuses with the chart, which becomes a chain (below). A choice in the
      // mark position is made once for every item, so it cannot hold one
      // that would fuse; a choice between whole charts can. Over marks
      // already drawn (refs, an empty `chart()` tier) nothing fuses, so a
      // relational alternative is fine there.
      if (
        this.hasOwnFlow() &&
        !this.usesPreviousLayerMarks() &&
        mark.values.some((a) => (a as any)?.__relationalFusable !== undefined)
      )
        throw new Error(
          `[gofish] ${mark.kind}: a relational mark (line, ribbon, ...) connects ` +
            "the chart's items, so it cannot be an alternative of " +
            `.mark(${mark.kind}([...])). Choose between whole charts instead: ` +
            `layer([${mark.kind}([chart(rows).flow(...).mark(line(...)), ...])]).`
        );
      return this.with({ finalMark: mark });
    }
    if (mark instanceof RenderableBuilder)
      return this.with({ finalMark: mark });

    // Only fuse when this chart's data is genuine per-row data that still
    // needs anchors drawn for it. The OTHER well-established bag-form usage —
    // a relational mark applied directly to a bag of ALREADY-drawn refs, e.g.
    // `chart(selectAll("bars")).flow(group({by})).mark(ribbon(opts))` (the
    // ribbon connects the existing bars) or an empty-scope `chart()` tier
    // inheriting the previous tier's marks inside `.layer(...)` — has nothing
    // to anchor: the incoming data already IS (or will become) the refs bag
    // the connector reads. `hasOwnFlow()` is exactly "this chart was built
    // from genuine row data flowing through its own operators" — see its doc
    // comment, shared with the `.layer()` fusion guard below. An empty scope
    // defers the decision to its binding (see above).
    const fusable = (mark as any)?.__relationalFusable as
      | RelationalFusable
      | undefined;
    if (fusable && this.usesPreviousLayerMarks())
      return this.with({ finalMark: mark });
    if (fusable && this.hasOwnFlow()) {
      // Default grouping (issue #752): this mark fuses over THIS chart's own
      // flow, so a default split/travel-direction can be computed from its
      // operators. The mark's own opts still carry `h`/`w` here — the anchor
      // tier `fusable.makeAnchor()` below hasn't split them off yet — so no
      // separate anchor-opts argument is needed (they're the same object).
      applyDefaultRelational(fusable, this.state.operators, undefined);
      return this.mark(fusable.makeAnchor() as unknown as Mark<TOutput>).layer(
        mark as Mark<any>
      );
    }

    // Fusion was skipped — this mark connects existing marks (a chart whose
    // data is already refs).
    rejectUnfusedOptions(fusable);
    return this.with({ finalMark: mark });
  }

  /**
   * Name this chart's resolved node so it can be referenced — both by a
   * `.relate(...)` callback on an enclosing `layer([...])` (which resolves
   * names with the same lookup as `ref`) and by a cross-chart
   * `selectAll(name)` / `ref(name)`. Mirrors the `.name(...)` wrapper on marks.
   */
  name(layerName: string): ChartBuilder<TInput, TOutput> {
    return this.with({ nodeName: layerName });
  }

  /**
   * End this flow in anchors, for a mark's `.anchors({ ... })`:
   * `flow(...).anchor({ at, size, alignment })` is `chart({ axes: false })
   * .flow(...).mark(blank({ h: size }))` (`w` on a y edge), with the edge
   * of the mark the anchors are laid out along (`at`) and where they sit in
   * its length (`alignment`), as `attach` takes them. The chart draws no
   * axes: a row of hidden marks has nothing to label. `.anchors` reads it
   * (`anchorsMark` in attach.ts); it is not a chart on its own.
   */
  anchor(sink: AnchorSinkOptions): AnchorSink {
    return {
      ...sink,
      flow: this.with({ options: { ...this.state.options, axes: false } }),
    };
  }

  /**
   * Stack another tier over this one. `child` is usually its own `Chart(...)`
   * pipeline; an empty `Chart()` scope (no data) inherits *this* tier's marks (so
   * `.layer(Chart().flow(group({by})).mark(ribbon()))` connects what you just
   * drew), while `Chart(table)` drives the tier from another dataset (resolve
   * back into the chart with `resolve(..., { from: selectAll(...) })`).
   *
   * `child` may instead be a bare `Mark` (e.g. `text({...})`, `rect({...})`) — a
   * *component-level annotation tier*: a datumless overlay resolved against the
   * shared layer context (so a `.name(...)`-tagged annotation still registers)
   * with no data pipeline of its own. Use it for threshold rules, captions, and
   * other chrome that doesn't map over data.
   *
   * Returns a `LayerBuilder` so tiers keep chaining: `.layer(a).layer(b)`. Sugar
   * for the manual `layer([this, child])` + `selectAll` wiring.
   *
   * Default grouping (issue #752): a bare relational-mark tier (`child` is a
   * `Mark` tagged `__relationalFusable` by `createRelationalMark` — e.g.
   * `.mark(blank({h})).layer(ribbon({}))`) always consumes THIS tier's
   * produced marks as the bag it connects (see the class doc on
   * `LayerBuilder`), so a default split/travel-direction is computed from
   * this tier's flow here too — the SAME computation `.mark()`'s fusion
   * rewrite runs, just over the explicit two-tier form instead of the
   * `.mark(R(...))` sugar that elaborates to it. `anchorOpts` is the
   * `__serialize.opts` of this tier's own mark (e.g. `blank({h:"count"})`) so
   * step 2 of the travel-axis rule can see a data-driven `h`/`w` that lives
   * on the anchor rather than on the connector.
   *
   * Guarded to THIS tier's own flow, not a nested one (`hasOwnFlow()`, the
   * same boundary `.mark()`'s fusion guard uses). A
   * `chart().flow(group({by})).mark(line())` tier passed as `child` is a
   * `ChartBuilder`, not a bare `Mark`, so the `typeof child === "function"`
   * check already excludes it — that nested idiom stays untouched.
   */
  layer(child: LayerTier): LayerBuilder {
    this.defaultRelationalTier(child);
    return new LayerBuilder([this, child]);
  }

  /** Compute the default grouping of a bare relational-mark tier layered over
   *  this tier (see `layer`), or, when this tier has no flow of its own to
   *  name, reject the tier's `along` (`rejectAlongWithoutFlow`). A no-op for
   *  any other tier. */
  private defaultRelationalTier(child: LayerTier): void {
    const fusable =
      typeof child === "function"
        ? ((child as any).__relationalFusable as RelationalFusable | undefined)
        : undefined;
    if (fusable === undefined) return;
    if (this.hasOwnFlow()) {
      const anchorOpts = wireOf(this.state.finalMark)?.opts as
        | Record<string, any>
        | undefined;
      applyDefaultRelational(fusable, this.state.operators, anchorOpts);
    } else {
      rejectAlongWithoutFlow(fusable);
    }
  }

  /**
   * Offer this tier the temporal tier of `root`, the enclosing chart's root
   * tier: the last `time.sequence(...)` in its flow, if any.
   *
   * A layered tier already sees the previous tier's MARKS as its scope; the
   * clock those marks are keyframes of is part of the same scope, and a tier
   * written as `chart(selectAll("kf")).flow(group({by})).mark(time.transition())`
   * has no flow of its own to find it in. So `LayerBuilder` hands it down, the
   * same way it hands down the refs bag. A tier that owns a sequence of its
   * own keeps it (`applyDefaultRelational` sets the tier's own sequence over
   * whatever was adopted), and a transition given an explicit `at` ignores
   * this anyway (see `time.transition`), so an inherited tier never overrides
   * something written down.
   */
  adoptTimeTier(root: ChartBuilder<any, any>): void {
    const tier = findTimeTier(root.state.operators);
    if (tier === undefined) return;
    const fusable = (this.state.finalMark as any)?.__relationalFusable as
      | RelationalFusable
      | undefined;
    if (fusable?.temporal && fusable.inferred.time === undefined) {
      fusable.inferred.time = tier;
    }
  }

  /** True when this builder is an empty `Chart()` scope (its data defers to the
   *  previous tier's marks). Used by `LayerBuilder` to wire the chain. */
  usesPreviousLayerMarks(): boolean {
    return (this.state.data as unknown) === PREVIOUS_LAYER_MARKS;
  }

  /** True when this builder was built from genuine row data flowing through
   *  its own operators — i.e. NOT an empty-scope `Chart()` tier
   *  (`usesPreviousLayerMarks()`) and NOT built over a selection
   *  (`chart(ref(...))` or `chart(selectAll(...))`). This is
   *  the "current
   *  chart's own flow" boundary shared by both relational-mark default-
   *  grouping fusion guards (issue #752): `.mark()`'s (fuse a bare relational
   *  mark into an anchor + connector) and `.layer()`'s (compute the default
   *  split/travel-direction for a bare relational-mark tier). */
  private hasOwnFlow(): boolean {
    // A selection is what `isSelection` says (a refs bag a tier binds at
    // resolve time is caught by `usesPreviousLayerMarks()`).
    return !this.usesPreviousLayerMarks() && !isSelection(this.state.data);
  }

  /** A copy of this builder with its data replaced — used by `LayerBuilder` to
   *  bind an empty `Chart()` scope to the previous tier's marks. A relational
   *  mark kept for the binding to decide (see `mark`) connects them, so it is
   *  checked as one over refs is. */
  withData(data: TInput): ChartBuilder<TInput, TOutput> {
    rejectUnfusedOptions(this.deferredRelational());
    return this.with({ data });
  }

  /** This builder in a mark position whose partition holds `rows` (see
   *  `RenderableBuilder.inScope`). An empty scope binds them, and the mark it
   *  kept for its binding to decide (see `mark`) is attached again over the
   *  rows, so a relational mark fuses: the result is then the fused
   *  `LayerBuilder`. */
  inScope(rows: unknown): ChartBuilder<TInput, TOutput> | LayerBuilder {
    if (!this.usesPreviousLayerMarks()) return this;
    const bound = this.with({ data: rows as TInput, finalMark: undefined });
    const mark = this.state.finalMark;
    return mark === undefined ? bound : bound.mark(mark as Mark<TOutput>);
  }

  /** The relational mark an empty scope kept for its binding to decide (see
   *  `mark`), if it has one. */
  private deferredRelational(): RelationalFusable | undefined {
    if (!this.usesPreviousLayerMarks()) return undefined;
    return (this.state.finalMark as any)?.__relationalFusable;
  }

  /** The registry key of this tier's marks, if its mark is named. The
   *  alternatives of a choice are one tier's mark, so they share a name. */
  private markName(): string | symbol | undefined {
    const { finalMark } = this.state;
    const names = (
      finalMark instanceof Choice ? finalMark.values : [finalMark]
    ).map((m) => layerKey((m as any)?.__layerName));
    if (new Set(names).size > 1)
      throw new Error(
        "[gofish] firstFit: the alternatives of a chart's mark have " +
          "different names, so its marks could not be found by one. " +
          "Give each the same .name(...)."
      );
    return names[0];
  }

  /** Ensure this tier's mark carries a name so a later tier can `selectAll` its
   *  nodes. Returns the (possibly renamed) builder and the registry key its
   *  marks are filed under (`layerKey`) — an existing `.name(...)`, a string or
   *  a `createName` token, wins; otherwise a fresh token is applied to the
   *  mark. The registry files a token under its own symbol, so no string
   *  `selectAll` or `ref`, and no other tier, reaches the tier's marks.
   *
   *  TODO(#905): the token is still written into the marks' `_name`, where
   *  its tag answers to the string "__gofish_layer" in a tree lookup. The
   *  tier needs only the registry (the data channel); filing the marks there
   *  without a tree name would leave `_name` to user names alone. */
  ensureNamedMark(): {
    builder: ChartBuilder<TInput, TOutput>;
    name: string | symbol;
  } {
    if (this.state.finalMark === undefined) {
      throw new Error(
        ".layer(Chart()): the previous tier has no .mark() to inherit — add a " +
          "mark to the previous tier, or give the layer's Chart() its own data."
      );
    }
    const existing = this.markName();
    if (existing !== undefined) {
      return { builder: this, name: existing };
    }
    const autoName = createName("__gofish_layer");
    // A mark is any function from a datum to a node; the `.name` modifier is
    // on the ones the mark factories build. A plain function gets it here, on
    // a wrapper, so the caller's function is left as it was.
    const finalMark = this.state.finalMark as any;
    const nameable =
      typeof finalMark === "function" && typeof finalMark.name === "function"
        ? finalMark
        : nameableMark((async (d, key, layerContext) => {
            const node = await resolveMarkResult(
              finalMark,
              markContext(layerContext),
              d,
              key
            );
            // The rows it is drawn from, as a factory's mark records them.
            node.datum ??= datumOfInput(d as unknown[]);
            return node;
          }) as Mark<TOutput>);
    const named = nameable.name(autoName) as Mark<TOutput>;
    // Swap the mark in directly instead of re-entering `mark()`: `named` can
    // still carry `__relationalFusable`, and fusion was already decided (and
    // skipped) when this mark was first attached.
    return {
      builder: this.with({ finalMark: named }),
      name: layerKey(autoName)!,
    };
  }

  /** The chart-level config every terminal threads through to the node.
   *  `LayerBuilder` delegates to the root tier's, so a `.layer()` chain
   *  inherits it. */
  renderMeta(): RenderMeta {
    const options = this.options();
    return {
      // The outermost chart's axes, which the render's own `axes` overrides.
      // A chart draws its axes unless told not to. A bare node rendered
      // without a chart (`gofish(...)`, a combinator's `.render`) keeps the
      // render default of no axes (see `layout` in gofish.tsx).
      // A choice of options is kept as a choice of axes: the render reads
      // every alternative's (`runLayout`), then takes the same one.
      axes: axesOf(this.state.options),
      legend: options?.legend,
      coord: options?.coord,
      padding: options?.padding,
    };
  }

  /** The chart's options in the straightline spec it is built as: a
   *  `firstFit` among them, or in one of them, replaced by its alternative
   *  (`choice/firstFit.ts`). */
  private options(): ChartOptions | undefined {
    return straightline(
      this.state.options,
      this.state.layerContext.straightline
    );
  }

  /** Build this chart's node: its nodes ({@link resolveNodes}) in its frame
   *  ({@link frameNodes}). */
  resolve(): Promise<GoFishNode> {
    return this.inItsSolve(this.state.layerContext, () => this.resolveHere());
  }

  /** Run `build`, which builds this chart's node. A chart that states what to `minimize`
   *  is the root of its own solve, so the decisions met in it are settled by
   *  it. */
  inItsSolve(
    { straightline: line }: LayerContext,
    build: () => Promise<GoFishNode>
  ): Promise<GoFishNode> {
    return this.statesCost() && line !== undefined
      ? line.solving(build)
      : build();
  }

  /** Whether the options state what to `minimize`, or one of a choice among them does. The
   *  choice is itself part of the solve, so it cannot say whether there is one. */
  private statesCost(): boolean {
    return someAlternative(
      this.state.options,
      ["minimize"],
      (terms) => terms !== undefined
    );
  }

  private async resolveHere(): Promise<GoFishNode> {
    // The options' choices are met where the chart is written, before the
    // chart is (`resolveNodes`), also when its rows come later.
    this.options();
    if (this.domainSource() !== undefined)
      return this.dressNode(
        await lateNode((stand) => this.overDomainRows(stand).resolve())
      );
    // The example picks among the nodes the mark drew, which a name lists.
    const self = this.hangsExample() ? this.ensureNamedMark().builder : this;
    return self.frameNodes(await self.resolveNodes());
  }

  /** The `domain(...)` this chart is drawn over, if it is one: its rows
   *  are known only once the render fixes its scales, so the chart builds
   *  to a stand-in the render fills (`legends/domainSource.ts`). */
  domainSource(): DomainSource | undefined {
    const data = this.state.data as unknown;
    return data instanceof DomainSource ? data : undefined;
  }

  /** This chart over the rows its `domain(...)` reads at `stand`, which
   *  holds the chart's name, z-order and hiding, so the chart over the rows
   *  carries none of them. */
  overDomainRows(stand: GoFishNode): ChartBuilder<TInput, TOutput> {
    const source = this.domainSource()!;
    return this.undressed({
      data: source.rows(scaleAt(stand, source.name)) as TInput,
    });
  }

  /** This chart's nodes, before its frame: its mark's content, then the
   *  transitions it draws over its marks. Named marks tag themselves during
   *  resolution and are collected into `layerContext` by the post-resolve
   *  walk below.
   *
   *  Under a `time.sequence` a mark may chain `.transition({ update })`. The
   *  tier then draws, for each tween chained on its marks (`chainedUpdates`),
   *  a `time.transition()` over them: the chained spelling of
   *  `.mark(m).layer(update.layer())`. The transition reads the tier's marks
   *  by name, as a tier layered next reads them, so a sequenced tier's mark
   *  is always named. It is drawn inside the tier's own frame, so a
   *  `.layer(...)` chained next still takes the tier's marks as its scope,
   *  and the tier's coordinate space holds both. */
  async resolveNodes(): Promise<GoFishNode[]> {
    if (!this.state.finalMark) {
      throw new Error("Cannot resolve: no mark specified. Call .mark() first.");
    }
    // The chart's options are written before its flow and its mark, so a
    // choice among them is met first: with several choices, the one written
    // later gives way first (`Straightline.next`). Reading them again later
    // (`frameNodes`, `renderMeta`) takes the same alternative.
    this.options();
    if (findTimeTier(this.state.operators) === undefined) {
      return this.resolveNamed(undefined);
    }
    const { builder, name } = this.ensureNamedMark();
    return builder.resolveNamed(name);
  }

  /** `resolveNodes`, with the name this tier's mark carries when it draws a
   *  transition over its marks. */
  private async resolveNamed(
    name: string | symbol | undefined
  ): Promise<GoFishNode[]> {
    // An operator hands the mark it wraps to `resolveMarkResult`, so a chart
    // or chain in the mark position passes through the flow as a mark does.
    let composedMark = this.state.finalMark as Mark<any>;
    for (const op of this.state.operators.toReversed()) {
      composedMark = await op(composedMark);
    }

    const data = await this.resolveData();

    const content = await resolveMarkResult(
      composedMark,
      this.state.layerContext,
      data
    );

    // File the content's named marks in layerContext.
    collectLayerRegistrations(content, this.state.layerContext);
    // The chart's marks, apart from the transitions it draws over them: a
    // label of a mark here is a text on them (`GoFishNode._chartContent`).
    content._chartContent = true;

    // The transitions this tier draws over its marks (see `resolve`).
    const marks = name === undefined ? [] : this.state.layerContext.get(name);
    const transitions: GoFishNode[] = [];
    for (const update of chainedUpdates(marks)) {
      const tier = update.layer() as Mark<any>;
      this.defaultRelationalTier(tier);
      transitions.push(
        await resolveMarkResult(
          tier(
            marks.map((n) => ref({ __ref: n })) as any,
            undefined,
            this.state.layerContext
          ),
          this.state.layerContext
        )
      );
    }

    const nodes = [content, ...transitions];
    // A flow with a `time.sequence` plays DATA time: its marks enter and
    // leave with the data, so the build-in only checks this tier's
    // transitions against that clock (`src/animation/install.ts`).
    if (findTimeTier(this.state.operators) !== undefined)
      nodes.forEach(markDataTime);
    return nodes;
  }

  /** `nodes` framed as this chart ({@link frameChart}), with the chart's
   *  z-order and name. `LayerBuilder` frames every tier's
   *  nodes as its root chart. */
  async frameNodes(nodes: GoFishNode[]): Promise<GoFishNode> {
    const node = this.dressNode(
      await frameChart(
        this.options() ?? {},
        nodes,
        this.statesCost()
          ? this.state.layerContext.straightline?.solvingFor
          : undefined
      )
    );
    if (this.hangsExample()) {
      const { layerContext } = this.state;
      const name = this.markName();
      node._drawnMarks = {
        // The name may be the user's, and another chart's marks share it.
        nodes: layerContext.get(name!).filter((n) => isInside(n, node)),
        again: (datum) => {
          const { coord } = this.options()!;
          return this.undressed({
            data: datum as TInput,
            operators: [],
            options: { coord, axes: false, legend: false },
            // A registry of its own, in the same straightline spec.
            layerContext: new LayerContext(
              undefined,
              layerContext.registrar,
              layerContext.straightline
            ),
          }).resolve();
        },
      };
    }
    return node;
  }

  /** Whether this chart's legend block is hung on an example of its mark. */
  private hangsExample(): boolean {
    const legend = this.options()?.legend;
    return typeof legend === "object" && legend.example !== undefined;
  }

  /** `result` with this chart's z-order, hiding and name. */
  dressNode(result: GoFishNode): GoFishNode {
    if (this.state.nodeZOrder !== undefined) {
      result.zOrder(this.state.nodeZOrder);
    }
    if (this.state.nodeHidden !== undefined) {
      result.hidden(this.state.nodeHidden);
    }

    // A user-chained `.name(...)` names the resolved node so it's a valid
    // `.relate(...)` target on an enclosing layer (looked up by `_name`)
    // and resolvable via cross-chart `selectAll`/`ref`. `stashLayerName` keeps
    // serialize detection consistent with named marks.
    if (this.state.nodeName !== undefined) {
      result.name(this.state.nodeName);
      stashLayerName(this, this.state.nodeName);
      this.state.layerContext.register(this.state.nodeName, result);
    }

    return result;
  }

  /** The data this chart's mark gets, resolved where it enters. A selection
   *  (`ref`/`selectAll`, or a list of `selectAll`s, one after another)
   *  resolves to its list of refs. A list, of rows or of
   *  those refs, is typed with the column types it carries (`typed`, plus the
   *  time columns inferred from `Date` values): a copy carrying them, which
   *  every operator reads off the data it splits. An empty scope has no data
   *  of its own: inside `.layer(...)` it is given the previous tier's marks
   *  (`withData`) before it resolves, so it reaches here only when rendered
   *  on its own, and its mark gets the empty scope as it is. */
  private async resolveData(): Promise<unknown> {
    if (this.usesPreviousLayerMarks()) return this.state.data;
    if (this.domainSource() !== undefined)
      throw new Error(
        "[gofish] a chart of domain(...) is drawn in a figure, where a " +
          "scale exists for it to read: place it beside the chart it reads."
      );
    if (!isSelection(this.state.data))
      return applySchema(this.state.data as any);
    // A list of refs stands for the rows of the marks it names: its columns'
    // domains are over those rows.
    const refs = selectionsOf(this.state.data).flatMap((selection) =>
      resolveRefData(selection, this.state.layerContext)
    );
    return applySchema(refs as any, undefined, rowsReached(refs));
  }

  withLayerContext(layerContext: LayerContext): ChartBuilder<TInput, TOutput> {
    return this.with({ layerContext });
  }

  zOrder(value: number): ChartBuilder<TInput, TOutput> {
    return this.with({ nodeZOrder: value });
  }

  /** Lay the whole chart out, axes and legend included, and paint none of
   *  it (`GoFishNode.hidden`). Its marks can still be read by name. */
  hidden(value = true): ChartBuilder<TInput, TOutput> {
    return this.with({ nodeHidden: value });
  }
}

// `ref(...)` and `selectAll(...)` are typed as a single `GoFishRef` but
// resolve, as chart data, to a `GoFishRef[]` (one ref per matching named node;
// exactly one for `ref`), and so does a list of `selectAll(...)`s. This overload
// teaches the builder that selection data flows downstream as a list, so
// `chart(selectAll("bars"))` typechecks without a cast. The list is typed
// non-empty, which rows typed `any[]` do not match.
export function chart(
  data: GoFishRef | [GoFishRef, ...GoFishRef[]],
  options?: Choosable<ChartOptions>
): ChartBuilder<GoFishRef[], GoFishRef[]>;
// Empty scope: `Chart()` / `Chart(options)` (no data) inherits its data from the
// enclosing context — the previous tier's marks inside `.layer(...)`, or the
// incoming partition datum when used directly as a `.mark(...)` (issue #243).
// Listed before the data overload so a lone options object types as options,
// matching the runtime `isChartOptions` check below. Data does not match it:
// an array shares no key with `ChartOptions`.
export function chart(
  options?: Choosable<ChartOptions>
): ChartBuilder<any, any>;
export function chart(
  data: DomainSource,
  options?: Choosable<ChartOptions>
): ChartBuilder<Record<string, unknown>[], Record<string, unknown>[]>;
export function chart<T>(
  data: T,
  options?: Choosable<ChartOptions>
): ChartBuilder<T, T>;
export function chart<T>(
  dataOrOptions?: T | Choosable<ChartOptions>,
  options?: Choosable<ChartOptions>
): ChartBuilder<any, any> {
  // Disambiguate `chart(options)` from `chart(data)`: chart data is always an
  // array or a ref, never a bare options-shaped object, so a lone first arg
  // whose keys are all ChartOptions keys is options for an empty scope. (No
  // real call passes a single plain datum object as data.)
  if (dataOrOptions instanceof Choice && !isChartOptions(dataOrOptions))
    rejectChoices(dataOrOptions, "the data of chart()");
  const emptyScope =
    arguments.length === 0 ||
    (options === undefined && isChartOptions(dataOrOptions));
  const resolvedData = emptyScope ? PREVIOUS_LAYER_MARKS : (dataOrOptions as T);
  const resolvedOptions = emptyScope
    ? (dataOrOptions as Choosable<ChartOptions> | undefined)
    : options;
  // A choice of options is checked one alternative at a time.
  const opts =
    resolvedOptions instanceof Choice
      ? resolvedOptions.map((o) => checkedChartOptions(o)!)
      : checkedChartOptions(resolvedOptions);
  return new ChartBuilder<any, any>({
    data: resolvedData,
    options: opts,
    operators: [],
    layerContext: new LayerContext(),
  });
}

/** The `axes` of a chart's options, which draws both by default. */
const axesOf = (
  options: Choosable<ChartOptions> | undefined
): Choosable<AxesOptions> =>
  options instanceof Choice
    ? options.map((o) => o?.axes ?? true)
    : (options?.axes ?? true);

/** `flow(...ops)` is `chart().flow(...ops)`: a chart with no data of its
 *  own, which takes the rows of the place it sits in. */
export function flow(...ops: Operator<any, any>[]): ChartBuilder<any, any> {
  return (chart() as any).flow(...ops);
}

/** `anchor({ at, size, alignment })` is `flow().anchor(...)`: one anchor for
 *  the whole mark. */
export function anchor(sink: AnchorSinkOptions): AnchorSink {
  return flow().anchor(sink);
}

const CHART_OPTION_KEYS = new Set([
  "w",
  "h",
  "coord",
  "axes",
  "grid",
  "legend",
  "padding",
  "background",
  "scales",
  "effect",
  "minimize",
]);

/** A chart's options as the builder keeps them: a strategy kind used bare
 *  read as its value, and the options checked. */
function checkedChartOptions(
  options: ChartOptions | undefined
): ChartOptions | undefined {
  const opts = withKindValues(options);
  rejectChoices(opts, "chart()", Frontend.t.ref("ChartOptions"));
  // The chart's color goes in `scales` (#1324).
  if (opts !== undefined && "color" in opts)
    throw new Error(
      "chart: the color option is gone; a color range goes in `scales`: " +
        "{ scales: { species: { color: Color.palette(...) } } } for one " +
        "column, or { scales: { discrete: { color: Color.palette(...) } } } " +
        "and { scales: { continuous: { color: Color.gradient(...) } } } for " +
        "every column of that kind of values."
    );
  // A null or undefined `scales` is no option.
  if (opts?.scales != null) {
    checkScales(opts.scales, "chart", "chart({ scales })");
  }
  checkMinimize(opts?.minimize, "chart");
  return opts;
}

/** True when `x` is an options-shaped object (used to tell `chart(options)`
 *  from `chart(data)` — see the disambiguation note in `chart`). An empty
 *  object reads as (empty) options. */
function isChartOptions(x: unknown): x is Choosable<ChartOptions> {
  if (x instanceof Choice) return x.values.every(isChartOptions);
  if (x === null || typeof x !== "object") return false;
  if (Array.isArray(x) || x instanceof GoFishRef) return false;
  return Object.keys(x).every((k) => CHART_OPTION_KEYS.has(k));
}

/**
 * A chart's node: a `layer` with the chart's options over one layer of
 * `children`, its content. The layer picks out what it needs (`coord`, `axes`,
 * `padding`, and the dims, which size it), so this is the whole bag rather
 * than a key list. A chart is where its axes are drawn (#1114 step 6): they
 * go around it, sized or not, and read their datums in its frame (#1257).
 * Every node the chart draws (its marks, their transitions, the tiers of a
 * `.layer()` chain) is in that one content layer, so they all share the axes
 * it draws. The chart's own `axes` option (default `true`) is
 * stamped next to its box (`_chartAxes`), and applies at the chart.
 *
 * DECLARED SHORTCUT (#1110): a coord's own axes (the polar rings) read the
 * option as written, so a polar chart draws them only with an explicit
 * `axes`. Reading the stamped default there would draw rings on every pie
 * glyph and throw on every geo map (a fitted space has no rings yet).
 */
async function frameChart(
  options: ChartOptions,
  children: GoFishNode[],
  /** The solve it is the root of, if it is the root of one. */
  solve?: string
): Promise<GoFishNode> {
  const content = await Layer({}, children);
  content._chartContent = true;
  // The chart's effect is its own, checked and named as the chart's.
  const { effect, minimize, ...layerOptions } = options;
  const node = applyFilter(
    await Layer(layerOptions, [content]),
    displayFilter(effect, "chart({ effect })")
  );
  // A percent or fr length only where the chart's options take one.
  // TODO(#852, #1238): a percent padding around a polar or geo drawing
  // needs the room of the coordinate space's box, in its own units.
  checkLengths(
    Frontend.OPTION_TYPES.ChartOptions.type.kind === "object"
      ? Frontend.OPTION_TYPES.ChartOptions.type.fields
      : undefined,
    "chart",
    options as Record<string, unknown>
  );
  node._chartBox = true;
  node.costBox = { solve, minimize: checkMinimize(minimize, "chart") };
  node._chartAxes = options.axes ?? true;
  node._chartLegend = options.legend;
  if (options.coord === undefined) keyGuidesInScope(node, options);
  return node;
}

/**
 * A chart with no coord of its own keys its `axes` and `grid` by the axis
 * names around it, as a mark's `dims` are (`resolveAxisName`): `x` and `y`
 * anywhere, and inside a coord also the coord's names for them (`theta`,
 * `r`). They are resolved once those names are known (`resolveAliases`),
 * to `x` and `y`, and a name no coord around the chart declares is an
 * error there. Outside a coord the chart draws its axes by elaboration
 * (`axes/elaborate.tsx`), each on a side, so `at` and `grid`, which place
 * a coord's guides, are errors. Inside one, a nested chart's said guides
 * are the coord's to draw along the chart's box (`nestedGuides` in
 * coord.tsx).
 * TODO(#1290): Cartesian grid lines, and `at` on a Cartesian axis.
 */
function keyGuidesInScope(node: GoFishNode, options: ChartOptions): void {
  const { axes, grid } = options;
  if (axes === undefined && grid === undefined) return;
  const before = node._elaborateInAxisScope;
  node._elaborateInAxisScope = async (outer, inner) => {
    await before?.(outer, inner);
    const inCoord = outer.warpedBy !== undefined;
    const byAxis = <T>(
      opt: Record<string, T>,
      what: string
    ): { x?: T; y?: T } => {
      const [x, y] = keyBySlot(
        opt,
        2,
        (key, where) => resolveAxisName(outer, key, where),
        `[gofish] chart({ ${what} })`
      );
      return {
        ...(x !== undefined && { x }),
        ...(y !== undefined && { y }),
      };
    };
    const keyedAxes =
      typeof axes === "object" && axes !== null
        ? byAxis(axes as Record<string, AxisOptions>, "axes")
        : axes;
    if (!inCoord && typeof keyedAxes === "object")
      for (const [key, axis] of Object.entries(keyedAxes))
        if (typeof axis === "object" && axis?.at !== undefined)
          throw new Error(
            `[gofish] chart({ axes: { ${key}: { at } } }): at places an ` +
              `axis under a coord; a chart with no coord takes side.`
          );
    if (!inCoord && grid !== undefined && grid !== false)
      throw new Error(
        "[gofish] chart({ grid }): grid lines are drawn under a coord only."
      );
    const keyedGrid =
      typeof grid === "object" && grid !== null ? byAxis(grid, "grid") : grid;
    node._chartAxes = keyedAxes ?? true;
    node._saidGuides = { axes: keyedAxes, grid: keyedGrid };
  };
}

/**
 * A tier in a `.layer(...)` chain. Usually a full `Chart(...)` pipeline, but a
 * bare `Mark` (or an already-resolved `GoFishNode`) is a *mark tier* — a
 * component-level, datumless annotation overlay.
 */
export type LayerTier =
  | ChartBuilder<any, any>
  | LayerBuilder
  | Mark<any>
  | GoFishNode;

/**
 * A stack of chart tiers built by chaining `.layer(...)`. The previous tier's
 * marks are provided as UNIFORM scope to every tier: a `GoFishRef[]` bag of
 * the refs `.name(...)`-registered against the previous tier's produced
 * nodes. Consumption is decided entirely by what a tier's mark does with that
 * input — there is no dispatch on tier kind here:
 *   - an empty `Chart()` scope binds it as chart DATA (so its `.flow()`/
 *     `.mark()` pipeline runs over the bag, e.g. a nested `group()`);
 *   - a bare *relational* mark (`Mark<GoFishRef[]>`, e.g. `ribbon()`/`line()`
 *     used without `.mark()`) consumes it directly as the bag it connects;
 *   - a bare *leaf* mark (`rect`, `text`, …) ignores its datum argument for a
 *     literal-valued annotation, so receiving the bag instead of `undefined`
 *     is inert — it behaves exactly as before.
 * Tiers share one `layerContext` and resolve in order, so each tier's name
 * registrations land before the next tier's scope is read (mirrors the
 * manual `layer([...])` form).
 */
export class LayerBuilder extends RenderableBuilder {
  constructor(
    private readonly tiers: LayerTier[],
    /** The registry this builder's tiers register their names into. Empty (its
     *  own) unless an enclosing scope handed one down — see
     *  {@link withLayerContext}. */
    private readonly layerContext?: LayerContext
  ) {
    super();
  }

  /**
   * Resolve into an ENCLOSING scope's registry, the same way a `ChartBuilder`
   * tier does: the tiers still share ONE context (that is what makes each
   * tier's names visible to the next), but it is the caller's, so a
   * `.name(...)` inside this builder is findable from outside it — by a
   * sibling's `ref`/`selectAll`, or by the operator that took this builder as a
   * child. Without it a `LayerBuilder` used where a mark is taken would drop
   * its registrations on the floor.
   */
  withLayerContext(layerContext: LayerContext): LayerBuilder {
    return new LayerBuilder(this.tiers, layerContext);
  }

  /** Stack another tier; every tier is offered the previous tier's marks as
   *  scope (see the class doc for how consumption is decided). */
  layer(child: LayerTier): LayerBuilder {
    return new LayerBuilder([...this.tiers, child], this.layerContext);
  }

  /** True when the first tier is an empty `chart()` scope: the chain's rows
   *  are then the enclosing scope's, as for an empty `chart()` (#1181). */
  usesPreviousLayerMarks(): boolean {
    const first = this.tiers[0];
    return first instanceof ChartBuilder && first.usesPreviousLayerMarks();
  }

  /** A copy of this chain with `data`, the previous tier's marks of an
   *  enclosing `.layer(...)` chain, bound to its first tier, the one tier whose
   *  scope is the enclosing one. Every later tier keeps the previous tier's
   *  marks as its scope, so `previous-tier` keeps its one meaning. */
  withData(data: unknown): LayerBuilder {
    return new LayerBuilder(
      [this.rootChart().withData(data), ...this.tiers.slice(1)],
      this.layerContext
    );
  }

  /** This chain in a mark position whose partition holds `rows`: its first
   *  tier binds them as an empty `chart()` does (`ChartBuilder.inScope`). A
   *  first tier whose relational mark fuses over them becomes two tiers, its
   *  anchors and its connector, as `.mark(R)` over rows always does. */
  inScope(rows: unknown): LayerBuilder {
    if (!this.usesPreviousLayerMarks()) return this;
    const first = this.rootChart().inScope(rows);
    return new LayerBuilder(
      [
        ...(first instanceof LayerBuilder ? first.tiers : [first]),
        ...this.tiers.slice(1),
      ],
      this.layerContext
    );
  }

  /** The root tier is always a `ChartBuilder` (`.layer` is a method on one), but
   *  IR deserialization also constructs `LayerBuilder`s, so assert it. */
  private rootChart(): ChartBuilder<any, any> {
    const first = this.tiers[0];
    if (!(first instanceof ChartBuilder)) {
      throw new Error(
        "the first .layer(...) tier must be a chart(...) pipeline (a builder " +
          "chain starts on a ChartBuilder); a bare mark tier can't be the root."
      );
    }
    // Read as the chain is built: its context carries the straightline spec.
    return this.layerContext
      ? first.withLayerContext(this.layerContext)
      : first;
  }

  resolve(): Promise<GoFishNode> {
    const context = this.layerContext ?? new LayerContext();
    return this.rootChart().inItsSolve(context, () =>
      this.resolveTiers(context)
    );
  }

  private async resolveTiers(sharedContext: LayerContext): Promise<GoFishNode> {
    // A chain over `domain(...)` is drawn once its rows are known, as a
    // chart over one is (`ChartBuilder.resolve`): its root tier's name,
    // z-order and hiding go on the stand-in.
    const first = this.rootChart();
    if (first.domainSource() !== undefined)
      return first.dressNode(
        await lateNode((stand) =>
          new LayerBuilder(
            [first.overDomainRows(stand), ...this.tiers.slice(1)],
            this.layerContext
          ).resolve()
        )
      );
    const nodes: GoFishNode[] = [];
    // The root tier's box is the CHART's box, not that one tier's. Its
    // coordinate space: a basemap under `geo(...)` and the paths layered over
    // it must share one projection, or the layer would be positioned in pixels
    // against a map it knows nothing about. And its size (#1114): the chart is
    // the sized node that solves σ for every tier, and its axes are drawn
    // inside it, so the ticks map with the σ every tier's marks map with. So
    // the root tier is not framed on its own: its nodes and every other
    // tier's go into one frame, the root chart's (`frameNodes`), and the
    // coord's domain inference then sees all the tiers' positions at once.
    let root = this.rootChart();
    // The previous tier's marks, as a `GoFishRef[]` bag — offered uniformly to
    // every tier (see class doc). `undefined` before any tier has produced
    // named nodes (the root tier, or after a producer with no name).
    let prevRefs: GoFishRef[] | undefined;
    // Sequential so each tier's name registrations (and the bag built from
    // them) are visible to the next tier.
    for (let i = 0; i < this.tiers.length; i++) {
      let tier = this.tiers[i];
      const hasNext = i < this.tiers.length - 1;
      // An empty scope binds the previous tier's marks (`inScope`), whether
      // it is an empty `chart()` or a chain whose first tier is one, so with
      // no marks to bind it is an error either way.
      if (
        tier instanceof RenderableBuilder &&
        tier.usesPreviousLayerMarks() &&
        prevRefs === undefined
      ) {
        throw new Error(
          ".layer(Chart()) with an empty scope has no previous tier's " +
            "marks to draw from — give the first tier real data, or make " +
            "sure the previous tier actually produced nodes."
        );
      }
      // A chart of `domain(...)` has no marks until its rows are known, so a
      // tier has none to read of the one before it, and only a chart with
      // data of its own is known to read none. TODO(#1322): build the
      // tiers from it on in one stand-in, as a chain that starts on it is.
      const next = this.tiers[i + 1];
      if (
        tier instanceof ChartBuilder &&
        tier.domainSource() !== undefined &&
        next !== undefined &&
        !(next instanceof RenderableBuilder && !next.usesPreviousLayerMarks())
      )
        throw new Error(
          "[gofish] a tier follows a chart of domain(...), whose marks are " +
            "made later: put .layer(chart(domain(...))) last, or chain the " +
            "tiers that read it on that chart itself."
        );
      // Bound here, not as a mark position binds (`inScope`): what it binds
      // is marks, not rows, so a relational mark in it connects them.
      if (tier instanceof RenderableBuilder && tier.usesPreviousLayerMarks())
        tier = tier.withData(prevRefs);

      if (tier instanceof ChartBuilder) {
        // The root tier's clock, offered to every later tier the way the
        // previous tier's marks are (see `ChartBuilder.adoptTimeTier`): a
        // transition layered over a sequence's keyframes is inside that
        // sequence's chart, even when it is written as a nested
        // `chart(selectAll(...))` pipeline.
        if (i > 0) tier.adoptTimeTier(root);
        // Auto-name this tier's mark (unless already named) whenever a later
        // tier exists, so its produced nodes are addressable as the next
        // tier's scope — uniformly, regardless of whether the next tier is an
        // empty `Chart()` scope, a relational mark, or a leaf annotation.
        let autoName: string | symbol | undefined;
        if (hasNext) {
          const named = tier.ensureNamedMark();
          tier = named.builder;
          autoName = named.name;
        }
        tier = tier.withLayerContext(sharedContext);
        // The root tier is the chart, whose frame `frameNodes` builds below
        // around every tier, so its own nodes are not framed again: they are
        // one layer, a tier like the others in the paint order (a relational
        // tier's connectors go below the whole tier). Every other tier is a
        // chart of its own inside the frame.
        if (i === 0) {
          root = tier;
          nodes.push(await Layer({}, await tier.resolveNodes()));
        } else nodes.push(await tier.resolve());
        prevRefs = autoName
          ? sharedContext.get(autoName).map((n) => ref({ __ref: n }))
          : undefined;
      } else {
        // Mark tier: resolve the bare mark against the shared layer context
        // (so a `.name(...)`-tagged annotation still registers) and pass the
        // previous tier's bag as its datum, uniformly. A relational mark
        // (e.g. `ribbon()`) reads it as the refs it connects; a leaf mark
        // (e.g. `rect({...})`) ignores its datum argument and renders exactly
        // as before. A chain whose first tier is an empty scope was bound to
        // the bag above. With no previous bag (the previous tier named
        // nothing), the tier has no rows.
        nodes.push(
          await resolveMarkResult(tier, sharedContext, prevRefs ?? NO_ROWS)
        );
        // A bare mark tier isn't auto-named, so it never becomes the next
        // tier's producer.
        prevRefs = undefined;
      }
    }
    // The root chart's frame holds every tier, so every tier is laid out in
    // it and its domain inference sees all of their positions at once. It
    // is one chart (#1114 step 6): every tier is in its one content layer
    // (`frameChart`), so it draws the axes its tiers share, and the tier
    // charts inside that content draw none of their own.
    return root.frameNodes(nodes);
  }

  /** The render-time config threaded from the root tier, so a `.layer()`
   *  chart inherits the root chart's axes/color options. */
  renderMeta(): RenderMeta {
    return this.rootChart().renderMeta();
  }
}

/**
 * Resolve a builder surface and prepare its render options: `axes` passed to a
 * terminal wins, falling back to the chart's own `axes` option (see
 * apps/docs/docs/js/api/core/render.md). Axis titles are inferred downstream
 * from each resolved space's `measure` (see `gofish`) — both continuous
 * (channel field) and ordinal (grouping field) spaces carry one — so no
 * field-name hint is threaded from the builder. Which way y runs is likewise
 * not forced here: each node reads its own direction off its resolved y space
 * at layout (a continuous value axis grows upward, an ordinal category axis
 * reads top-down; see `axisDirection.ts`).
 */
async function resolveForRender(
  this: RenderableBuilder,
  options: RenderOptions & BuildClockOptions,
  pass: RenderPass | undefined,
  line: Straightline
) {
  // Each render resolves into a registry of its own, whose registrar is the
  // render's (see `resolveContext.ts`), as the straightline spec `line`.
  const built = this.withLayerContext(
    new LayerContext(undefined, pass?.registrar, line)
  );
  const node = await built.resolve();
  // The build-in: marks with enter transitions enter once, on one clock for
  // the whole chart, which the render options `playing` / `at` can hold. A
  // chart with none is untouched. It plays on the chart's first render only
  // (see `src/animation/install.ts`).
  installBuildIn(node, options, pass);
  const meta = built.renderMeta();
  return {
    node,
    options: {
      ...options,
      axes: (options.axes as AxesOptions | undefined) ?? meta.axes,
      legend: (options.legend as LegendOptions | undefined) ?? meta.legend,
    },
  };
}

// Define the export terminals declared on `RenderableBuilder`, once, from the
// shared registry, so both builder surfaces expose the same set. See
// terminals.ts.
attachBuilderTerminals(RenderableBuilder.prototype, resolveForRender);
