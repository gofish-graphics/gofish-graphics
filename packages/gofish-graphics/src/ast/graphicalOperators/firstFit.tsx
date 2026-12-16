// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Overview — /internals/layout/passes
// </gofish-wiki>

/**
 * `firstFit([a, b, c])`: a node over alternative subtrees that draws the
 * first one, in the author's order, that fits the room its parent gives it.
 *
 * It is a node kind of its own, chosen inside the render's own passes:
 *
 * - **Type.** It shares its parent's scales. Every alternative must map the
 *   same domain on each axis, and that is its type, so a choice never
 *   changes a scale's domain (#486). Alternatives that differ are an error.
 * - **Chrome.** Every pass before the pick (names, types, keyed domains,
 *   axes, legends, labels) sees every alternative, so each one's own chrome
 *   is built, and the chrome above the node is built from their one type.
 * - **The pick** ({@link resolveChoices}), a pass of its own between those
 *   passes and the claim walk. For each `firstFit`, in tree order, it tries
 *   the alternatives in order: it makes the alternative the node's one child,
 *   re-measures the claims of the node and the nodes that hold it, and tests
 *   whether the content of the room that holds it (the nearest node with a
 *   size of its own in pixels, or the render root) fits, on both axes. A claim
 *   fits when its fixed parts fit (`Pwl.at(claim.width, 0)`, the one test of
 *   an overflow that the scope fit warns with), since σ is solved for what
 *   is left. It keeps the first that fits, else the one that overflows
 *   least (the earlier one on a tie). The node then holds its pick as its
 *   only child, and the claim walk runs again from scratch on that tree.
 * - **Size.** Its claim is its alternative's, and its layout lays out that
 *   one child, at its baseline, in the room and scales it is given: it sizes
 *   itself to the alternative it draws.
 */
import type { GoFishAST } from "../_ast";
import { GoFishNode, type RenderSession } from "../_node";
import type { Size } from "../dims";
import type { Extent } from "../extent";
import {
  isCONTINUOUS,
  isORDINAL,
  unitKeyOf,
  type UnderlyingSpace,
} from "../underlyingSpace";
import * as Pwl from "../solver/pwl";
import { getScopeRegistry, type FixedSolves } from "../solver/scopes";
import { room } from "../../util";
import type { Mark, MarkChild } from "../types";
import {
  datumOfInput,
  markContext,
  resolveMarkResult,
} from "../marks/markResult";
import {
  forwardInputsResolver,
  nameableMark,
  tagCombinator,
  type NameableMark,
} from "../marks/createOperator";

/** What a `firstFit` node holds besides its children: every alternative
 *  (its children until the pick), and whether the pick has run. */
type Choice = { alternatives: GoFishAST[]; picked: boolean };

const choices = new WeakMap<GoFishNode, Choice>();

/** How a type reads in an error. */
const describe = (s: UnderlyingSpace): string =>
  isCONTINUOUS(s)
    ? `${s.origin} ${s.dataInterval.min}..${s.dataInterval.max}` +
      (unitKeyOf(s) === undefined ? "" : ` (${unitKeyOf(s)})`)
    : isORDINAL(s)
      ? `ordinal [${(s.domain ?? []).join(", ")}]`
      : "no data";

/** Whether two types map the same domain into a scale: the same kind,
 *  and the same interval, origin and unit, or the same keys in order. */
const sameDomain = (a: UnderlyingSpace, b: UnderlyingSpace): boolean => {
  if (isCONTINUOUS(a) && isCONTINUOUS(b)) {
    const near = (x: number, y: number) =>
      Math.abs(x - y) <= 1e-9 * Math.max(1, Math.abs(x), Math.abs(y));
    return (
      a.origin === b.origin &&
      unitKeyOf(a) === unitKeyOf(b) &&
      near(a.dataInterval.min, b.dataInterval.min) &&
      near(a.dataInterval.max, b.dataInterval.max)
    );
  }
  if (isORDINAL(a) && isORDINAL(b)) {
    const [da, db] = [a.domain ?? [], b.domain ?? []];
    return da.length === db.length && da.every((k, i) => k === db[i]);
  }
  return a.kind === b.kind;
};

/**
 * A choice must not change a scale's domain (#486): every alternative maps
 * the same domain on each axis into the scales it shares with its parent,
 * so whatever is drawn above the `firstFit` from its type holds whichever
 * alternative is drawn. Throws where two alternatives differ. An
 * alternative that maps other data (a chart and its transpose) would own
 * its scales (`scales: "independent"`), which the pick cannot yet test
 * (see {@link scopeOverflow}).
 */
function checkSameDomains(types: readonly Size<UnderlyingSpace>[]): void {
  for (const axis of [0, 1] as const)
    for (let i = 1; i < types.length; i++) {
      const [a, b] = [types[0][axis], types[i][axis]];
      if (sameDomain(a, b)) continue;
      throw new Error(
        `[gofish] firstFit: alternatives 1 and ${i + 1} map different ` +
          `domains on ${axis === 0 ? "x" : "y"} (${describe(a)} and ` +
          `${describe(b)}) into the scales they share with the firstFit's ` +
          `parent, so the choice would change those scales. Every ` +
          `alternative maps the same data on each axis.`
      );
    }
}

/** The `firstFit` node over `alternatives` (nodes already built). */
export function FirstFit(alternatives: GoFishAST[]): GoFishNode {
  if (alternatives.length === 0)
    throw new Error("[gofish] firstFit: give it at least one alternative.");
  const choice: Choice = { alternatives: [], picked: false };
  const node: GoFishNode = new GoFishNode(
    {
      type: "firstFit",
      // Its type is the one every alternative has, so a scale above it maps
      // one domain whichever is drawn.
      resolveUnderlyingSpace: (childSpaces) => {
        checkSameDomains(childSpaces);
        return childSpaces[0];
      },
      // Its claim is its first child's: the alternative being tried, or the
      // pick. (Before the pick its first child is the first alternative.)
      resolveExtent: (childExtents) => {
        const child = node.children[0];
        if (child instanceof GoFishNode) {
          const plot = child.resolvePlotExtent();
          const claim = childExtents[0];
          node._plotExtent = plot === claim ? undefined : plot;
          node._bareExtent = [
            child.resolveBareExtent(0),
            child.resolveBareExtent(1),
          ];
        }
        return childExtents[0] ?? [undefined, undefined];
      },
      layout: (size, scales, children, self) => {
        if (children.length !== 1)
          throw new Error(
            `[gofish] firstFit: laid out before its alternative was picked ` +
              `(${self.uid}). The pick runs in \`layout\`, before the claim ` +
              `walk (resolveChoices).`
          );
        const child = children[0].layout(size, scales);
        child.place("x", 0, "baseline");
        child.place("y", 0, "baseline");
        return {
          intrinsicDims: [
            { min: child.dims[0].min ?? 0, size: child.dims[0].size ?? 0 },
            { min: child.dims[1].min ?? 0, size: child.dims[1].size ?? 0 },
          ],
          transform: { translate: [undefined, undefined] },
        };
      },
    },
    alternatives
  );
  choices.set(node, choice);
  return node;
}

/**
 * `firstFit([a, b, c])`: draw the first alternative, in order, that fits
 * the room the node is given; when none fits, the one that overflows least.
 * Each alternative is a mark, a chart, or a node, as a child of `layer` is.
 */
export function firstFit<T>(alternatives: MarkChild[]): NameableMark<T> {
  const withChildren =
    (children: readonly MarkChild[]): Mark<T> =>
    async (d, key, given) => {
      const layerContext = markContext(given);
      const nodes: GoFishNode[] = [];
      for (const m of children)
        nodes.push(await resolveMarkResult(m, layerContext, d, key));
      const node = FirstFit(nodes);
      node.datum = datumOfInput(d as unknown[]);
      return node;
    };
  const base = forwardInputsResolver(
    withChildren(alternatives),
    alternatives,
    (children) => withChildren(children as MarkChild[])
  );
  return tagCombinator(nameableMark(base), "firstFit", {}, alternatives);
}

/** How many pixels the scope that holds `node` on `axis` needs past its
 *  room, by the fixed parts of its claim: 0 where they fit. */
function scopeOverflow(node: GoFishNode, axis: 0 | 1): number {
  // An alternative that is a scope of its own with no size of its own (a
  // chart that owns its scales) claims none of its content outward: its
  // content is fit to the room it is given at layout. So its claim says
  // nothing about whether it fits.
  const alternative = node.children[0];
  if (
    alternative instanceof GoFishNode &&
    alternative.isScope(axis) &&
    alternative.claimWalk?.ownSize(axis) === undefined
  )
    throw layoutRoomError(alternative.type, axis);
  const holder = roomHolder(node, axis);
  const over = (claim: Extent | undefined, px: number) => {
    const needed = room(claim === undefined ? 0 : Pwl.at(claim.width, 0));
    return Pwl.overflows(needed, px) ? needed - px : 0;
  };
  // A node with a size of its own in pixels maps its plot into that size
  // (`ScopeRegistry.solveFixed`): its content's plot is what must fit.
  const own = holder.claimWalk?.ownSize(axis);
  const inOwn =
    typeof own === "number"
      ? (holder.resolveExtent(),
        over(holder.claimWalk!.plan(axis)?.summary?.plot, own))
      : 0;
  // The render root: the render's size, a limit, which it must fit too.
  // Where the render gives none, the default canvas grows to hold the
  // claim, so all fits.
  if (holder.parent === undefined) {
    const px = holder.tryGetRenderSession()?.canvas?.[axis];
    return (
      inOwn + (px === undefined ? 0 : over(holder.resolveExtent()[axis], px))
    );
  }
  if (typeof own === "number") return inOwn;
  throw layoutRoomError(holder.type, axis);
}

/** The nearest node at or above `node` whose room on `axis` is fixed from
 *  outside its content: one with a size of its own in pixels, a scope
 *  ({@link GoFishNode.isScope}), or the render root. */
function roomHolder(node: GoFishNode, axis: 0 | 1): GoFishNode {
  let n = node;
  while (
    n.parent !== undefined &&
    typeof n.claimWalk?.ownSize(axis) !== "number" &&
    !n.isScope(axis)
  )
    n = n.parent;
  return n;
}

// TODO(firstFit step 2): the room of a coordinate space, a tile or partition
// cell, a facet panel, a share (`fr`, a spread's slot) and a chart that owns
// its scales is given at layout, after the claim walk, so the pick cannot
// test an alternative against it yet.
const layoutRoomError = (type: string, axis: 0 | 1): Error =>
  new Error(
    `[gofish] firstFit: the room on ${axis === 0 ? "x" : "y"} is the room ` +
      `the ${type} is given at layout, which a choice cannot be tested ` +
      `against yet. Put the firstFit where the render's size or a node with ` +
      `a size of its own in pixels holds it, over alternatives that share ` +
      `its scales.`
  );

/** The claims a choice's tries leave in the render's side tables: they are
 *  scratch work, so the pass puts the tables back as they were. */
type SideTables = {
  warnings: number;
  inkLayers: Set<GoFishNode> | undefined;
  fixed: FixedSolves;
};

const saveSideTables = (session: RenderSession): SideTables => ({
  warnings: session.warnings?.length ?? 0,
  inkLayers: session.inkLayers && new Set(session.inkLayers),
  fixed: getScopeRegistry(session).saveFixed(),
});

const restoreSideTables = (session: RenderSession, saved: SideTables) => {
  session.warnings?.splice(saved.warnings);
  session.inkLayers = saved.inkLayers;
  getScopeRegistry(session).restoreFixed(saved.fixed);
};

/** Clear the claims of `node` and of every node that holds it: its claim
 *  is part of theirs. */
const clearClaimsUp = (node: GoFishNode): void => {
  for (let n: GoFishNode | undefined = node; n; n = n.parent) n.clearClaims();
};

/** Make `alternative` the one child of the `firstFit` node `node`. */
const hold = (node: GoFishNode, alternative: GoFishAST): void => {
  node.children = [alternative];
  alternative.parent = node;
  // Its sharing plan is over its children, which changed.
  node.INTERNAL_setSharing((children) => ({
    sets: [children.map(() => 0), children.map(() => 0)],
    nested: [new Set(), new Set()],
  }));
  clearClaimsUp(node);
};

/**
 * The pick of every `firstFit` under `root` (see the file comment), run once
 * per layout, after every pass that rewrites the tree and before the claim
 * walk. Choices are picked in tree order (breadth first), each with the ones
 * before it picked and the ones after it at their first alternative; a
 * `firstFit` inside an alternative is picked only in the alternative that
 * is drawn, after its holder's pick.
 */
export function resolveChoices(root: GoFishNode): void {
  const session = root.tryGetRenderSession();
  if (session === undefined) return;
  const saved = saveSideTables(session);
  let any = false;
  const queue: GoFishNode[] = [root];
  for (let k = 0; k < queue.length; k++) {
    const node = queue[k];
    const choice = choices.get(node);
    if (choice !== undefined && !choice.picked) {
      any = true;
      pick(node, choice);
    }
    for (const c of node.children) if (c instanceof GoFishNode) queue.push(c);
  }
  if (!any) return;
  // The tries' claims and what they recorded are scratch: the claim walk
  // runs again on the picked tree.
  restoreSideTables(session, saved);
  root.clearClaims(true);
}

/** Pick the alternative `node` draws ({@link resolveChoices}). */
function pick(node: GoFishNode, choice: Choice): void {
  const alternatives = node.children.slice();
  let best = 0;
  let least = Infinity;
  for (let i = 0; i < alternatives.length; i++) {
    hold(node, alternatives[i]);
    const over = scopeOverflow(node, 0) + scopeOverflow(node, 1);
    if (over === 0) {
      best = i;
      break;
    }
    if (over < least) {
      best = i;
      least = over;
    }
  }
  hold(node, alternatives[best]);
  choice.alternatives = alternatives;
  choice.picked = true;
}

/** Which alternative a `firstFit` node drew, by its index, once picked. */
export const pickedAlternative = (node: GoFishNode): number | undefined => {
  const choice = choices.get(node);
  if (choice === undefined || !choice.picked) return undefined;
  return choice.alternatives.indexOf(node.children[0]);
};
