import { axisOverrideOf, GoFishNode } from "../_node";
import {
  checkLengths,
  fr,
  frAtLeast,
  leastOf,
  type LengthValue,
  percent,
} from "../length";
import { checkWrap, wrapWidth, type Wrap } from "../choice/wrap";
import { kindValue } from "../strategyKind";
import { spacingAmount, spacingOf } from "../constraints/distribute";
import type { Arrangement } from "../choice/finishedCost";
import type { Slack } from "../../families/slack";
import { Frontend } from "gofish-ir";
import type { AxisOptions } from "../gofish";
import { fieldNameOf, MaybeValue } from "../data";
import { AxisName, Direction, FancyDims, resolveAxisName } from "../dims";
import { Collection } from "lodash";
import { SplitBy, orderEntries, splitEntries } from "../datumProjection";
import { isField } from "../data";
import { columnType, stackBaseline } from "../schema";
import type { StackBaseline } from "../constraints/distribute";
import type { Baseline } from "../../families/baseline";
import { GoFishAST } from "../_ast";
import { createNodeOperator } from "../withGoFish";
import { Alignment } from "./alignment";
import { layer } from "./layer";
import { Constraint } from "../constraints";
import { axisName, childSlots } from "../constraints/shared";
import type { Spacing } from "../../families/spacing";
import type { Gap } from "../constraints/gap";
import { createOperator } from "../marks/createOperator";
import { Mark, MarkChild, Operator } from "../types";
import type { FieldExpr } from "../fieldExpr";
import type { ValueExpr } from "../groupExpr";
import { withWire, wireOf } from "../wire";

// Utility function to unwrap lodash wrapped arrays
const unwrapLodashArray = function <T>(value: T[] | Collection<T>): T[] {
  if (typeof value === "object" && value !== null && "value" in value) {
    return (value as Collection<T>).value() as T[];
  }
  return value as T[];
};

/** The options of a wrapped spread each of its rows keeps. */
type RowOptions = {
  dir: AxisName | Direction;
  spacing?: Gap | Spacing;
  alignment?: Alignment;
  axisMeasures?: Record<string, string | undefined>;
  hasOrder?: boolean;
};

/** The gaps of a spacing (`Arrangement.gap`), where they are pixels. A pitch
 *  between baselines is not read, since a baseline is not on the box. */
function pixelGap(spacing: Gap | Spacing | undefined): Arrangement["gap"] {
  const strategy = spacingOf(spacing ?? 8);
  const amount = spacingAmount(strategy);
  const size = typeof amount === "number" ? amount : leastOf(amount);
  if (size === undefined) return undefined;
  const gap = { size, loose: typeof amount !== "number" };
  if (strategy.kind === "box") return gap;
  const { at = "baseline" } = strategy;
  return at === "baseline" ? undefined : { ...gap, at };
}

/** `spacing` with its loose gaps also sharing the room its spread has left
 *  (`Slack.even()`), as an `fr` gap does. */
function sharingSlack(
  spacing: Gap | Spacing | undefined
): Gap | Spacing | undefined {
  if (spacing === undefined) return spacing;
  const strategy = spacingOf(spacing);
  const n = leastOf(spacingAmount(strategy));
  if (n === undefined) return spacing;
  const flexible = frAtLeast(1, n);
  return strategy.kind === "box"
    ? { ...strategy, gap: flexible }
    : { ...strategy, distance: flexible };
}

/** A blank this long along `dir`, and nothing across it. */
const blank = async (dir: AxisName, size: LengthValue): Promise<GoFishNode> =>
  (await layer(
    (dir === "x" ? { w: size, h: 0 } : { w: 0, h: size }) as any,
    []
  )) as GoFishNode;

/** The weight of a row whose parts are all `fr` weights and whose gaps are in
 *  pixels, with one of those gaps. */
function weightOf(
  parts: readonly GoFishAST[],
  spacing: Gap | Spacing | undefined
): { shares: number; gap: number } | undefined {
  let shares = 0;
  for (const part of parts) {
    const k = part instanceof GoFishNode ? part.shareWeight(0) : undefined;
    if (k === undefined) return undefined;
    shares += k;
  }
  const gap = pixelGap(spacing);
  return gap === undefined || gap.at !== undefined
    ? undefined
    : { shares, gap: gap.size };
}

/** The rows of a wrap over `parts`, each with a blank after its parts where
 *  they are `fr` weights and it is shorter than the longest. The parts of a
 *  shorter row would else share the whole width, and be larger than those of
 *  the longest. */
async function evenShares(
  rows: readonly GoFishAST[][],
  spacing: Gap | Spacing | undefined
): Promise<GoFishAST[][]> {
  const weights = rows.map((row) => weightOf(row, spacing));
  const most = weights.reduce(
    (a, w, i) =>
      w !== undefined && a !== undefined && w.shares >= a.shares
        ? { shares: w.shares, parts: Math.max(a.parts, rows[i].length) }
        : w && a,
    { shares: 0, parts: 0 } as { shares: number; parts: number } | undefined
  );
  if (most === undefined) return rows.map((row) => [...row]);
  return Promise.all(
    rows.map(async (row, i) => {
      const { shares, gap } = weights[i]!;
      const rest = most.shares - shares;
      if (rest <= 0) return [...row];
      const gaps = Math.max(0, most.parts - row.length - 1) * gap;
      return [...row, await blank("x", frAtLeast(rest, gaps))];
    })
  );
}

/** One row of a wrapped spread. Where the room it does not need goes
 *  somewhere, it is as wide as the wrap may be. */
async function rowOf(
  parts: readonly GoFishAST[],
  options: RowOptions,
  slack: Slack["kind"],
  width: number | undefined
): Promise<GoFishNode> {
  const row = (await Spread(
    {
      ...options,
      slack: { kind: slack },
      ...(slack === "start" ? {} : { w: width ?? percent(100) }),
    } as any,
    [...parts]
  )) as GoFishNode;
  row.arrangement = { dir: "row", inner: true };
  return row;
}

/**
 * `Spread` arranges its children along `dir` with spacing and aligns them on the
 * cross axis. It **elaborates to `layer + distribute + align`**: #547 proved the
 * space fold, budget, and auto-fit are identical to the bespoke spread, and #549
 * made the scale handling match (fresh child array, no parent mutation). `stack` is
 * `spread({ glue: true })`; `spreadX`/`spreadY` fix `dir`. The IR keeps `spread`/
 * `stack` (the fluent operator wrapper's `serialize` tag), so this elaboration is below the IR.
 *
 * `size` (per-entry stack-axis extent, #700 Phase 2) wraps each child in its
 * own sized layer BEFORE the align/distribute elaboration below: `layer({ [w|h]:
 * size[i] }, [child])` on the stack axis. A prop-less child (e.g. a rect with
 * only `fill`) fills its wrapper's proposed size, so the usual mark stays
 * unchanged; only the wrapping is added. `size: field(<name>).normalize()`
 * computes each entry's share of the window (see fieldExpr.ts's
 * `applyWindowMaps`) as a data-driven size claim on the wrapper, whose
 * content layer.tsx nests in the wrapper's box as a sized node: the general
 * rule that a data-valued size nests its content.
 */
export const Spread = createNodeOperator(
  async (
    {
      key,
      dir,
      spacing,
      alignment = "baseline",
      reverse = false,
      glue = false,
      baseline,
      hasMidpoint,
      hasOrder,
      size,
      wrap: wrapOption,
      slack: slackOption,
      axes,
      axisMeasures,
      ...fancyDims
    }: {
      key?: string;
      /** The axis to spread along: `x`/`y`, a name the enclosing coordinate
       *  space declares (`theta`, `lon`, ...), or an axis index. */
      dir: AxisName | Direction;
      /** How far apart neighbors are: a {@link Spacing} strategy, or a bare
       *  amount, which is `Spacing.box(amount)`. */
      spacing?: Gap | Spacing;
      alignment?: Alignment;
      reverse?: boolean;
      // When true, treat as a stack: glue children together, summing their
      // sizes into a POSITION at this level. `spacing` is ignored.
      glue?: boolean;
      /** Where the spread or stack puts its own 0 (`Baseline`), the part of
       *  an `at` a child index. Omitted: a stack's is `Baseline.start()`,
       *  and a spread's 0 is its start. In a flow the split sets it from
       *  the `baseline` option, whose `at` part is a value of the `by`
       *  column, or from a `HasMidpoint` column (`stackBaseline` in
       *  schema.ts). A spread takes every baseline but `wiggle`, and only
       *  for placement: its type stays a sequence of separate spaces. */
      baseline?: StackBaseline<number>;
      /** The `by` column's order has a midpoint (`HasMidpoint`), which set
       *  `baseline`: the split sets it, and the stack checks that each part
       *  is a nonnegative amount. Ignored without `glue`. */
      hasMidpoint?: boolean;
      /** The `by` column's values have an order (`HasOrder`, from the data's
       *  column types): the split sets it, and the ORDINAL space this spread
       *  folds carries it, so its axis knows its keys are ordered. */
      hasOrder?: boolean;
      /** Per-entry stack-axis extent — one value per child, in child order.
       *  Wraps each child in a sized layer on the stack axis before the
       *  align/distribute elaboration. See the doc comment above. */
      size?: MaybeValue<number>[];
      /** Start a new row where that is best (`choice/wrap.ts`). */
      wrap?: Wrap;
      /** Where the room a row does not need goes ({@link Slack}). */
      slack?: Slack;
      /** Override axis rendering for this node. true/false applies to both
       * dims; object form controls x/y independently. */
      axes?: boolean | { x?: AxisOptions; y?: AxisOptions };
      /** Resolved grouping field per axis name, injected by createOperator (the
       *  `by` field keyed by `dir`, e.g. `{ x: "lake" }`). Stamped onto the
       *  ORDINAL space the stack distribute builds so a category axis names
       *  itself off its own space. */
      axisMeasures?: Record<string, string | undefined>;
    } & FancyDims<MaybeValue<number>>,
    children: GoFishAST[] | Collection<GoFishAST>
  ) => {
    if ((fancyDims as any).normalize !== undefined) {
      throw new Error(
        "spread/stack: `normalize: true` was removed — use " +
          "`size: field(<field-name>).normalize()` instead (#700 Phase 2)."
      );
    }

    children = unwrapLodashArray(children);
    // An axis index is the same axis as its scope-free name (0 is `x`), so
    // every use below can key by name.
    const dirName: AxisName = typeof dir === "number" ? axisName(dir) : dir;

    let childList = children as GoFishAST[];

    const wrap = checkWrap(wrapOption, "spread");
    const slack = kindValue(slackOption)?.kind ?? "start";
    if (wrap !== undefined && glue)
      throw new Error(
        "stack: its parts are one length, so it does not wrap. Use " +
          "`spread({ spacing: 0, wrap: true })`."
      );
    if (wrap !== undefined && dirName !== "x")
      throw new Error(
        `spread: wrap starts a new row, so it goes with dir: "x", not ` +
          `${JSON.stringify(dirName)}.`
      );
    if (wrap !== undefined && baseline !== undefined) {
      if (!hasMidpoint)
        throw new Error(
          "spread: a baseline is a point on one row, so it does not go with " +
            "wrap."
        );
      baseline = undefined;
    }

    if (size !== undefined) {
      if (size.length !== childList.length) {
        throw new Error(
          `spread/stack: \`size\` has ${size.length} entries but there are ` +
            `${childList.length} children — one size value is required per child.`
        );
      }
      // The wrapper's size is on the `dir` axis, named the same way `dir`
      // names it, so it resolves in the same scope pass as `dir` itself.
      childList = await Promise.all(
        childList.map(async (child, i) => {
          const wrapped = (await layer(
            { dims: { [dirName]: { size: size[i] } } } as any,
            [child]
          )) as GoFishNode;
          // Copy split identity onto the wrapper so downstream ordinal-axis
          // labeling / resolve()-by-key see the same key/datum the unwrapped
          // child would have — the wrapper is purely a sizing shim.
          if (child instanceof GoFishNode) {
            wrapped.setKey(child.key ?? "");
            wrapped._syntheticKey = child._syntheticKey;
            wrapped.keyCell = child.keyCell;
            wrapped.keyBy = child.keyBy;
            (wrapped as any).__splitBy = (child as any).__splitBy;
            wrapped.datum = child.datum;
          }
          return wrapped;
        })
      );
    }

    if (reverse && wrap !== undefined) {
      childList = [...childList].reverse();
      reverse = false;
    }
    const inRow: RowOptions = {
      dir,
      spacing,
      alignment,
      axisMeasures,
      hasOrder,
    };

    // `Slack.center()` and `Slack.end()` are flexible blanks around the row,
    // whose baseline is then the baseline of the whole.
    let content: GoFishNode | undefined;
    if (wrap === undefined && (slack === "center" || slack === "end")) {
      // A blank is built before the names of the coordinate space are known.
      if (dirName !== "x" && dirName !== "y")
        throw new Error(
          `spread: Slack.${slack}() takes dir: "x" or "y", the first or the ` +
            `second axis of any space, not ${JSON.stringify(dirName)}.`
        );
      content = (await Spread(
        { ...inRow, reverse, baseline, hasMidpoint },
        childList
      )) as GoFishNode;
      content.arrangement = { dir: "row", inner: true };
      const before = await blank(dirName, fr(1));
      childList =
        slack === "end"
          ? [before, content]
          : [before, content, await blank(dirName, fr(1))];
      if (baseline !== undefined)
        baseline = { kind: "at", part: 1, point: "baseline" };
      // The blanks and the row are in the order they are laid out.
      reverse = false;
    }
    /** How its children are laid out: in a row of its own, or, once it is
     *  wrapped, as the rows, one under the other. */
    let along: AxisName = dirName;
    if (content !== undefined) spacing = 0;
    else if (slack === "even") spacing = sharingSlack(spacing);

    // Its constraints refer to the children by slot (`SlotOperand`), so no
    // name is looked up and none is given.

    // Elaborate to a layer carrying the cross-axis align + the stack distribute.
    // `fancyDims` (explicit w/h) flow to the layer, which is then a sized
    // node: it maps its keyed domain into that size.
    const node = (await layer(
      {
        key,
        ...fancyDims,
      } as any,
      childList
    )) as GoFishNode;
    // `dir` names an axis in the scope of the spread's children: `x`/`y`, or a
    // name the enclosing coordinate space declares (`theta`, `lon`, ...). The
    // spread is built before that space exists, so the constraints, which need
    // the axis, are installed by the resolveAliases pass, after the layer's
    // own `dims` hook (if the spread was given `dims`).
    const layerDims = node._elaborateInAxisScope;
    node._elaborateInAxisScope = async (outer, inner) => {
      await layerDims?.(outer, inner);
      const stackDir = resolveAxisName(inner, along, `spread({ dir })`);
      const alignAxis = axisName((1 - stackDir) as Direction);
      const stackAxis = axisName(stackDir);
      const refs = childSlots(node);
      // In the combinator form the part of an `at` is a child index.
      if (baseline?.kind === "at" && refs[baseline.part] === undefined)
        throw new Error(
          `${glue ? "stack" : "spread"}: its baseline is ` +
            `\`Baseline.at(${baseline.part}, ...)\`, a child index, but it ` +
            `has ${refs.length} ${refs.length === 1 ? "child" : "children"}.`
        );
      // The cross-axis align: it shares the frame (unions the children's
      // domain) and, for free children (bars), commits a baseline. A
      // self-positioned child (a scatter facet) is left alone by `align`
      // automatically — the placement solver reads the child's abstract
      // placement, so no guard flag.
      await node.INTERNAL_relate([
        Constraint.align({ [alignAxis]: alignment }, refs),
        Constraint.distribute(
          {
            dir: stackAxis,
            spacing,
            glue,
            order: reverse ? "reverse" : "forward",
            baseline:
              baseline?.kind === "at"
                ? { ...baseline, part: refs[baseline.part] }
                : baseline,
            hasMidpoint,
            // The grouping field for this (stack) axis → the ORDINAL
            // space's measure, so a spread-by-category axis titles itself
            // off its space.
            measure: along === dirName ? axisMeasures?.[dirName] : undefined,
            hasOrder,
          },
          refs
        ),
      ]);
      // On the page a spread reads in rows, which a cost charges for.
      if (!glue && outer.warpedBy === undefined)
        node.arrangement = {
          gap: pixelGap(spacing),
          springs: slack !== "start",
          content,
          ...node.arrangement,
          dir: stackDir === 0 ? "row" : "column",
        };
      // Tag with stack direction so coord can map axis overrides to polar dims.
      node.axisDir = stackDir;
    };

    if (wrap !== undefined) {
      const parts = childList;
      node.wrapRequest = {
        parts: parts.length,
        wrap,
        blocks: { nodes: parts, gap: pixelGap(inRow.spacing) },
        lay: async (rows) => {
          along = "y";
          spacing = 0;
          alignment = "start";
          const split = rows.map(([start, end]) => parts.slice(start, end));
          node.children = await Promise.all(
            (await evenShares(split, inRow.spacing)).map((row, i) =>
              rowOf(
                row,
                inRow,
                // The last row is not stretched.
                slack === "even" && i === rows.length - 1 ? "start" : slack,
                wrapWidth(wrap)
              )
            )
          );
          for (const row of node.children) row.parent = node;
        },
      };
    }

    if (axes !== undefined) node._axisOverride = axisOverrideOf(axes);
    return node;
  }
);

export type SpreadOptions<T = any> = {
  by?: SplitBy;
  /** The axis to spread along: `x`/`y` (axis 0/1 in any coordinate space), or
   *  a name the enclosing coordinate space declares (`theta`/`r` in polar,
   *  `lon`/`lat` in geo). */
  dir: AxisName;
  /** How far apart neighbors are, a {@link Spacing} strategy:
   *  `Spacing.box(gap)`, a gap between facing edges, or
   *  `Spacing.pitch(distance, { at })`, a fixed distance between the same
   *  point on each child. A bare amount is `Spacing.box(amount)`: pixels, a
   *  percent of the spread's room, or an `fr` weight, so the gaps are the
   *  flexible parts (#1176 step 6). */
  spacing?: Gap | Spacing;
  /** Where the room the row does not need goes, a {@link Slack} strategy:
   *  after the last child (`Slack.start()`, the default), on both sides
   *  (`Slack.center()`), before the first (`Slack.end()`), or into its loose
   *  gaps (`Slack.even()`), which are `atLeast(n)` in `spacing`. */
  slack?: Slack;
  /** Start a new row between two children where that is best, by the cost of
   *  the chart or layer around it. `{ w }` is the most a row may take, and
   *  `{ cols }` how many children go in each row. A child is one block: a
   *  spread among them wraps only if it says so itself. */
  wrap?: Wrap;
  alignment?: "start" | "middle" | "end" | "baseline";
  reverse?: boolean;
  glue?: boolean;
  /** Where the spread puts its own 0 (`Baseline`), the point its parent
   *  lines up with other baselines: `start`, `end`, `middle` or `at`, on
   *  the way from its first child's start to its last child's end, gaps
   *  included. `wiggle` is for `stack` only. Omitted, its 0 is its start. */
  baseline?: Baseline;
  w?: number | (keyof T & string) | LengthValue;
  h?: number | (keyof T & string) | LengthValue;
  /** The size of each CHILD along `dir` (a distributive singular, like a
   *  mark's `fill` or `cut`'s `size` — one extent per split entry, NOT this
   *  operator's own box, which is `w`/`h`): a field name, a field expression,
   *  or an explicit per-entry array. The summed measure lives on the operator
   *  so the mark carries only non-positional channels. The space-filling spine
   *  (the mosaic/marimekko conditional axis) is `size: field(<name>).normalize()`
   *  — each entry's SHARE of the window (Σ over this operator's own split
   *  entries) becomes a data-driven size claim, whose box nests that entry's
   *  subtree, so its segments fill the box in proportion to their share (see
   *  the `Spread` doc comment above). */
  size?: (keyof T & string) | FieldExpr | ValueExpr | MaybeValue<number>[];
  debug?: boolean;
  axes?: boolean | { x?: AxisOptions; y?: AxisOptions };
};

export const spread = createOperator<any, SpreadOptions>(Spread as any, {
  // Without `by`, `splitEntries` splits by row identity. Expand-kind marks
  // (e.g. `cut`) need the whole array in one leaf instead; that override
  // lives in createOperator (it dispatches on the mark's kind), not here, so
  // this split stays kind-agnostic.
  //
  // A `baseline` names its part by a value of the `by` column, and a spread
  // or stack over a column with HasMidpoint (from the data's column types) puts
  // its 0 at the midpoint of the column's order; the split knows the groups
  // present, so it resolves either to a child index (`stackBaseline` in
  // schema.ts). A part the data lacks is placed by the column's declared
  // order, which the split reorders the way it reorders the groups, so the
  // chain knows which way it lays the order out even in a row with one part.
  // Over ordered keys, the split says so (`SplitGroups.hasOrder`), so the
  // ordinal space it folds knows its keys are ordered.
  split: ({ by, glue, reverse, baseline }, d) => {
    const entries = splitEntries(by, d);
    const hasOrder = entries.hasOrder;
    const column = fieldNameOf(by);
    const type = columnType(d, column);
    const levels = type?.HasLevels?.levels as (string | number)[] | undefined;
    // The level order is built only when the baseline is read off it.
    const split =
      levels !== undefined &&
      (type?.HasMidpoint !== undefined || baseline?.kind === "at")
        ? [
            ...orderEntries(
              by,
              new Map(levels.map((level) => [level, entries.get(level) ?? []]))
            ).keys(),
          ]
        : undefined;
    return {
      entries,
      layoutOpts: {
        hasOrder,
        baseline: stackBaseline(
          column,
          type,
          split,
          [...entries.keys()],
          reverse,
          baseline,
          glue ? "stack" : "spread"
        ),
        hasMidpoint: levels !== undefined && type?.HasMidpoint !== undefined,
      },
    };
  },
  channels: { w: "size", h: "size", size: { type: "size", entry: true } },
  axisFields: ({ by, dir }) => {
    const name = fieldNameOf(by);
    return name === undefined ? undefined : { [dir]: name };
  },
  // `dir` is the axis this operator lays its groups out along (`stack` is
  // `spread({glue: true})`, so it inherits this). The travel-axis rule reads
  // this at build time, before the enclosing coordinate space is known, so a
  // coord-declared `dir` (`theta`, `lon`, ...) positions neither axis here.
  // TODO(#838 follow-up): resolve the travel axis by name too.
  arrangement: {
    kind: "arrangement",
    positions: ({ dir }) => ({ x: dir === "x", y: dir === "y" }),
  },
  serialize: "spread",
});

/** A stack adds its children's data amounts: each part starts where the one
 * before it ends, in one data space, so there is no spacing or anchor to
 * set. Every part needs a data size along `dir` (`distributeSpaceFold`);
 * parts that only touch are a `spread({ spacing: 0 })`. */
export type StackOptions<T = any> = Omit<
  SpreadOptions<T>,
  "spacing" | "slack" | "wrap" | "glue" | "anchor"
>;

export function stack(
  opts: StackOptions,
  marks: MarkChild[]
): ReturnType<typeof spread>;
export function stack(opts: StackOptions): Operator<any[], any[]>;
export function stack(
  opts: StackOptions,
  marks?: MarkChild[]
): ReturnType<typeof spread> | Operator<any[], any[]> {
  // A stack has no spacing, so it takes no length there: checked against
  // its own descriptor, not the spread's it forwards to.
  checkLengths(
    Frontend.acceptedFields("operator", "stack"),
    "stack",
    opts as Record<string, unknown>
  );
  const stackOpts: SpreadOptions = { ...opts, glue: true };
  const result =
    marks !== undefined ? spread(stackOpts, marks) : spread(stackOpts);
  // Stack is `spread({glue: true})` under the hood, but the IR wire format
  // discriminates them by type. Re-tag the produced operator/mark so the
  // frontend-IR emitter sees `{ type: "stack", ...stripped-opts }` instead
  // of `{ type: "spread", glue: true, ... }`. Preserve `__combinator` and
  // `children` when present (combinator form) — dropping them would make
  // toJSON emit a leaf-shaped node missing its children.
  const tag = wireOf(result);
  if (tag) {
    const { glue: _glue, ...stackPayload } = tag.opts;
    withWire(result, { ...tag, type: "stack", opts: stackPayload });
  }
  return result;
}
