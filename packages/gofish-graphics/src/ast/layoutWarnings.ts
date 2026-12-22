// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Overview — /internals/layout/passes
// </gofish-wiki>

import type { GoFishNode } from "./_node";
import type { DistributeConstraint } from "./constraints/distribute";
import { spacingOn } from "./constraints/gap";
import { axisIndex, axisName } from "./constraints/shared";
import { cellBoxesOf, isGridConstraint, shareTracks } from "./constraints/grid";
import type { Extent } from "./extent";
import { innermostSpace } from "./_ref";
import { room } from "../util";
import * as Pwl from "./solver/pwl";
import { measuredInPixels, unitPlural } from "./measure";
import type { HasUnit } from "./schema";
import type { Slot } from "./solver/scopes";
import { isFullTurn } from "./dims";
import { isFr, printLength, type Length, type LengthValue } from "./length";

/**
 * A problem layout found and drew through anyway (#493): the render keeps
 * its size, the drawing overflows it, and this says why. Every warning is
 * printed once with the prefix {@link LAYOUT_WARNING_PREFIX} and is on the
 * `View` the render returns (`view.warnings`).
 *
 * - `fixed-overflow`: the fixed parts of a node (literal spacing, literal
 *   sizes and positions, text, chrome) need more pixels on an axis than the
 *   slot it is given. No σ fits, so the parts that scale are drawn as if
 *   the fixed parts took no room, and the drawing overflows.
 * - `ink-overflow`: what the graphic draws reaches past the canvas for
 *   another reason: a node the claim walk cannot place (ink), so it took
 *   no room.
 * - `mixed-sizes`: a flexible size (a part of a chain with no size of its
 *   own, an `fr` size or gap: a share of the chain's room) sits in a scope
 *   that data sizes. It is drawn that many data units wide.
 * - `no-room`: an `fr` gap sits in a scope that nothing gives room (an
 *   axis the render gives no size), so it is 0.
 * - `past-frame`: marks inside a coord lie past the budget it fits its
 *   content to, which is all of its frame on that axis, so they are not
 *   drawn.
 */
export type LayoutWarning = {
  kind:
    | "fixed-overflow"
    | "ink-overflow"
    | "mixed-sizes"
    | "no-room"
    | "past-frame";
  /** The node, as its operator or mark and key: `spread(by: "site")`. */
  node: string;
  axis: "x" | "y";
  /** Pixels needed and pixels available (fixed-overflow; in the axis's own
   *  unit on an axis of a coordinate space that is not in pixels), or the
   *  drawing's length and the canvas's (ink-overflow). */
  needed: number;
  available: number;
  /** The fixed parts and their pixels, largest first (fixed-overflow). */
  parts: { part: string; px: number }[];
  /** How far the drawing reaches past the canvas before and after it on
   *  the axis (ink-overflow). */
  overflow?: [number, number];
  /** The whole warning as one line, as it is printed. */
  message: string;
};

/** Record `warning` (if any) on the render of `node`, once per message. */
export const warnLayout = (
  node: GoFishNode,
  warning: LayoutWarning | undefined
): void => {
  if (warning === undefined) return;
  const session = node.tryGetRenderSession();
  if (session === undefined) return;
  const list = (session.warnings ??= []);
  if (!list.some((w) => w.message === warning.message)) list.push(warning);
};

/** The prefix every layout warning is printed with. */
const LAYOUT_WARNING_PREFIX = "[gofish:layout]";

const px = (v: number) => `${Math.round(v * 10) / 10} px`;

/** What is rounding in `slot`, in its unit: half a pixel, or half a percent of
 *  the room where that is less and not in pixels (0.03 of a turn's 6.28
 *  radians). */
export const roundingIn = ({ px: room, unit }: Slot): number =>
  measuredInPixels(unit)
    ? Pwl.ROUNDING_PX
    : Math.min(Pwl.ROUNDING_PX, room / 200);

/** How a slot's amounts are written, and what is rounding among them. */
type Written = { amount: Amount; rounding: number };

/** An amount as a message writes it, in `unit`. */
type Amount = (v: number) => string;
const amountIn = (unit: HasUnit): Amount =>
  measuredInPixels(unit)
    ? px
    : (v) => `${Math.round(v * 100) / 100} ${unitPlural(unit)}`;

/** The distribute `node` lays its children out with along `axis`, if any:
 *  a spread's or a stack's, or one written on a layer. */
export const distributeOn = (
  node: GoFishNode,
  axis: 0 | 1
): DistributeConstraint | undefined =>
  node.constraints.find(
    (c): c is DistributeConstraint =>
      c.type === "distribute" && axisIndex(c.dir) === axis
  );

/** The distribute of the spread or stack `node` is along `axis`, if it is
 *  one (a ring that seats its chrome with a distribute is not). */
export const chainOn = (
  node: GoFishNode,
  axis: 0 | 1
): DistributeConstraint | undefined =>
  node.axisDir !== axis ? undefined : distributeOn(node, axis);

/** Whether `node`'s `chain` spaces its children around a full turn on
 *  `axis`, so the first and the last are neighbors and one more gap parts
 *  them. */
export const closesTurn = (
  node: GoFishNode,
  chain: DistributeConstraint,
  axis: 0 | 1
): boolean => {
  if (chain.glue || chain.spacing.kind !== "box" || chain.children.length < 2)
    return false;
  const space = node.unnestedScope(axis)?._space;
  return space !== undefined && isFullTurn(space, axis);
};

/** `node` as its operator or mark and key: `spread(by: "site")`,
 *  `stack(by: "species")`, `chart`, `rect(key: "Lake A")`. */
function describeNode(node: GoFishNode): string {
  if (node._chartBox !== undefined) return "chart";
  const chain =
    node.axisDir === undefined ? undefined : chainOn(node, node.axisDir);
  if (chain !== undefined)
    return `${chain.glue ? "stack" : "spread"}(${
      chain.measure !== undefined
        ? `by: "${chain.measure}"`
        : `dir: "${chain.dir}"`
    })`;
  return node.key !== undefined && node.key !== ""
    ? `${node.type}(key: "${node.key}")`
    : node.type;
}

/** The fixed pixels of `node`'s claim on `axis`: its claim at σ = 0. */
const fixedPx = (node: GoFishNode, axis: 0 | 1): number => {
  const claim = node.resolveExtent()[axis];
  return room(claim === undefined ? 0 : Pwl.at(claim.width, 0));
};

/** The children whose claims compose into `node`'s on `axis`: not ink,
 *  not a stand-in. */
const composing = (node: GoFishNode, axis: 0 | 1): GoFishNode[] =>
  node.children.filter(
    (c, i): c is GoFishNode =>
      "resolveExtent" in c &&
      c.type !== "ref" &&
      !node.claimWalk?.ink[axis].has(i) &&
      (c as GoFishNode).resolveExtent()[axis] !== undefined
  );

/** The child of `node` whose claim on `axis` holds the most fixed pixels,
 *  or undefined when no child composes into its claim. */
const largestChild = (
  node: GoFishNode,
  axis: 0 | 1
): GoFishNode | undefined => {
  const kids = composing(node, axis);
  return kids.length === 0
    ? undefined
    : kids.reduce((a, b) => (fixedPx(b, axis) > fixedPx(a, axis) ? b : a));
};

/**
 * The node that holds the fixed parts below `start`, and its slot: down
 * from `start` through each node whose fixed pixels are mostly one child's
 * (a chart's rings, a label wrapper), taking off the pixels the node adds
 * around that child, to the first node that lays several parts out along
 * the axis (a spread), has a size of its own, or has no child that claims.
 * `startPx` is the fixed pixels of the claim `start` fits to its slot.
 */
function culprit(
  start: GoFishNode,
  axis: 0 | 1,
  available: number,
  startPx: number
): { node: GoFishNode; available: number; px: number } {
  let node = start;
  let nodePx = startPx;
  for (;;) {
    if (chainOn(node, axis) !== undefined) break;
    if (node !== start && node.claimWalk?.ownSize(axis) !== undefined) break;
    const big = largestChild(node, axis);
    if (big === undefined) break;
    // Mostly one child's: more than half of the node's fixed pixels. A
    // node whose fixed pixels are spread over its children (a literal
    // position here, a fixed-size box there) holds them itself.
    const bigPx = fixedPx(big, axis);
    if (bigPx * 2 <= nodePx) break;
    available -= nodePx - bigPx;
    node = big;
    nodePx = bigPx;
  }
  return { node, available, px: nodePx };
}

/**
 * The fixed parts under `node` on `axis`, which come to `total` pixels: the
 * spacing of each spread along it and the size of each node with a size of
 * its own (parts of one description summed, with how many there are), and
 * the rest (text, literal sizes and positions, chrome). `ofContent` says
 * the pixels are those of the content `node` fits into its own size, not
 * its own claim, which for a node with a size of its own is that size.
 * Parts are measured in the axis's unit, which `amount` writes.
 */
function fixedParts(
  node: GoFishNode,
  axis: 0 | 1,
  total: number,
  ofContent: boolean,
  { amount, rounding }: Written
): { part: string; px: number }[] {
  // Each description's parts, by their pixels: parts of one description
  // can differ (two panels of one kind, a percent spacing in two slots).
  const groups = new Map<string, number[]>();
  const add = (key: string, partPx: number) => {
    const sizes = groups.get(key) ?? [];
    sizes.push(partPx);
    groups.set(key, sizes);
  };
  const visit = (n: GoFishNode) => {
    if (
      n.claimWalk?.ownSize(axis) !== undefined &&
      !(ofContent && n === node)
    ) {
      add(`${describeNode(n)}: its own size`, fixedPx(n, axis));
      return;
    }
    // Inside a coordinate space no ring seats chrome, so every distribute
    // is the content's (a tree's gaps).
    const chain =
      node._space === undefined ? chainOn(n, axis) : distributeOn(n, axis);
    if (chain !== undefined && chain.spacing.kind === "box") {
      const gaps =
        chain.children.length - 1 + (closesTurn(n, chain, axis) ? 1 : 0);
      // A length spacing's fixed pixels are its gap at σ = 0.
      const each = Pwl.at(n.gapOf(chain, axis), 0);
      const gap = chain.spacing.gap;
      const spelled = typeof gap === "number" ? `${gap}` : printLength(gap);
      if (each > 0 && gaps > 0)
        add(`${describeNode(n)}: spacing ${spelled} × ${gaps}`, each * gaps);
    }
    for (const c of composing(n, axis)) visit(c);
  };
  // A node with a size of its own holds that size, whatever is in it.
  if (!ofContent && node.claimWalk?.ownSize(axis) !== undefined)
    return [{ part: "its own size", px: total }];
  visit(node);
  const parts = [...groups].map(([key, sizes]) => ({
    part: groupedPart(key, sizes, { amount, rounding }),
    px: sizes.reduce((a, s) => a + s, 0),
  }));
  const named = parts.reduce((a, p) => a + p.px, 0);
  if (Pwl.overflows(total, named, rounding))
    parts.push({
      part: "other fixed sizes (text, literal sizes and positions, chrome)",
      px: total - named,
    });
  return parts.sort((a, b) => b.px - a.px);
}

/**
 * How a description's parts add up, before ` = <their sum>`: one part is
 * the description; parts of one size are `×count`; parts of differing sizes
 * list them, `216 px + 504 px`, or past four give their range.
 */
function groupedPart(
  key: string,
  sizes: number[],
  { amount, rounding }: Written
): string {
  if (sizes.length === 1) return key;
  const same = !Pwl.overflows(Math.max(...sizes), Math.min(...sizes), rounding);
  if (same) return `${key}, ×${sizes.length}`;
  if (sizes.length <= 4) return `${key}, ${sizes.map(amount).join(" + ")}`;
  return (
    `${key}, ×${sizes.length} from ${amount(Math.min(...sizes))} ` +
    `to ${amount(Math.max(...sizes))}`
  );
}

/**
 * A `fixed-overflow` warning for `start`, which fits `claim` into the
 * `available` pixels of its slot on `axis` (`ScopeRegistry.fit`), or
 * undefined when the claim's fixed parts (its pixels at σ = 0) fit. The
 * claim is `start`'s own, or for a node with a size of its own, that of
 * the content it maps into that size. It names the node that holds the
 * fixed parts (see {@link culprit}). Amounts are written in
 * the slot's unit. Content past the end of a coordinate space's own budget is
 * worded by {@link overBudget}.
 */
export function fixedOverflow(
  start: GoFishNode,
  axis: 0 | 1,
  claim: Extent,
  slot: Slot
): LayoutWarning | undefined {
  const { px: available, unit } = slot;
  if (!Number.isFinite(available)) return undefined;
  const rounding = roundingIn(slot);
  const needed = room(Pwl.at(claim.width, 0));
  if (!Pwl.overflows(needed, available, rounding)) return undefined;
  const written = { amount: amountIn(unit), rounding };
  if (start._space !== undefined && !measuredInPixels(unit))
    return overBudget(start, axis, needed, available, written, unit);
  const at = culprit(start, axis, available, needed);
  return fixedWarning(
    at.node,
    axis,
    at.px,
    at.available,
    written,
    at.node === start
  );
}

/** A `fixed-overflow` warning for the coordinate space `coord`, whose axis
 *  is in `unit`: its fixed parts are the gaps and sizes in that unit
 *  (`spacing: 10` in a clock is 10 radians). */
function overBudget(
  coord: GoFishNode,
  axis: 0 | 1,
  needed: number,
  available: number,
  written: Written,
  unit: HasUnit
): LayoutWarning {
  const space = coord._space!;
  const { name } = space.coordinates[axis];
  const { amount } = written;
  const parts = fixedParts(coord, axis, needed, true, written);
  return {
    kind: "fixed-overflow",
    node: describeNode(coord),
    axis: axisName(axis),
    needed,
    available,
    parts,
    message:
      `the fixed gaps and sizes on ${name} need ${amount(needed)}, but ` +
      `${isFullTurn(space, axis) ? "a full turn" : "the space"} is ` +
      `${amount(available)}, so the marks run past its end. Fixed parts: ` +
      parts.map((p) => `${p.part} = ${amount(p.px)}`).join("; ") +
      `. A plain number as a gap on ${name} is in ${unitPlural(unit)}. For ` +
      `a share of the room, write fr(1) or percent(n).`,
  };
}

/** A `fixed-overflow` warning: `node`'s fixed parts ({@link fixedParts}) need
 *  `needed` on `axis`, more than the `available` room of its slot, so the
 *  parts that scale are drawn as if the fixed parts took no room. Inside a
 *  coordinate space the axis has the space's name for it. */
function fixedWarning(
  node: GoFishNode,
  axis: 0 | 1,
  needed: number,
  available: number,
  written: Written,
  ofContent: boolean
): LayoutWarning {
  const { amount } = written;
  const parts = fixedParts(node, axis, needed, ofContent, written);
  const what = describeNode(node);
  const name =
    innermostSpace(node)?._space!.coordinates[axis].name ?? axisName(axis);
  return {
    kind: "fixed-overflow",
    node: what,
    axis: axisName(axis),
    needed,
    available,
    parts,
    message:
      `${what} on ${name}: its fixed parts need ${amount(needed)}, but its slot ` +
      `has ${amount(Math.max(0, available))}. Fixed parts: ` +
      parts.map((p) => `${p.part} = ${amount(p.px)}`).join("; ") +
      `. The parts that scale are drawn as if the fixed parts took no ` +
      `room, and the graphic overflows on ${name}.`,
  };
}

/** The `fr` gaps `node` lays out between its parts along `axis`: its
 *  chains' spacings and its table's gap between tracks there. */
const frGaps = (node: GoFishNode, axis: 0 | 1): (Length | LengthValue)[] =>
  node.constraints.flatMap((c) => {
    const spacing = spacingOn(c, axis);
    return spacing !== undefined && typeof spacing !== "number" && isFr(spacing)
      ? [spacing]
      : [];
  });

/**
 * Check the flexible sizes `node` lays out along `axis` once (#1176 steps 5
 * and 6): its parts whose claim is one share of their scope
 * (`GoFishNode.isShare`: a part with no size of its own, or an `fr` size),
 * its table's tracks that no cell sizes, each one share (`shareTracks`),
 * and its `fr` gaps (a chain's spacing, a table's gap between tracks).
 *
 * In a scope that data sizes there, a flexible size has no data type, so it
 * shares no scale with the data: it is a σ weight in the scope, that many
 * data units wide. The node warns once (`mixed-sizes`), naming its flexible
 * parts and gaps. Where shares have no room (`GoFishNode.sharesHaveNoRoom`),
 * an `fr` gap, which has no default size as a part has, is 0, and warns
 * (`no-room`).
 */
export function warnFlexibleSizes(node: GoFishNode, axis: 0 | 1): void {
  const gaps = frGaps(node, axis);
  const parts = node.children.filter(
    (c): c is GoFishNode => "isShare" in c && (c as GoFishNode).isShare(axis)
  );
  const grid = node.constraints.find(isGridConstraint);
  const tracks =
    grid === undefined ? [] : shareTracks(grid, axis, cellBoxesOf(node));
  if (gaps.length === 0 && parts.length === 0 && tracks.length === 0) return;
  // The default canvas gives a data σ room but gives shares none
  // (`sharesHaveNoRoom`), so the fit is not asked: an `fr` gap there is 0.
  if (gaps.length > 0 && node.sharesHaveNoRoom(axis)) {
    for (const g of gaps) warnLayout(node, noRoom(node, axis, g));
    return;
  }
  if (node.scopeOf(axis).carriesData(axis))
    warnLayout(node, mixedSizes(node, axis, parts, tracks, gaps));
}

/** A clause list: `a`, `a and b`, `a, b and c`. */
const listed = (items: string[]): string =>
  items.length <= 1
    ? (items[0] ?? "")
    : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;

/**
 * A `mixed-sizes` warning for the flexible sizes the chain `chain` lays out
 * along `axis` in a scope that data sizes there ({@link warnFlexibleSizes}):
 * `parts`, its parts with no size of its own or with an `fr` size,
 * `tracks`, its table's tracks that no cell sizes (by index), and `gaps`,
 * its `fr` spacings. It names the chain's parts that data sizes, or the
 * scope when none of them is.
 */
function mixedSizes(
  chain: GoFishNode,
  axis: 0 | 1,
  parts: GoFishNode[],
  tracks: number[],
  gaps: (Length | LengthValue)[]
): LayoutWarning {
  const name = axisName(axis);
  // Per flexible size: why it is flexible, and how wide it is drawn.
  const flexible: string[] = [];
  const drawn: string[] = [];
  for (const part of parts) {
    const what = describeNode(part);
    const own = part.lengthOn(axis);
    flexible.push(
      own !== undefined
        ? `${what} has the size ${printLength(own)}, which is flexible`
        : `${what} has no size of its own, so its size is flexible`
    );
    drawn.push(
      `${what} is drawn ` +
        `${own === undefined ? "one data unit" : "its weight in data units"} wide`
    );
  }
  for (const t of tracks) {
    const what = `its ${axis === 0 ? "column" : "row"} ${t + 1}`;
    flexible.push(`${what} has no cell that sizes it, so its size is flexible`);
    drawn.push(`${what} is drawn one data unit wide`);
  }
  for (const g of gaps) {
    const what = `its spacing ${printLength(g)}`;
    flexible.push(`${what} is flexible`);
    drawn.push(`${what} is drawn its weight in data units wide`);
  }
  const data = chain.children.filter(
    (c): c is GoFishNode =>
      !parts.includes(c as GoFishNode) &&
      "carriesData" in c &&
      !(c as GoFishNode).isScope(axis) &&
      (c as GoFishNode).carriesData(axis)
  );
  const scope = chain.scopeOf(axis);
  const sized =
    data.length === 0
      ? `${describeNode(scope)} sizes its other parts by data`
      : `${[...new Set(data.map(describeNode))].join(", ")} ` +
        `${data.length === 1 ? "is" : "are"} sized by data`;
  return {
    kind: "mixed-sizes",
    node: describeNode(chain),
    axis: name,
    needed: 0,
    available: 0,
    parts: [],
    message:
      `${describeNode(chain)} on ${name} mixes data-driven and flexible ` +
      `sizes: ${listed(flexible)}, ` +
      `but ${sized}. A flexible size is like a data type with no name, so ` +
      `this is like sizing two parts along ${name} by two different data ` +
      `types: no one scale fits both. ` +
      `${listed(drawn)}. ` +
      `Give ${flexible.length === 1 ? "it a size of its own" : "them sizes of their own"}, ` +
      `or put the data-driven parts in a container with a size of its own.`,
  };
}

/**
 * A `no-room` warning: the `fr` spacing `gap` of `node` (a chain's spacing
 * or a table's gap between tracks) sits in a scope of shares on an axis the
 * render gives no size, so nothing gives it room, and it is 0 (as in CSS
 * and Typst).
 */
function noRoom(
  node: GoFishNode,
  axis: 0 | 1,
  gap: Length | LengthValue
): LayoutWarning {
  const name = axisName(axis);
  const what = describeNode(node);
  return {
    kind: "no-room",
    node: what,
    axis: name,
    needed: 0,
    available: 0,
    parts: [],
    message:
      `${what}: \`spacing: ${printLength(gap)}\` has no room on ${name}, so its gaps ` +
      `are 0; give the chart a ${axis === 0 ? "w" : "h"}.`,
  };
}

/**
 * A `past-frame` warning: `count` marks inside the coord `node` lie wholly
 * past the end of its `space` space on `axis`, where its frame is only the
 * budget it fits its content to, so they are not drawn. The content claims
 * more there than the space holds; a fixed spacing or size is read in the
 * space's own units there, not pixels (#1176).
 */
export function pastBudget(
  node: GoFishNode,
  axis: 0 | 1,
  count: number,
  space: string
): LayoutWarning {
  const name = axisName(axis);
  const what = describeNode(node);
  return {
    kind: "past-frame",
    node: what,
    axis: name,
    needed: 0,
    available: 0,
    parts: [],
    message:
      `${what}: ${count} mark${count === 1 ? " lies" : "s lie"} past the end ` +
      `of the ${space} space on ${name}, so ${count === 1 ? "it is" : "they are"} ` +
      `not drawn: its content claims more on ${name} than the space holds. ` +
      `A fixed spacing or size on ${name} (a spread's default spacing) is ` +
      `read in the space's own units there, not pixels; give it \`spacing: 0\` ` +
      `or a size in data.`,
  };
}

/** A `fixed-overflow` warning: the hole of the polar space `node` leaves no
 *  room for a ring inside the outer radius of its plot. */
export function noRing(
  node: GoFishNode,
  inner: number,
  outer: number
): LayoutWarning {
  const what = describeNode(node);
  return {
    kind: "fixed-overflow",
    node: what,
    axis: axisName(1),
    needed: inner,
    available: outer,
    parts: [{ part: "innerRadius", px: inner }],
    message:
      `${what}: its innerRadius is ${px(inner)} and the outer radius of its ` +
      `plot is ${px(outer)}, so there is no room for its marks. Give it a ` +
      `smaller innerRadius, a percent(n) of the outer radius, or a larger ` +
      `plot.`,
  };
}

/** An `ink-overflow` warning: what the graphic draws spans `[lo, hi]` on
 *  `axis`, past a canvas of `size` pixels, reaching farthest at `node`. */
export function inkOverflow(
  axis: 0 | 1,
  [lo, hi]: [number, number],
  size: number,
  node: GoFishNode | undefined
): LayoutWarning | undefined {
  const before = Math.max(0, -lo);
  const after = Math.max(0, hi - size);
  if (before <= 0.5 && after <= 0.5) return undefined;
  const name = axisName(axis);
  const what = node === undefined ? "graphic" : describeNode(node);
  const message =
    `the graphic draws past the canvas on ${name}: ${px(before)} before ` +
    `it, ${px(after)} after it. ` +
    (node === undefined
      ? `Its own box reaches there, not a part the claim walk left out: ` +
        `layout drew it larger than its claim, or away from it.`
      : `The farthest is ${what}, which the claim walk could not place ` +
        `(ink), so it took no room.`);
  return {
    kind: "ink-overflow",
    node: what,
    axis: name,
    needed: hi - lo,
    available: size,
    parts: [],
    overflow: [before, after],
    message,
  };
}

/** Print each warning. A render's warnings are already one per problem
 *  (`warnLayout`); a chart that renders again passes the messages it has
 *  `printed`, so it prints each problem once. */
export function reportLayoutWarnings(
  warnings: readonly LayoutWarning[],
  printed?: Set<string>
): void {
  for (const w of warnings) {
    if (printed?.has(w.message)) continue;
    printed?.add(w.message);
    if (typeof console !== "undefined")
      console.warn(`${LAYOUT_WARNING_PREFIX} ${w.message}`);
  }
}
