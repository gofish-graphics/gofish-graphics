// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki The Mark Factory — /internals/frontend/mark-factory
// </gofish-wiki>

import type { Curve } from "../../families/curve";
import {
  connect as Connect,
  type AnchorSpec,
} from "../graphicalOperators/connect";
import { GoFishNode } from "../_node";
import {
  getValue,
  isLiteral,
  isValue,
  scaleValue,
  value,
  type MaybeValue,
  type Value,
} from "../data";
import {
  predicateTest,
  predicateWire,
  sumIn,
  type FieldExpr,
} from "../fieldExpr";
import { columnQuantity } from "../measure";
import { distOf, type DistData } from "../dist";
import { GoFishRef } from "../_ref";
import type { GoFishAST } from "../_ast";
import type { Token } from "../createName";
import {
  CHANNEL_INFER,
  colorValue,
  resolveChannelAccessors,
  type ChannelType,
} from "../channels";
import { isThenable } from "../../util";
import { MARK_CHANNELS } from "../markChannels.generated";
import {
  liveChannelsOf,
  withLiveStatics,
  type LiveValue,
  type StripLive,
} from "../../interaction/live";
import { rect as generatedRect, baseBlank, squareSwatch } from "../shapes/rect";
import type { DrawSwatch, Swatch, SwatchStyle } from "../swatch";
import { Ellipse } from "../shapes/ellipse";
import { mapRows } from "../columns";
import type { XYWHDims } from "../dims";
import { Mark, MarkChild, Operator, ReadonlyRow, ReadonlyRows } from "../types";
import {
  createMark,
  reifyChildren,
  sealComponent,
  type GoFishChildrenInput,
  type NameableMark,
} from "../withGoFish";
import { Band, bandOfFunctions, bandOfRows } from "../shapes/band";
import {
  groupFun,
  isFunValue,
  type FunctionExpr,
  type ValueExpr,
} from "../groupExpr";
import { linear, monotone } from "../../families/curve";
import type { ParameterCurve } from "../fun";
import { joined, readerOf, rowObjectsOf, subset } from "../rowTable";
import type { LabelAccessor, LabelOptions } from "../labels/labelPlacement";
import {
  resolveMarkResult,
  nameableMark,
  attachModifiers,
  tagCombinator,
  forwardInputsResolver,
  nameModifier,
  labelModifier,
  zOrderModifier,
  hiddenModifier,
} from "./createOperator";
import type {
  HiddenValue,
  ModifierConfig,
  ZOrderValue,
} from "./createOperator";
import { layer as Layer } from "../graphicalOperators/layer";
import type { BlendMode } from "../blendMode";
import {
  applyFilter,
  displayFilter,
  type EffectValue,
  type WithEffect,
} from "../drawEffect";
import {
  encloseNode,
  type EncloseOptions,
  type Resolved as EncloseResolved,
} from "../graphicalOperators/enclose";
import {
  union as Union,
  intersect as Intersect,
  exclude as Exclude,
  subtract as Subtract,
  atop as Atop,
  type UnionOptions,
  type IntersectOptions,
  type SubtractOptions,
  type ExcludeOptions,
  type AtopOptions,
} from "../graphicalOperators/porterDuff";
import type { RelateFn } from "../constraints";
import { splitByTiers, type InferredRelational } from "../datumProjection";

export type { Mark, Operator };
export { generatedRect as rect };
export type { LayerContext };

import {
  ChartBuilder,
  LayerBuilder,
  chart,
  PREVIOUS_LAYER_MARKS,
} from "./chartBuilder";
import { resolveRefData, selectionText } from "./resolveRefData";
import type {
  AnchorSink,
  ChartOptions,
  RelationalFusable,
} from "./chartBuilder";
import { projectByValues, projectPath, rowsReached } from "../datumProjection";
import {
  applySchema,
  columnType,
  copyColumnTypes,
  getColumnTypes,
} from "../schema";
import { withWire } from "../wire";
import { rejectChoices } from "../choice/firstFit";
import { withKindValues } from "../strategyKind";
import { Position } from "../graphicalOperators/position";
import { Offset } from "../graphicalOperators/offset";
import type { PositionNodeOptions } from "../graphicalOperators/positionNode";
import { Arrow, type ArrowOpts } from "../graphicalOperators/arrow";
import {
  LayerContext,
  datumOfInput,
  markContext,
  resolveEach,
} from "./markResult";
import { withRegistrar } from "../../interaction/resolveContext";
import { step } from "../../interaction/steps";
import { withFlowStep } from "./compose";
export { ChartBuilder, LayerBuilder, chart, PREVIOUS_LAYER_MARKS };
export type { ChartOptions };

/* Data Transformation Operators */

/**
 * The shape every data-transformation operator shares: map the incoming data
 * with `fn`, hand the result to the mark, and carry an IR-serialization tag.
 * `fn` receives the layer context so it can resolve refs (see `resolve`). One
 * that reads the rows alone is made by {@link ofRows}.
 */
function mapOperator<T, U>(
  fn: (d: T, layerContext: LayerContext) => U | Promise<U>,
  serialize: { type: string; opts: Record<string, unknown> }
): Operator<T, U> {
  const op: Operator<T, U> = async (mark: Mark<U>) =>
    (async (d: T, key?: string | number, given?: LayerContext) => {
      const layerContext = markContext(given);
      // The one call of a `derive` function or a `filter` predicate.
      const out = await withRegistrar(layerContext.registrar, () =>
        fn(d, layerContext)
      );
      return resolveMarkResult(mark, layerContext, out, key);
    }) as Mark<T>;
  withWire(op, serialize);
  return op;
}

/**
 * What {@link mapOperator} does with a function `fn` of the rows alone: what
 * it gives, made into rows and typed by the operator's own rule (`typed`,
 * given the result and the input). Both are steps of the chart's run
 * (`steps.ts`), so `fn` is called again only over other rows, or when it read
 * an input.
 */
const ofRows =
  <T, R, U>(
    fn: (d: T) => R | Promise<R>,
    typed: (out: R, input: T) => U | Promise<U>
  ) =>
  (d: T, { registrar }: LayerContext): U | Promise<U> => {
    const steps = registrar?.steps;
    const type = (out: R) =>
      step(steps, fn, "typed", [out, d], () => typed(out, d));
    const out = step(steps, fn, "rows", [d], () => fn(d));
    return isThenable(out) ? out.then(type) : type(out as R);
  };

/**
 * `derive`'s typing rule: its result is typed like chart data, column by
 * column, through `applySchema`:
 *
 *  1. A column whose values still fit the type it had in the input keeps it
 *     (`applySchema`'s `inherited` types): a time column of instants (epoch
 *     milliseconds or `Date`s) stays a time in its zone, so a `derive` that
 *     adds a column leaves the other columns as they were. The input's types
 *     never reinterpret values: a `Date` is an instant, so it only becomes
 *     epoch milliseconds.
 *  2. A column of `Date`s is a time (UTC), inferred as for chart data.
 *  3. Any other column has no type: a `derive` that rewrites a date to
 *     "Mar" makes it plain text.
 *
 * Types the result carries itself win over all of that: a `fn` that returns
 * `typed(rows, { values })` types the columns it names, and their values
 * are converted as a chart's are (an ISO string in a time column becomes
 * epoch milliseconds); a datetime column a Python callback returns arrives
 * typed from the widget's decode. The returned array itself is left as `fn`
 * made it: `applySchema` types a copy.
 * The result is a list of rows, as all data is; only the types say so, and
 * nothing here checks its shape.
 */
const typeLikeChartData = async <U>(out: U[], input: unknown): Promise<U[]> =>
  (await applySchema(out as any[], getColumnTypes(input))) as U[];

/** `fn` is typed as a method: see {@link ReadonlyRows}. */
export function derive<T, U>(
  fn: {
    f(rows: ReadonlyRows<T[]>): readonly U[] | Promise<readonly U[]>;
  }["f"]
): Operator<T[], U[]> {
  // The function body is not serializable; the frontend-IR emitter sees
  // an opaque `{ type: "derive" }`. The Python-bridge widget emits its own
  // `{ type: "derive", lambdaId }` shape.
  return mapOperator(
    ofRows(
      (rows: T[]) => fn(rows as ReadonlyRows<T[]>) as U[] | Promise<U[]>,
      typeLikeChartData
    ),
    { type: "derive", opts: {} }
  );
}

/**
 * `filter(pred)` — keep the rows a predicate accepts. The flow operator beside
 * `derive`: same place in the pipeline, but it says what it does, so the common
 * case (`derive((rows) => rows.filter(...))`) stops being spelled as an
 * arbitrary transform.
 *
 * `pred` is a plain row predicate `(row) => boolean`, or a field predicate
 * built by `field("day").between(lo, hi)` — which is just such a function, so
 * there is one thing to implement.
 *
 * Typing: `filter` returns a subset of its input's row objects, so its
 * result carries the input's column types as they are, with no check of the
 * values.
 *
 * Serialization: a field predicate carries its own description, so the
 * operator goes on the wire as `{ type: "filter", predicate: { field,
 * between: [lo, hi], closed? } }` and the deserializer rebuilds it. A
 * hand-written predicate is a live JS callback with no JSON form, so that
 * filter carries `derive`'s opaque `{ type: "derive" }` tag.
 */
export function filter<T>(
  pred: { f(row: ReadonlyRow<T>): boolean }["f"]
): Operator<T[], T[]> {
  const predicate = predicateWire(pred);
  // The numbers of the rows it keeps. The same numbers are the same rows.
  const kept = (d: T[]): Uint32Array => {
    let keeps: (j: number) => boolean;
    if (predicate === undefined) {
      const rows = rowObjectsOf(d);
      keeps = (j) => (pred as (...args: unknown[]) => boolean)(rows[j], j, d);
    } else {
      const [test, read] = [
        predicateTest(predicate),
        readerOf(d, predicate.field),
      ];
      keeps = (j) => test(read(j));
    }
    return Uint32Array.from(d.keys()).filter(keeps);
  };
  return mapOperator<T[], T[]>(
    ofRows(kept, (at, d) => copyColumnTypes(subset(d, at), d)),
    predicate !== undefined
      ? { type: "filter", opts: { predicate } }
      : { type: "derive", opts: {} }
  );
}

// return an array of copies of `d` repeated `d.field` times
export const repeat = <T, K extends keyof T>(
  d: T,
  field: K & (T[K] extends number ? K : never)
) => {
  return Array.from({ length: d[field] as unknown as number }, () => d);
};

/** Each row of `data` with `field` divided by the column's total. The
 *  total adds the column, so its unit must add up (`sumIn`), as for
 *  `field(...).normalize()`. */
export const normalize = <T, K extends keyof T>(
  data: readonly T[],
  field: K & (T[K] extends number ? K : never)
): T[] => {
  const column = field as string;
  const total = sumIn(
    data.map((d) => d[field]),
    columnQuantity(column, columnType(data, column)),
    "normalize(...)"
  );
  // Over values all missing the total is unknown, and so is every share.
  return data.map((d) => ({
    ...d,
    [field]: (d[field] as unknown as number) / (total ?? NaN),
  }));
};

/** The options of {@link kde}. */
export type KdeOptions = {
  /** The standard deviation of each value's kernel, in the column's unit.
   *  Silverman's rule (R's `bw.nrd0`) when omitted. */
  bandwidth?: number;
};

/**
 * A derive helper, `derive(kde("x"))`: the rows going in are a sample of
 * the column `column`, and the one row coming out holds, in that column,
 * the sample smoothed by a normal kernel, a distribution
 * (`{ type: "dist", family: "kde", params: { values, bandwidth? } }`, see
 * `DistData` in dist.ts). `field(column)`'s members read it: `density()`,
 * `domain()`, `cdf()`, `quantile(p)`, `median()`, `mean()`, and
 * `.bin(Binning.quantiles(n))` cuts it at its own quantiles.
 *
 * The row also holds every other column whose value is the same in all
 * the rows (a group's species, after a split by it), and nothing else. In a
 * flow after a split, `derive` runs once per group, so each group's column
 * holds its own distribution. No rows give no row. Missing values are left
 * out of the sample.
 */
export const kde =
  (column: string, options: KdeOptions = {}) =>
  <T>(rows: readonly T[]): Record<string, unknown>[] => {
    if (rows.length === 0) return [];
    const records = rows as unknown as (Record<string, unknown> | null)[];
    const first = records.find((r) => r != null) ?? {};
    const same = Object.fromEntries(
      Object.entries(first).filter(
        ([k, v]) => k !== column && records.every((r) => Object.is(r?.[k], v))
      )
    );
    const data: DistData = {
      type: "dist",
      family: "kde",
      params: {
        values: records.flatMap((r) =>
          r?.[column] == null ? [] : [r[column]]
        ),
        ...(options.bandwidth !== undefined
          ? { bandwidth: options.bandwidth }
          : {}),
      },
    };
    // Built here, so a sample that has no density is an error at the kde.
    distOf(data);
    return [{ ...same, [column]: data }];
  };

export function log<T>(prefix?: string): Operator<T, T> {
  return mapOperator<T, T>(
    (d) => {
      if (prefix) {
        console.log(prefix, d);
      } else {
        console.log(d);
      }
      return d;
    },
    { type: "log", opts: prefix !== undefined ? { prefix } : {} }
  );
}

/**
 * Resolve reference columns into the drawn nodes they name. For each row,
 * each listed column's value is matched against the keyed nodes of `from`
 * (a `selectAll(...)` of a prior layer) and replaced *in place* with the
 * matching ref — a many-to-one dereference (no fan-out, grain preserved).
 * The match key defaults to the field the `from` nodes were grouped by
 * (`scatter({ by: "id" })` ⇒ match on `id`); pass `key` to override, e.g.
 * when the producer used a function `by` (no field name to infer). `from` may
 * have a path: `selectAll("boxes").out` matches the nodes named `out` in each
 * box.
 *
 * Drives node-link / labeling: `.layer(edges).flow(resolve(["source",
 * "target"], { from: selectAll("nodes") })).mark(line({ from, to }))`.
 */
export function resolve(
  cols: string[],
  opts: { from: GoFishRef; key?: string }
): Operator<any[], any[]> {
  // What the columns are matched against, for messages.
  const fromName = selectionText(opts.from);
  return mapOperator<any[], any[]>(
    async (rows, layerContext) => {
      const refs = resolveRefData(opts.from, layerContext);
      const matchField = (r: GoFishRef): string => {
        const field = opts.key ?? (r.targetNode as any)?.__splitBy;
        if (typeof field !== "string") {
          throw new Error(
            `resolve: cannot infer the match key for from=${fromName} — its ` +
              `nodes were not grouped by a named field (a function \`by\`?). ` +
              `Pass an explicit { key: "<field>" }.`
          );
        }
        return field;
      };
      const byKey = new Map<unknown, GoFishRef>();
      for (const r of refs) byKey.set(projectPath(r.datum, matchField(r)), r);

      const found = rowObjectsOf(rows).map((row) => {
        const next: Record<string, any> = { ...row };
        for (const c of cols) {
          const matched = byKey.get(row[c]);
          if (matched === undefined) {
            throw new Error(
              `resolve: no node in ${fromName} matches ` +
                `${JSON.stringify(row[c])} for column "${c}".`
            );
          }
          next[c] = matched;
        }
        return next;
      });
      return typeLikeChartData(found, rows);
    },
    {
      type: "resolve",
      opts: {
        cols,
        from: opts.from,
        ...(opts.key !== undefined ? { key: opts.key } : {}),
      },
    }
  );
}

/**
 * Equi-join the incoming rows against another data table on a shared key — a
 * one-to-many left join (SQL `JOIN ... USING (on)`, pandas/polars
 * `.merge(right, on=...)`, dplyr `left_join(right, by = on)`). For each
 * incoming row, every `right` row whose `on` value matches contributes one
 * output row of the merged columns `{ ...left, ...right }`; incoming rows with
 * no match drop out (inner-join semantics on the match, fan-out on the right).
 *
 * Unlike `resolve` (which dereferences columns into *drawn nodes* of a prior
 * layer), `join` relates two plain data tables, so the `right` table is
 * inlined into the IR and round-trips as JSON.
 *
 * Pairs with a nested chart that inherits its parent's partition: e.g. scatter
 * lakes by location, then in each glyph
 * `chart(data).flow(join(seafood, { on: "lake" }), stack(...))` pulls in that
 * lake's catch rows.
 *
 * `on` is the key: one field name both sides share, or `{ left: "right" }`,
 * a key with a different name on each side, the incoming rows' field on the
 * left and `right`'s on the right (`join(links, { on: { name: "source" } })`
 * pulls in the links whose `source` is the row's `name`).
 */
export function join<
  L extends Record<string, any>,
  R extends Record<string, any>,
>(
  right: readonly R[],
  opts: { on: string | Record<string, string> }
): Operator<L[], (L & R)[]> {
  const [leftKey, rightKey] = joinKeys(opts.on);
  return mapOperator<L[], (L & R)[]>(
    ofRows((left: L[]) => {
      const rightByKey = Map.groupBy(right, (r) => r[rightKey]);
      const joined: (L & R)[] = [];
      for (const l of left) {
        for (const r of rightByKey.get(l[leftKey]) ?? []) {
          joined.push({ ...l, ...r });
        }
      }
      return joined;
    }, typeLikeChartData),
    { type: "join", opts: { on: opts.on, right } }
  );
}

/** The two fields `join`'s `on` matches: the incoming rows' and the right
 *  table's. */
function joinKeys(on: string | Record<string, string>): [string, string] {
  if (typeof on === "string") return [on, on];
  const pairs = Object.entries(on ?? {});
  if (pairs.length !== 1 || typeof pairs[0][1] !== "string")
    throw new Error(
      `join({ on }): on is a field name, or one { left: "right" } pair; ` +
        `got ${JSON.stringify(on)}.`
    );
  return pairs[0];
}

/* END Data Transformation Operators */

type CircleProps = XYWHDims<MaybeValue<number>> & {
  /** Radius. The diameter is `2r`, whether `r` is a number, a field, or an
   *  accessor. */
  r?: MaybeValue<number>;
  /** Area. An area channel hands the circle the side of the square of that
   *  area (its square root, `CHANNEL_INFER.area` in channels.ts), and the circle
   *  takes the diameter of the disc of that area, `2/√π` times the side. */
  area?: MaybeValue<number>;
  fill?: MaybeValue<string>;
  stroke?: MaybeValue<string>;
  strokeWidth?: number;
  opacity?: MaybeValue<number>;
  /** Opacity of the fill alone, 0 to 1; the stroke keeps `opacity`. */
  fillOpacity?: number;
};

/** The diameter of a disc over the side of the square of the same area. */
const DISC_PER_SQUARE = 2 / Math.sqrt(Math.PI);

/**
 * A circle: an ellipse locked to a 1:1 aspect ratio. It takes the same box
 * dimensions as `ellipse`. Its one size is the diameter, set by at most one of
 * `r`, `area`, `w`, or `h`. A number is pixels (square pixels for `area`), and
 * a field name, `field(...)`, or accessor is data.
 *
 * - `r` is the radius, so the diameter is `2r` for every kind of value. It has
 *   no axis, so it sizes both axes, and a data `r` claims the same data size
 *   on both (a circle in data space).
 * - `area` is an area channel (#972): the circle's area is proportional to
 *   the value. The channel, not the circle, takes the square root, so the
 *   length it hands the circle is linear in the scale that sizes it. Like
 *   `r`, it sizes both axes. A number is an exact area in square pixels.
 * - `w` or `h` is the diameter along that axis. The aspect lock gives the
 *   other axis the same data length (`Ellipse`, #1087), so a data `w` or `h`
 *   claims both axes and one σ sizes both: `circle({ h: "value" })` in a
 *   spread reads against the value axis, and the row of circles fits. Where
 *   the parent places the circle at a datum of another unit on the other
 *   axis (a scatter on x only), the other axis follows in pixels and claims
 *   nothing there (`GoFishNode.isGlyph`).
 *
 * A circle its parent places at a datum in another unit (a bubble in a
 * scatter, a circle in a 2D histogram's cell) is a glyph
 * (`GoFishNode.isGlyph`): its size is a scale of its own, fit to its room.
 * So is every circle sized in the same unit in that scale scope, whatever
 * holds it (a key of circles beside the bubbles).
 *
 * With none of them, the circle fills the space it is given.
 */
export const circle = createMark(
  ({ r, area, w, h, opacity, ...rest }: CircleProps) => {
    const given = [r, area, w, h].filter((v) => v !== undefined).length;
    if (given > 1) {
      throw new Error(
        "circle: pass one of r, area, w, or h. Each one sets the diameter."
      );
    }
    // The other axis copies a pixel diameter and follows a data one.
    const follow = (d: MaybeValue<number> | undefined) =>
      d !== undefined && isValue(d) ? undefined : d;
    const both = (d: MaybeValue<number>) => ({ w: d, h: d });
    const diameter =
      r !== undefined
        ? both(scaleValue(2, r))
        : area !== undefined
          ? both(scaleValue(DISC_PER_SQUARE, area))
          : w !== undefined
            ? { w, h: follow(w) }
            : { w: follow(h), h };
    return Ellipse({
      ...rest,
      ...diameter,
      aspectRatio: 1,
      // `opacity` is a RAW channel, so a per-datum accessor has already been
      // evaluated against the row and wrapped; `Ellipse` paints a plain number.
      opacity: opacity === undefined ? undefined : mapRows(opacity, getValue),
    });
  },
  MARK_CHANNELS.circle,
  "circle",
  { overRows: true }
);

// A `RelationalMark` is a mark whose geometry is *derived* from other marks
// via refs — i.e. a connector. Like `createMark` (leaf shapes) and
// `createOperator` (relations over data), this factory yields a value that
// works in BOTH levels:
//   - low-level combinator: `line(opts, [ref(a), ref(b)])` → AST node
//       (explicit-children form, e.g. for a manual `layer([...])`)
//   - chart-builder Mark:    `line(opts)` → a `Mark` consumed by `.layer()` /
//       `.mark()`, in three shapes —
//       · bag form      — applied to a `GoFishRef[]` (e.g. `selectAll(...)`),
//                         one connector through all the refs
//       · split bag form — a fused mark's split is computed by `ChartBuilder`
//                         from the flow it fuses over (see `along` below) and
//                         partitions the bag as the flow's tiers grouped its
//                         rows (`splitByTiers`), producing one
//                         connector PER GROUP. A refs-bag chart spells the
//                         same shape structurally instead: `chart(selectAll(
//                         ...)).flow(group({ by: "species" })).mark(ribbon())`.
//       · pairwise form — `{ from, to }` over rows with two ref columns, one
//                         connector per row (node-link edges)
// `produce(opts, children)` is the only connector-specific part (it builds the
// underlying `connect` node); the rest is shared dual-form plumbing.
//
// Every produced connector node is tagged with the operand nodes/refs it was
// built from (`__relationalOperands`). The `layer` combinator (see
// `graphicalOperators/layer.tsx`) reads this tag to install a default
// `zBelow(self, operand)` paint-order constraint — the connector paints
// under whatever it references — in every call form, including the
// low-level one used standalone inside a manual `layer([...])`. An explicit
// `.zOrder(...)` or `.relate(...)` on the connector's node overrides the
// default (the tag is only consulted when neither has been set).
type RelationalMarkOptions = {
  from?: string;
  to?: string;
  // Names a flow tier by its `by` field: that tier becomes the path tier
  // (threading its groups in order) and every OTHER grouping tier splits.
  // The only free choice a relational mark makes (see `notes/design/
  // relational-mark-default-split.md`'s "The `along` option" section) — the
  // split itself is never spelled directly; it's always the complement,
  // computed by `ChartBuilder` (`applyDefaultRelational`/`computeDefaultBy`)
  // and written into the mark's `inferred` cell, never into `opts`. Omitted:
  // the path tier is inferred from the flow shape instead. Naming a field
  // that matches no tier, or fusing over something that isn't this chart's
  // own flow (a refs bag, or the pairwise `{from,to}` form), is a loud
  // error — `along` never silently no-ops.
  along?: string;
};

/** Tag a produced connector node with the operand nodes/refs it references,
 *  so `layer`'s default-zBelow pass can find them. See the factory doc above. */
function tagRelationalOperands<T extends GoFishAST>(
  node: T,
  operands: GoFishAST[]
): T {
  if (operands.length > 0) {
    (node as any).__relationalOperands = operands;
  }
  return node;
}

// Anchor-tier keys the blank-fusion rewrite rule (see the doc-comment above
// and `ChartBuilder.mark`) carves off a relational mark's opts: purely
// spatial, nothing paint- or path-related. Everything else (fill, stroke,
// strokeWidth, strokeDasharray, opacity, curve, dir, blendMode, along,
// source, target) stays with the connector.
const ANCHOR_KEYS = ["w", "h", "emX", "emY"] as const;

function pickAnchorOpts(opts: Record<string, any>): Record<string, any> {
  const anchor: Record<string, any> = {};
  for (const k of ANCHOR_KEYS) {
    if (k in opts) anchor[k] = opts[k];
  }
  return anchor;
}

/**
 * Tag a bag-form / by-split-form relational mark with the blank-fusion
 * descriptor `ChartBuilder.mark()` reads when the mark is placed directly in
 * `.mark()` position (instead of after an explicit anchor tier via
 * `.layer(...)`):
 *
 *   .mark(R(opts))  ⇒  .mark(blank(anchor(opts))).layer(R(opts))
 *
 * `anchor(opts)` is exactly the `{w, h, emX, emY}` subset (`pickAnchorOpts`);
 * the connector tier is simply the mark AS GIVEN — `produce` (the factory's
 * second argument) only reads the fields it knows about, so the leftover
 * spatial keys are inert on the connector side and no opts-splitting is
 * needed there. `makeAnchor` is a pre-bound `blank(...)` call rather than a
 * bare opts object: `blank` lives in this module, and `ChartBuilder.mark()`
 * lives in chartBuilder.ts, which this module already imports FROM —
 * importing `blank` the other way would cycle.
 *
 * The pairwise `{from, to}` form is never tagged: it already consumes rows
 * with ref columns directly in `.mark()` position and keeps its existing
 * (unfused) behavior.
 *
 * Also carries `type` and `anchorKeys` (the subset of `ANCHOR_KEYS` actually
 * present in `opts`, keyed off `!== undefined` rather than `in` so an
 * explicitly-passed `undefined` doesn't count) — `ChartBuilder.mark()` reads
 * these to throw when the mark lands on the UNFUSED path (an empty-scope tier
 * or refs data) while still carrying anchor keys that would otherwise be
 * silently inert. Threading them here (rather than importing `ANCHOR_KEYS` /
 * `pickAnchorOpts` into chartBuilder.ts) avoids an import cycle: this module
 * already imports `ChartBuilder` FROM chartBuilder.ts.
 *
 * `inferred` is a mutable cell, SEPARATE from `opts`, that `ChartBuilder`
 * writes the computed default split/travel-direction into (issue #752's
 * default-grouping rule — see `notes/design/relational-mark-default-split.md`).
 * It stays disjoint from `opts` on purpose: `opts` is the record of what the
 * user actually wrote (verbatim, serializable — `__serialize.opts` reads the
 * SAME object), so mutating it with a synthesized, non-serializable key
 * function would corrupt the IR and make an inferred `dir` look
 * user-specified. The mark closure (below) reads `inferred` at bag-arrival
 * time for the split (relational marks have no explicit split option — see
 * `along` on `RelationalMarkOptions`) and resolves the travel direction
 * itself: an explicit `opts.dir` always wins over `inferred.dir`.
 */
function tagRelationalFusable(
  mark: object,
  type: string,
  opts: Record<string, any>,
  inferred: InferredRelational,
  { temporal }: Pick<RelationalFusable, "temporal">
): void {
  const anchorOpts = pickAnchorOpts(opts);
  const fusable: RelationalFusable = {
    type,
    opts,
    inferred,
    temporal,
    anchorKeys: Object.keys(anchorOpts).filter(
      (k) => anchorOpts[k] !== undefined
    ),
    makeAnchor: () => blank(pickAnchorOpts(opts)),
  };
  (mark as any).__relationalFusable = fusable;
}

/**
 * The channels a relational mark or a compositor reads once per group: the
 * color channels of its channel map (`fill`, `stroke`) and its raw ones
 * (`enclose`'s `padding`), generated from its descriptor. They are the keys
 * the connector reads per group, so the only ones resolved.
 */
const groupChannelsOf = (type: string): Record<string, "color" | "raw"> =>
  Object.fromEntries(
    Object.entries(
      (MARK_CHANNELS as Record<string, Record<string, string>>)[type] ?? {}
    ).filter(([, kind]) => kind === "color" || kind === "raw")
  ) as Record<string, "color" | "raw">;

/**
 * Resolve a connector's paint (and its other per-group channels) over the
 * `group` it threads (its refs, an edge row, its operands' data, or a flow
 * step's rows): one color per connector, the way a mark's color channel
 * gives one color per mark.
 *
 * A field name is shorthand for an accessor (`"species"` is
 * `(d) => d.species`), so both read a value off each row of the group with
 * `projectByValues`, the projection `by` uses. One distinct value is the
 * connector's: a color channel's goes through the shared color scale
 * (`colorValue`), a raw channel's (`enclose`'s `padding`) is used as it is.
 * Several is a loud error, never a silent first-row pick (mirrors the
 * homogeneity-collapse error `resolveLabelText` throws for `.label(field)`).
 * None passes a string through unchanged (it names no field, so it is a
 * literal color, as for a mark's color channel) and drops an accessor (a
 * group with no rows has nothing for it to read), so a raw function never
 * reaches the node. A `Value` or undefined is left as is.
 *
 * The same resolution serves every mark whose paint is one color: the
 * connectors, `enclose`, and `intersect` (over the rows of its input).
 *
 * Python accessors are resolved first, over exactly the rows that walk reads
 * (`rowsReached`), in one batch call each (`resolveChannelAccessors`).
 */
async function resolveGroupPaint<O extends Record<string, unknown>>(
  type: string,
  opts: O,
  group: unknown
): Promise<O> {
  const paint = groupChannelsOf(type);
  const pending = resolveChannelAccessors(opts, paint, () =>
    rowsReached(group)
  );
  let resolved = isThenable(pending) ? await pending : pending;
  for (const key of Object.keys(paint)) {
    const raw = (resolved as any)[key];
    if (isLiteral(raw)) resolved = { ...resolved, [key]: raw.value };
    if (typeof raw !== "string" && typeof raw !== "function") continue;
    const values = projectByValues(group, raw);
    if (values.length === 0) {
      // No row has a value: a string is then a literal color, and an
      // accessor has nothing to read, so the mark keeps its default.
      if (typeof raw === "function")
        resolved = { ...resolved, [key]: undefined };
      continue;
    }
    if (values.length > 1) {
      const what =
        typeof raw === "string" ? `"${raw}"` : "the accessor's value";
      throw new Error(
        `[gofish] ${type}({ ${key} }): ${what} is not constant across the ` +
          `connected group; make sure the flow this ${type} fuses over ` +
          `groups by that value (or one it agrees with) — or, over a refs ` +
          `bag, add \`flow(group({ by }))\` — or pass an explicit ` +
          `${paint[key] === "raw" ? "value" : "color"}.`
      );
    }
    resolved = {
      ...resolved,
      [key]:
        paint[key] === "raw"
          ? values[0]
          : colorValue(values[0], typeof raw === "string" ? raw : undefined),
    } as O;
  }
  return resolved;
}

declare const relationalMarkBrand: unique symbol;

/**
 * The mark a relational factory (`createRelationalMark`: `line`, `ribbon`,
 * `time.transition`) returns. It is a `NameableMark` whose type remembers that
 * it may fuse: `ChartBuilder.mark()` gives a relational mark a
 * `ChartBuilder | LayerBuilder` result (it rewrites to a two-tier layer when
 * the chart has its own flow), and every other mark a plain `ChartBuilder`.
 * `.name()`, `.label()`, `.zOrder()`, `.hidden()` and `.transition()` carry the fusion tag
 * forward, so they keep the brand; `.translate()` wraps the mark in a fresh
 * one without the tag, so it returns a plain `NameableMark`.
 */
export type RelationalMark = Mark<any> &
  Omit<
    NameableMark<any>,
    "name" | "label" | "zOrder" | "hidden" | "transition"
  > & {
    readonly [relationalMarkBrand]: true;
    name(...args: Parameters<NameableMark<any>["name"]>): RelationalMark;
    label(...args: Parameters<NameableMark<any>["label"]>): RelationalMark;
    zOrder(...args: Parameters<NameableMark<any>["zOrder"]>): RelationalMark;
    hidden(...args: Parameters<NameableMark<any>["hidden"]>): RelationalMark;
    transition(
      ...args: Parameters<NameableMark<any>["transition"]>
    ): RelationalMark;
  };

/**
 * The mark `enclose(opts)` returns: a relational mark that may also stand in
 * `.flow(...)` (`withFlowStep`). Every modifier keeps the tag, so each
 * returns a `FlowStepMark`.
 */
export type FlowStepMark = Mark<any> &
  Operator<any, any> &
  Omit<
    RelationalMark,
    "name" | "label" | "zOrder" | "hidden" | "transition"
  > & {
    name(...args: Parameters<NameableMark<any>["name"]>): FlowStepMark;
    label(...args: Parameters<NameableMark<any>["label"]>): FlowStepMark;
    zOrder(...args: Parameters<NameableMark<any>["zOrder"]>): FlowStepMark;
    hidden(...args: Parameters<NameableMark<any>["hidden"]>): FlowStepMark;
    transition(
      ...args: Parameters<NameableMark<any>["transition"]>
    ): FlowStepMark;
    translate(
      ...args: Parameters<NameableMark<any>["translate"]>
    ): FlowStepMark;
  };

export function createRelationalMark<O extends Record<string, unknown>>(
  type: string,
  produce: (
    opts: StripLive<O>,
    children: GoFishAST[],
    inferred: InferredRelational,
    /** The key of the group of the default split this connector threads;
     *  undefined when the bag is not split. */
    key?: string,
    /** The chart's named layers, where the mark is applied to a chart's
     *  data (a `selectAll(...)` an option names resolves against it);
     *  undefined in the combinator form. */
    layerContext?: LayerContext
  ) => any,
  config: {
    /** A TEMPORAL connector (`time.transition()`): its path tier is the
     *  flow's `time.sequence(...)` rather than a spatial tier, so
     *  `applyDefaultRelational` resolves `along` from the time tier and hands
     *  the clock down through `inferred.time`. */
    temporal?: boolean;
    /** The bag mark may also stand in `.flow(...)` (`enclose`, its
     *  descriptor's `flowStep`): there it is applied to each group's
     *  subtree as its one fresh operand (`flowStepOperator` in compose.ts),
     *  and reads its per-group channels off that operand's rows. */
    flowStep?: boolean;
  } = {}
) {
  function relational(
    options: O | undefined,
    children: GoFishChildrenInput
  ): RelatableMark<any>;
  function relational(options?: O): RelationalMark;
  function relational(options?: O, children?: GoFishChildrenInput): Mark<any> {
    // `live(...)` channels on a connector are ALSO registered as paint slots:
    // the paint layer calls the thunk in attribute position on every paint, so
    // a later pulse patches the attribute without a re-resolve. That is what
    // `liveChannelsOf` is collected for here — it is stamped on each produced
    // node, where `INTERNAL_lower` bakes it into the datum-bound paint slots.
    // The opts the connector is BUILT from are the same ones a leaf mark is
    // built from: each `live(...)` replaced by its value at resolve time (see
    // `resolveLive` below), so the first paint already draws the right thing.
    // A strategy kind used bare is read as its value from here on.
    const opts = withKindValues((options ?? {}) as O);
    const liveChannels = liveChannelsOf(opts);
    // Its `effect` filters each connector's whole drawing; checked once.
    const filter = displayFilter(
      opts.effect as EffectValue | undefined,
      `${type}({ effect })`
    );
    /** The cell `ChartBuilder` writes the computed split / travel direction /
     *  time tier into — see `tagRelationalFusable`'s doc comment. Declared
     *  here, not inside the bag branch below, because `produce` reads it on
     *  every branch. */
    const inferred: InferredRelational = {};
    /** The datum of a connector: the rows it was drawn through, in draw
     *  order (its operands' datums, concatenated), with their column types,
     *  like any leaf's. A field one group agrees on reads off any row
     *  (`d[0].species`), and a projection reads it off all of them
     *  (`projectPath(d, "species")`). Undefined when the operands carry no
     *  data. */
    const groupDatumOf = (operands: GoFishAST[]): unknown[] | undefined => {
      const datums: unknown[][] = operands
        .map((o) => (o as any).datum)
        .filter((d) => d !== undefined);
      if (datums.length === 0) return undefined;
      return datums.reduce<unknown[]>(
        (rows, d) => copyColumnTypes(rows, d),
        joined(datums)
      );
    };
    /** The opts `produce` is built from: each `live(...)` channel replaced by
     *  its value at the connector's datum (the same substitution a leaf mark's
     *  channels get — see `withLiveStatics`). */
    const resolveLive = (o: O, datum: unknown): StripLive<O> =>
      withLiveStatics(o, liveChannels, datum);
    /** Tag a produced connector with its operands, the datum it carries, and
     *  the paint-time thunks for its live channels. */
    const finish = (
      node: GoFishNode,
      operands: GoFishAST[],
      datum: unknown
    ): GoFishNode => {
      // A fresh operand (a node the connector holds as its own child, as
      // `enclose(opts, [spread(...)])` does) is painted by the connector,
      // over its own drawing: only operands placed elsewhere need the
      // paint-below default.
      tagRelationalOperands(
        node,
        operands.filter((o) => !(o instanceof GoFishNode && o.parent === node))
      );
      if (datum !== undefined && (node as any).datum === undefined)
        (node as any).datum = datum;
      if (liveChannels)
        (node as any).__gfLive = { ...(node as any).__gfLive, ...liveChannels };
      return applyFilter(node, filter);
    };
    /** Build one connector over `operands` from `o`: its paint (and other
     *  per-group channels) read off the rows `group` reaches, its live
     *  channels at `datum`, tagged by `finish`. */
    const build = async (
      o: O,
      group: unknown,
      operands: GoFishAST[],
      datum: unknown,
      key?: string,
      layerContext?: LayerContext
    ): Promise<GoFishNode> => {
      const paint = await resolveGroupPaint(type, o, group);
      // The one call of its `produce`, with its `live()` channels evaluated
      // at resolve, in the scope of the context it is applied in.
      const node = await withRegistrar(layerContext?.registrar, () =>
        produce(
          resolveLive(paint, datum),
          operands,
          inferred,
          key,
          layerContext
        )
      );
      return finish(node as GoFishNode, operands, datum);
    };
    /** The rows a bag of operands reaches: each operand's datum (a ref's is
     *  its node's, a node's its own). */
    const rowsOf = (operands: GoFishAST[]): unknown[] =>
      operands.map((o) => (o as any).datum);

    // Low-level combinator form: connect the given children directly.
    if (children !== undefined) {
      // It is a mark, as every combinator is, so each build of the spec builds
      // its children (`firstFit`), and it carries its IR tag. The children may
      // be a PROMISE of an array: `map` is async, so the low-level
      // `line(opts, map(rows, ...))` form hands one in.
      const connector = combinator(
        (operands) =>
          // The connector's paint is read off its operands' data.
          build(opts, rowsOf(operands), operands, groupDatumOf(operands)),
        type,
        opts,
        children
      );
      return tagCombinator(connector, type, opts, children);
    }

    // Pairwise `{ from, to }` form: one connector per row. The SPATIAL
    // connector options (`from`/`to`/`along`) are read off a cast rather than
    // off `O` itself, because not every relational mark is spatial: a
    // temporal one (`time.transition()`) has none of them — its path tier is
    // the flow's `time.sequence(...)` and it has no pairwise form.
    const spatialOpts = opts as RelationalMarkOptions;
    if (spatialOpts.from !== undefined && spatialOpts.to !== undefined) {
      if ((opts as any).along !== undefined) {
        throw new Error(
          `${type}({ along: "${(opts as any).along}" }): along names a tier ` +
            `of this chart's flow; the pairwise { from, to } form connects ` +
            `two columns of ref-bearing rows, not a flow — remove \`along\`.`
        );
      }
      const from = spatialOpts.from;
      const to = spatialOpts.to;
      const mark: Mark<any[]> = async (rows: any[], _key, layerContext) => {
        const segments = await Promise.all(
          rows.map(async (row) => {
            const a = row[from];
            const b = row[to];
            if (!(a instanceof GoFishRef) || !(b instanceof GoFishRef)) {
              throw new Error(
                `${type}({ from: "${from}", to: "${to}" }): columns "${from}"/"${to}" ` +
                  `must hold node refs — run resolve(["${from}", "${to}"], ` +
                  `{ from: selectAll(...) }) in the flow first.`
              );
            }
            // An edge's paint is read off its own row; its datum is the
            // one-row list `[row]`.
            const datum = [row];
            return build(opts, datum, [a, b], datum, undefined, layerContext);
          })
        );
        return Layer({}, segments);
      };
      const result = withWire(nameableMark(mark), { type, opts });
      return result;
    }

    // Bag form: applied to a `GoFishRef[]` (e.g. `selectAll(...)`), with an
    // optional split into one connector per group. The split is read HERE,
    // at bag-arrival (invocation) time, off `inferred` — never off `opts`:
    // relational marks have no explicit split option, and `along` only NAMES
    // the path tier, it never spells the split itself. `ChartBuilder` computes
    // the split (and travel direction)
    // AFTER this mark is constructed, from the rest of the flow assembled in
    // `.mark()`/`.layer()`, and writes it into `inferred`, a cell disjoint
    // from `opts` (see `tagRelationalFusable`'s doc comment). `opts.dir`, if
    // given, still wins over the inferred travel direction.
    const mark: Mark<GoFishRef[]> = async (
      d: GoFishRef[],
      _key,
      layerContext
    ) => {
      const split = inferred.split;
      const dir = (opts as any).dir ?? inferred.dir;
      // Only allocate a copy when there's actually an inferred `dir` to
      // splice in — `produce` (line/ribbon's Connect call) reads `o.dir` off
      // whatever opts object it's given, defaulting to "x" itself when
      // absent, so this is a no-op when nothing was inferred.
      const baseOpts: O =
        (opts as any).dir === undefined && dir !== undefined
          ? ({ ...opts, dir } as O)
          : opts;

      if (split !== undefined) {
        const entries = splitByTiers(split, d);
        const nodes = await Promise.all(
          [...entries].map(([key, groupRefs]) =>
            build(
              baseOpts,
              rowsOf(groupRefs),
              groupRefs,
              groupDatumOf(groupRefs),
              key,
              layerContext
            )
          )
        );
        return Layer({}, nodes);
      }

      // Unsplit: one connector through the whole bag, treated as a single
      // group for `resolveGroupPaint`.
      return build(
        baseOpts,
        rowsOf(d),
        d,
        groupDatumOf(d),
        undefined,
        layerContext
      );
    };
    const result = withWire(nameableMark(mark), { type, opts });
    tagRelationalFusable(result, type, opts, inferred, config);
    withFlowStep(result, config.flowStep);
    return result;
  }
  return relational;
}

export type LineOptions = WithEffect & {
  fill?: MaybeValue<string> | LiveValue;
  stroke?: MaybeValue<string> | LiveValue;
  strokeWidth?: number | LiveValue;
  strokeDasharray?: string;
  opacity?: number | LiveValue;
  blendMode?: BlendMode;
  // Screen-space path shape, made by a call in the Curve family
  // (`Curve.bezier()`, `Curve.orthogonal()`, `Curve.arc({ direction })`,
  // `Curve.perfectArrows({ bow })`, …). The single path-shaping key.
  curve?: Curve;
  dir?: "x" | "y";
  // Anchor mode: pin each endpoint to a normalized point on its mark's bbox
  // (Bluefish-style `Line`) instead of the center — for ropes, node-link edges,
  // etc. When given, the anchor points win over the routed center path.
  source?: AnchorSpec;
  target?: AnchorSpec;
  from?: string;
  to?: string;
  // Names a flow tier by its `by` field — see `RelationalMarkOptions.along`'s
  // doc comment for the full semantics.
  along?: string;
  // Anchor-tier keys for the blank-fusion sugar: placing `line(opts)` directly
  // in `.mark()` position elaborates to `.mark(blank({w,h,emX,emY})).layer(line(opts))`
  // (see `createRelationalMark`'s `tagRelationalFusable`). Purely spatial —
  // `line`'s own `produce` ignores them; they only size/position the
  // invisible anchor blank() the sugar synthesizes. Accepts the same
  // channel-value shapes as a leaf mark's "size" channel (e.g. rect's `h`) —
  // a field name, a `Value<number>`, or a `field(...)` pipeline like
  // `field("count").sum()` — since they're forwarded verbatim to the
  // synthesized `blank()`, which evaluates them the same way.
  w?: number | string | Value<number> | FieldExpr;
  h?: number | string | Value<number> | FieldExpr;
  emX?: boolean;
  emY?: boolean;
  /** The shape form: each row's position. Given, the line owns its rows and
   *  draws one path per group through them, sorted by `x`. */
  x?: ShapeChannel;
  y?: ShapeChannel;
};

/** A position or value channel of the shape form of `ribbon` and `line`:
 *  read once per row (a column name, an accessor, or a `field(...)`
 *  expression), or a function expression read at the mark's parameter t
 *  (`fun(...)`, `f.domain()`). */
export type ShapeChannel =
  | string
  | ((d: any) => unknown)
  | FieldExpr
  | FunctionExpr;

/** The options only the connector form of `ribbon` and `line` reads. */
const CONNECTOR_ONLY = [
  "dir",
  "from",
  "to",
  "along",
  "source",
  "target",
  "emX",
  "emY",
] as const;

/**
 * The shape form of `ribbon` and `line`: a mark that owns its rows and
 * builds one {@link Band} node per group, through them. `parameter` and
 * `value` name the two channels it reads per row: `x` and `h` for
 * `ribbon({ x, h })`, `y` and `w` for `ribbon({ y, w })`, `x` and `y` for
 * `line({ x, y })`. A ribbon's values are amounts from a baseline, which its
 * parent places, and it is filled; a line's are positions, and it is a path.
 * Its paint is read once per group, as the connector's is
 * (`resolveGroupPaint`).
 */
function shapeForm(
  type: "ribbon" | "line",
  options: Record<string, any>,
  axis: 0 | 1,
  parameter: string,
  value: string
): NameableMark<any> {
  const opts = withKindValues(options);
  for (const key of CONNECTOR_ONLY)
    if (opts[key] !== undefined)
      throw new Error(
        `[gofish] ${type}({ ${parameter}, ${key} }): \`${key}\` belongs to ` +
          `the connector form, which joins marks another flow placed. The ` +
          `shape form, with \`${parameter}\`, places its own rows; remove ` +
          `\`${key}\`, or drop \`${parameter}\` for the connector form.`
      );
  for (const key of type === "line" ? ["h", "w"] : [axis === 0 ? "w" : "h"])
    if (opts[key] !== undefined)
      throw new Error(
        `[gofish] ${type}({ ${parameter}, ${key} }): the shape form reads ` +
          `${parameter} and ${value}; \`${key}\` is not one of its channels.`
      );
  if (opts[value] === undefined)
    throw new Error(
      `[gofish] ${type}({ ${parameter} }): the shape form needs \`${value}\` ` +
        `too, the value at each ${parameter}.`
    );
  const curve = (opts.curve ?? monotone()) as Curve;
  if (!["linear", "step", "monotone", "smooth"].includes(curve.kind))
    throw new Error(
      `[gofish] ${type}({ ${parameter}, curve: Curve.${curve.kind}() }): the ` +
        `shape form reads its curve over ${parameter}, so it takes ` +
        `Curve.linear(), Curve.step(), Curve.monotone() or Curve.smooth().`
    );
  const closed = type === "ribbon";
  const filter = displayFilter(
    opts.effect as EffectValue | undefined,
    `${type}({ effect })`
  );
  const liveChannels = liveChannelsOf(opts);
  const channels = (MARK_CHANNELS as Record<string, Record<string, string>>)[
    type
  ];
  const mark: Mark<any[]> = async (rows, key, given) => {
    const layerContext = markContext(given);
    const pending = resolveChannelAccessors(opts, channels, () => rows);
    const accessors = isThenable(pending) ? await pending : pending;
    const paint = await resolveGroupPaint(type, accessors, rows);
    const o = withLiveStatics(paint, liveChannels, rows) as Record<string, any>;
    // A channel that holds a function expression (a function value, or a
    // reduce that returns a function for this group) gives the mark a
    // parameter t, which every function channel is read at; rows are not
    // read at t.
    const ofT =
      groupFun(o[parameter], rows) !== undefined ||
      groupFun(o[value], rows) !== undefined;
    if (ofT && opts.curve !== undefined)
      throw new Error(
        `[gofish] ${type}({ ${parameter}, ${value}, curve }): a curve says ` +
          `how a ${type} runs between its rows, but these channels hold ` +
          `functions of t, which run as they are. Remove curve.`
      );
    const along = { name: parameter, accessor: o[parameter] };
    const values = {
      name: value,
      accessor: o[value],
      kind: closed ? ("amount" as const) : ("position" as const),
    };
    const node = withRegistrar(layerContext.registrar, () =>
      Band({
        axis,
        ...(ofT
          ? bandOfFunctions(type, rows, along, values, key)
          : bandOfRows(
              type,
              rows,
              along,
              values,
              curve as ParameterCurve,
              key
            )),
        origin: closed ? "free" : "pinned",
        closed,
        inset: opts.inset,
        fill: o.fill,
        stroke: o.stroke,
        strokeWidth: o.strokeWidth,
        strokeDasharray: o.strokeDasharray,
        opacity: o.opacity,
        blendMode: o.blendMode,
      })
    );
    node.swatch = closed ? bandSwatch(o) : pathSwatch(o);
    if (liveChannels) (node as any).__gfLive = liveChannels;
    applyFilter(node, filter);
    return sealComponent(node, rows);
  };
  return withWire(nameableMark(mark), { type, opts: options });
}

/** A line's swatch: a short line across the swatch's box, in its stroke, or
 *  in `fill` where it is given one. */
const lineSwatch: DrawSwatch = ({ w, h, fill, stroke, ...pen }) =>
  ((rows: any[], key: any, context: any) => {
    // The line's two points are one row, whose paint is read once.
    const paint = fill ?? stroke;
    return (Layer as any)({ w: 1.6 * w, h }, [
      line({
        x: "x",
        y: () => 0,
        curve: linear(),
        ...pen,
        stroke: typeof paint === "function" ? paint(rows[0]) : paint,
      } as any)(
        [0, 1].map((x) => ({ ...rows[0], x })),
        key,
        context
      ),
    ]);
  }) as unknown as Mark<any>;

/** The swatch of either form of `line`, drawn in its stroke, or in its fill
 *  color when it sets none. */
const pathSwatch = (o: SwatchStyle): Swatch => ({
  draw: lineSwatch,
  style: {
    stroke: o.stroke ?? o.fill,
    strokeWidth: o.strokeWidth ?? 1,
    strokeDasharray: o.strokeDasharray,
    opacity: o.opacity,
  },
});

/** The swatch of either form of `ribbon`, a filled band: a square. */
const bandSwatch = (o: SwatchStyle): Swatch => ({
  draw: squareSwatch,
  style: {
    fill: o.fill,
    stroke: o.stroke,
    strokeWidth: o.strokeWidth ?? 0,
    opacity: o.opacity,
  },
});

/** `node`, a connector, with its mark's swatch. */
const withSwatch = async (
  node: GoFishNode | PromiseLike<GoFishNode>,
  swatch: Swatch
): Promise<GoFishNode> => {
  const built = await node;
  built.swatch = swatch;
  return built;
};

// `line`'s connector form — a center-mode connector (the "line" component):
// the path between the centers of consecutive marks. `route` picks the shape
// (linear | bezier | orthogonal | arc | perfectArrows | …).
const lineConnector = createRelationalMark<LineOptions>(
  "line",
  (o, children, inferred) =>
    withSwatch(
      Connect(
        {
          // Omitted, a route between points runs along the axis they spread
          // over more (connect.tsx).
          direction: o.dir,
          mode: "center",
          fill: o.fill,
          stroke: o.stroke,
          strokeWidth: o.strokeWidth ?? 1,
          strokeDasharray: o.strokeDasharray,
          opacity: o.opacity,
          blendMode: o.blendMode,
          // Omitted ⇒ "auto": connect smooths (monotone) when the connected
          // points share a continuous connection axis, else a straight line.
          curve: o.curve,
          source: o.source,
          target: o.target,
          along: inferred.along,
          parameterAxis: inferred.parameterAxis,
        },
        children
      ),
      pathSwatch(o as SwatchStyle)
    )
);

/**
 * `line` has two forms, picked by whether a position channel is given:
 *
 * - `line({ x, y })`, the shape form: the mark owns its rows and draws one
 *   path per group through them, sorted by `x` ({@link shapeForm}).
 * - `line(opts)` with no `x` or `y`, the connector form: the path between
 *   the centers of consecutive marks another flow placed, over a ref bag, a
 *   pairwise `{ from, to }`, or a combinator's children.
 */
export function line(
  options: LineOptions & { x: ShapeChannel; y: ShapeChannel }
): NameableMark<any>;
export function line(
  options: LineOptions | undefined,
  children: GoFishChildrenInput
): RelatableMark<any>;
export function line(options?: LineOptions): RelationalMark;
export function line(
  options?: LineOptions,
  children?: GoFishChildrenInput
): Mark<any> {
  if (options?.x === undefined && options?.y === undefined)
    return children === undefined
      ? lineConnector(options)
      : lineConnector(options, children);
  if (children !== undefined)
    throw new Error(
      "[gofish] line({ x, y }, children): the shape form draws its own rows; " +
        "the combinator form joins its children. Drop x and y to join the " +
        "children."
    );
  if (options.x === undefined)
    throw new Error(
      "[gofish] line({ y }): the shape form needs `x` too: a line runs " +
        "through its rows sorted by x."
    );
  return shapeForm("line", options, 0, "x", "y");
}

export type RibbonOptions = WithEffect & {
  fill?: MaybeValue<string> | LiveValue;
  stroke?: MaybeValue<string> | LiveValue;
  strokeWidth?: number | LiveValue;
  opacity?: number | LiveValue;
  blendMode?: BlendMode;
  dir?: "x" | "y";
  // Screen-space path shape for the band edges (`"linear"` | `bezier()`).
  // Edge mode honors linear (linear band) vs bezier (S-curve band).
  curve?: Curve;
  from?: string;
  to?: string;
  // Names a flow tier by its `by` field — see `RelationalMarkOptions.along`'s
  // doc comment for the full semantics.
  along?: string;
  // Anchor-tier keys for the blank-fusion sugar: placing `ribbon(opts)` directly
  // in `.mark()` position elaborates to `.mark(blank({w,h,emX,emY})).layer(ribbon(opts))`
  // (see `createRelationalMark`'s `tagRelationalFusable`). Purely spatial —
  // `ribbon`'s own `produce` ignores them; they only size/position the
  // invisible anchor blank() the sugar synthesizes. Accepts the same
  // channel-value shapes as a leaf mark's "size" channel (e.g. rect's `h`) —
  // a field name, a `Value<number>`, or a `field(...)` pipeline like
  // `field("count").sum()` — since they're forwarded verbatim to the
  // synthesized `blank()`, which evaluates them the same way.
  // In the shape form they are the band's values: a column, or a function
  // expression read at the mark's parameter t.
  w?: number | string | Value<number> | FieldExpr | FunctionExpr;
  h?: number | string | Value<number> | FieldExpr | FunctionExpr;
  emX?: boolean;
  emY?: boolean;
  /** The shape form: pixels the band is drawn in by, from each end of its
   *  parameter and up from its baseline, so the bands of a partition's
   *  cells are drawn apart. It changes only what is drawn: the band's box
   *  is the same. */
  inset?: number;
  /** The shape form: each row's position along the band, or a function
   *  expression's `domain()`. `x` with `h` is a band over x, of height h
   *  from its baseline; `y` with `w` is a band over y, of width w. */
  x?: ShapeChannel;
  y?: ShapeChannel;
};

// `ribbon`'s connector form — an edge-mode connector: a filled band between
// the facing edges of consecutive marks (sankey ribbons, bands between
// discrete marks).
const ribbonConnector = createRelationalMark<RibbonOptions>(
  "ribbon",
  (o, children, inferred) =>
    withSwatch(
      Connect(
        {
          direction: o.dir ?? "x",
          mode: "edge",
          blendMode: o.blendMode ?? "normal",
          fill: o.fill,
          stroke: o.stroke,
          strokeWidth: o.strokeWidth ?? 0,
          opacity: o.opacity,
          // Omitted ⇒ "auto": a smooth (monotone) band over a continuous
          // connection axis, else a bezier band.
          curve: o.curve,
          along: inferred.along,
          parameterAxis: inferred.parameterAxis,
        },
        children
      ),
      bandSwatch(o as SwatchStyle)
    )
);

/**
 * `ribbon` has two forms, picked by whether a position channel is given:
 *
 * - `ribbon({ x, h })` or `ribbon({ y, w })`, the shape form: the mark owns
 *   its rows and draws one band per group, from its baseline to `h` (or
 *   `w`) at each row's `x` (or `y`), sorted by it ({@link shapeForm}).
 * - `ribbon(opts)` with no `x` or `y`, the connector form: a band between
 *   the facing edges of consecutive marks another flow placed, over a ref
 *   bag, a pairwise `{ from, to }`, or a combinator's children.
 */
export function ribbon(
  options: RibbonOptions & ({ x: ShapeChannel } | { y: ShapeChannel })
): NameableMark<any>;
export function ribbon(
  options: RibbonOptions | undefined,
  children: GoFishChildrenInput
): RelatableMark<any>;
export function ribbon(options?: RibbonOptions): RelationalMark;
export function ribbon(
  options?: RibbonOptions,
  children?: GoFishChildrenInput
): Mark<any> {
  if (options?.x === undefined && options?.y === undefined) {
    for (const [key, at] of [
      ["h", "x"],
      ["w", "y"],
    ] as const)
      if (isFunValue(options?.[key]))
        throw new Error(
          `[gofish] ribbon({ ${key} }): ${key} holds a function of t, which ` +
            `the shape form reads; give it ${at} too, the function's ` +
            `domain: ribbon({ ${at}: f.domain(), ${key}: f }).`
        );
    if (options?.inset !== undefined)
      throw new Error(
        "[gofish] ribbon({ inset }): inset draws in the band of the shape " +
          "form, ribbon({ x, h }) or ribbon({ y, w }). The connector form " +
          "joins the edges of other marks, which it does not draw in."
      );
    return children === undefined
      ? ribbonConnector(options)
      : ribbonConnector(options, children);
  }
  if (children !== undefined)
    throw new Error(
      "[gofish] ribbon({ x }, children): the shape form draws its own rows; " +
        "the combinator form joins its children. Drop x and y to join the " +
        "children."
    );
  if (options.x !== undefined && options.y !== undefined)
    throw new Error(
      "[gofish] ribbon({ x, y }): the shape form runs along one axis: " +
        "ribbon({ x, h }) is a band over x, ribbon({ y, w }) a band over y."
    );
  return options.x !== undefined
    ? shapeForm("ribbon", options, 0, "x", "h")
    : shapeForm("ribbon", options, 1, "y", "w");
}

/**
 * Draw an outline around nodes, under them: their padded bounding box
 * (`Shape.box()`, the default), the smallest ellipse around them
 * (`Shape.oval()`), the padded members with arc corners (`Shape.fillet()`), or
 * a smooth region (`Shape.blob()`, `Shape.hull()`, `Shape.spine()`). The node
 * is built in `graphicalOperators/enclose.tsx`.
 *
 * - `enclose(opts, children)`: around the children. Fresh children are laid
 *   out as `layer` lays them out; `ref(...)` children and `.relate()`
 *   operands are enclosed where they are.
 * - `chart(selectAll(name)).mark(enclose(opts))`: around the selected nodes,
 *   one outline per group when the flow groups them.
 * - `chart(rows).flow(..., enclose(opts), ...)`: around each group's subtree,
 *   laid out with it, so the operator above packs or places the outline.
 */
const encloseMark = createRelationalMark<EncloseOptions>(
  "enclose",
  (o, children, _inferred, _key, layerContext) =>
    encloseNode(o as EncloseResolved, children, layerContext),
  { flowStep: true }
);
export function enclose(
  options: EncloseOptions | undefined,
  children: GoFishChildrenInput
): RelatableMark<any>;
/** The bag form in `.mark(...)`, the flow step in `.flow(...)`. */
export function enclose(options?: EncloseOptions): FlowStepMark;
export function enclose(
  options?: EncloseOptions,
  children?: GoFishChildrenInput
): FlowStepMark | RelatableMark<any> {
  return children === undefined
    ? (encloseMark(options) as unknown as FlowStepMark)
    : encloseMark(options, children);
}

/**
 * `blank()` — an invisible positioning guide: a hidden `rect`. It takes part
 * in layout, carries a datum, anchors refs (`selectAll`) and seeds the color
 * scale exactly as a `rect` does, and it never paints: `.hidden()` has no
 * effect on it, `fill` reaches the color scale only, and it takes no
 * paint-only options (stroke, corner radius). Like any hidden mark it keeps
 * its shape, so under a compositor a blank operand gives its box. See `Blank`
 * in `shapes/rect.tsx`.
 */
export function blank<T extends Record<string, any>>({
  emX,
  emY,
  w = 0,
  h = 0,
  fill,
  debug,
}: {
  emX?: boolean;
  emY?: boolean;
  // Same channel-value shapes rect's "size" channel accepts (see
  // `DeriveMarkProps` in channels.ts) — blank() runs the same channel
  // encoding as `rect` below, so a field name, `Value<number>`, or
  // `field(...)` pipeline (e.g. `field("count").sum()`) evaluates identically.
  w?: number | (keyof T & string) | Value<number> | FieldExpr;
  h?: number | (keyof T & string) | Value<number> | FieldExpr;
  fill?: string | (keyof T & string);
  debug?: boolean;
} = {}): Mark<T[]> {
  // A rect's dims/layout/datum with rect's paint removed (and `{ type:
  // "blank" }` on the wire) — see `Blank` / `baseBlank` in shapes/rect.tsx.
  return baseBlank<T>({
    emX,
    emY,
    w,
    h,
    fill,
    debug,
  });
}

/* ---- mark-combinator forms for layer and the compositing operators ---- */

/**
 * A mark with chainable .name, .label, .relate, and a top-level .render()
 * for combinator-form callsites whose children carry their own data
 * (e.g. `layer([Chart(...).flow(...).mark(...), ...]).render(container, opts)`).
 *
 * Mark children that read field accessors will be called with `undefined` data
 * if you call `.render()` directly — for those, wrap in a Chart instead:
 *   `chart(data).mark(layer([rect({h: "v"}), ...])).render(container, opts)`.
 */
export type RelatableMark<T> = Mark<T> & {
  name(layerName: string | Token): RelatableMark<T>;
  label(accessor: LabelAccessor, options?: LabelOptions): RelatableMark<T>;
  zOrder(value: ZOrderValue<T>): RelatableMark<T>;
  hidden(value?: HiddenValue<T>): RelatableMark<T>;
  relate(fn: RelateFn): RelatableMark<T>;
  /** See `NameableMark.anchors`. */
  anchors(sets: Record<string, AnchorSink>): NameableMark<T>;
  render(
    container: Parameters<GoFishNode["render"]>[0],
    options: Parameters<GoFishNode["render"]>[1]
  ): Promise<ReturnType<GoFishNode["render"]>>;
  toSVG(options?: Parameters<GoFishNode["toSVG"]>[0]): Promise<string>;
  toSVGElement(
    options?: Parameters<GoFishNode["toSVGElement"]>[0]
  ): Promise<SVGSVGElement>;
  save(
    filename: string,
    options?: Parameters<GoFishNode["save"]>[1]
  ): Promise<void>;
};

/**
 * `.relate(fn)` — runs a relate callback on each produced node (see
 * `GoFishNode.relate`). Unlike `.name()`/`.label()`, it intentionally carries
 * no `tag`: a related mark drops its IR-serialize tag (related marks aren't
 * serialized), matching the pre-factory behavior.
 */
const relateModifier = {
  name: "relate",
  apply: async (node, _layerContext, datum, fn) => {
    await node.relate(fn, datum);
  },
} satisfies ModifierConfig<[fn: RelateFn]>;

function makeRelatableMark<T>(base: Mark<T>): RelatableMark<T> {
  return attachModifiers(base, [
    nameModifier,
    labelModifier,
    relateModifier,
    zOrderModifier,
    hiddenModifier,
  ]) as unknown as RelatableMark<T>;
}

/** A combinator with a node of its own over its children: `lay` makes the node
 *  from them. Each child is a mark position over the combinator's own input. */
function combinator(
  lay: (children: GoFishAST[]) => GoFishNode | Promise<GoFishNode>,
  type: string,
  opts: object,
  children: GoFishChildrenInput
): RelatableMark<any> {
  rejectChoices(opts, `${type}()`);
  return makeRelatableMark(async (d, key, given) => {
    const node = await lay(
      await reifyChildren(children, markContext(given), d, key)
    );
    // A connector has the datum of its operands. Any other node has the rows
    // it is built over, as in every combinator.
    node.datum ??= datumOfInput(d);
    return node;
  });
}

/** The mark form of a node operator (`position`, `offset`, `arrow`):
 *  `position({ x, y }, [child])`, or with the options left out. */
const nodeOperatorMark =
  <O extends object>(
    lowLevel: (opts: O, children: GoFishAST[]) => PromiseLike<GoFishAST>,
    type: string
  ) =>
  (
    ...args: [O, GoFishChildrenInput] | [GoFishChildrenInput]
  ): RelatableMark<any> => {
    const [opts, children] = args.length === 2 ? args : [{} as O, args[0]];
    return combinator(
      async (nodes) => (await lowLevel(opts, nodes)) as GoFishNode,
      type,
      opts,
      children
    );
  };

export const position = nodeOperatorMark<PositionNodeOptions>(
  Position,
  "position"
);
export const offset = nodeOperatorMark<{ x?: number; y?: number }>(
  Offset,
  "offset"
);
export const arrow = nodeOperatorMark<ArrowOpts>(Arrow, "arrow");

/** The channels of a layer's options (its box), from its descriptor. */
const LAYER_CHANNELS = MARK_CHANNELS.layer as Record<
  string,
  ChannelType | undefined
>;

/**
 * Mark-combinator form of layer. Resolves each child against the per-datum
 * data and wraps the resulting nodes in a Layer. Children may be anything a
 * mark position holds (`resolveMarkResult`):
 *   - Mark functions (called with the parent's data),
 *   - charts and chains (an empty scope binds the parent's data),
 *   - already-resolved GoFishNodes (e.g. ref(...)).
 * Supports `.name()`, `.label()`, `.relate()`, and a top-level `.render()`.
 */
export function layer<T>(marks: MarkChild[]): RelatableMark<T>;
export function layer<T>(
  opts: Record<string, any>,
  marks: MarkChild[]
): RelatableMark<T>;
export function layer<T>(
  marksOrOpts: MarkChild[] | Record<string, any>,
  maybeMarks?: MarkChild[]
): RelatableMark<T> {
  const opts = Array.isArray(marksOrOpts) ? {} : withKindValues(marksOrOpts);
  const marks = (Array.isArray(marksOrOpts) ? marksOrOpts : maybeMarks) ?? [];
  const withChildren =
    (children: readonly MarkChild[]): Mark<T> =>
    async (d, key, _layerContext) => {
      // A layer establishes its OWN name scope: `.name(...)` registrations of
      // its children go into a registry nested in the enclosing one
      // (`LayerContext.child`). A `ref(name)`/`selectAll(name)` reads the
      // nearest scope that has the name (`LayerContext.lookup`), so a layer
      // repeated per `spread` cell finds its own cell's `bars`, while a
      // `selectAll("bars")` outside the spread gathers every cell's. Resolve
      // sequentially so a child referencing a name sees earlier siblings'
      // registrations.
      const sharedContext = markContext(_layerContext).child();
      const resolved: GoFishNode[] = [];
      for (const m of children) {
        // Each child is a mark position over this layer's rows: an empty-scope
        // `chart()` child (or a chain whose first tier is one) binds them
        // (issue #243, #1181), as in every combinator and `.mark(...)`.
        resolved.push(await resolveMarkResult(m, sharedContext, d, key));
      }
      // Its box is read off its rows, as a mark's channels are
      // (`MARK_CHANNELS.layer`, from its descriptor): `w: "length"` is the
      // sum of the rows' lengths, a data-valued size, as on `spread`.
      const rows = d as unknown as unknown[];
      const pending = resolveChannelAccessors(opts, LAYER_CHANNELS, () => rows);
      const accessors = isThenable(pending) ? await pending : pending;
      const box = withRegistrar(sharedContext.registrar, () =>
        Object.fromEntries(
          Object.entries(accessors).map(([k, v]) => {
            const kind = LAYER_CHANNELS[k];
            return [k, kind === undefined ? v : CHANNEL_INFER[kind](v, rows)];
          })
        )
      );
      const node = await Layer(box, resolved);
      node.datum = datumOfInput(d as unknown[]);
      // Its `.relate()` clauses are resolved in the same context.
      node._names = sharedContext;
      return node;
    };
  // Each child is applied to the layer's own input.
  const base = forwardInputsResolver(withChildren(marks), marks, (children) =>
    withChildren(children as MarkChild[])
  );
  return tagCombinator(makeRelatableMark(base), "layer", opts, marks);
}

/** The mark-combinator form of a compositing operator (porterDuff.tsx):
 *  `union([a, b])` or `union(opts, [a, b, ...])`. `irType` is its wire
 *  type, the same name. */
function makeCompositeCombinator<O extends object>(
  lowLevel: (opts: any, children: any) => any,
  irType: string
) {
  function fn<T>(marks: MarkChild[]): NameableMark<T>;
  function fn<T>(opts: O, marks: MarkChild[]): NameableMark<T>;
  function fn<T>(
    optsOrMarks: O | MarkChild[],
    maybeMarks?: MarkChild[]
  ): NameableMark<T> {
    const opts = Array.isArray(optsOrMarks) ? {} : optsOrMarks;
    const marks = (Array.isArray(optsOrMarks) ? optsOrMarks : maybeMarks) ?? [];
    const withChildren =
      (children: readonly MarkChild[]): Mark<T> =>
      async (d, key, given) => {
        const layerContext = markContext(given);
        const operands = await resolveEach(children, layerContext, (m) =>
          resolveMarkResult(m, layerContext, d, key)
        );
        // Its paint (`fill` and `stroke`) is read off its input, as a
        // connector's is off the group it threads.
        const paintOpts = await resolveGroupPaint(irType, opts, d);
        const node = await lowLevel(paintOpts, operands);
        node.datum = datumOfInput(d as unknown[]);
        return node;
      };
    // Each child is applied to the combinator's own input.
    const base = forwardInputsResolver(withChildren(marks), marks, (children) =>
      withChildren(children as MarkChild[])
    );
    return tagCombinator(nameableMark(base), irType, opts, marks);
  }
  return fn;
}

// The second arg is the IR/serialize wire type, which is the public name.
export const union = makeCompositeCombinator<UnionOptions>(Union, "union");
export const intersect = makeCompositeCombinator<IntersectOptions>(
  Intersect,
  "intersect"
);
export const subtract = makeCompositeCombinator<SubtractOptions>(
  Subtract,
  "subtract"
);
export const exclude = makeCompositeCombinator<ExcludeOptions>(
  Exclude,
  "exclude"
);
export const atop = makeCompositeCombinator<AtopOptions>(Atop, "atop");
