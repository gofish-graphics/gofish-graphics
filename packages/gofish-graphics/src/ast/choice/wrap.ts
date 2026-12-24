// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * Wrapping (`wrap: true` on a spread, a text or an axis's labels): the parts of
 * a row go on as many rows as is best. Each place between two parts is one
 * decision, a gap or a new row, so a wrap is short for a `bestFit` over every
 * way to break the row, and the render settles it as it settles any other
 * choice (`firstFit.ts`).
 *
 * The places are decided on the built tree, before it is laid out: a node
 * whose parts wrap says how many there are and how to put them in rows
 * ({@link WrapRequest}), and is then laid out as any other node is.
 */
import type { Frontend } from "gofish-ir";
import type { GoFishAST } from "../_ast";
import { GoFishNode } from "../_node";
import type { Arrangement } from "./finishedCost";
import { WHOLE, type Straightline } from "./firstFit";

/** Where a row breaks: where it is best, in rows at most `w` pixels wide with
 *  a `w`, or after every `cols` parts. */
export type Wrap = Frontend.WrapIR;

/** Which parts are on a row: from the first, up to but not the second. */
export type RowSpan = readonly [start: number, end: number];

/** What a node whose parts wrap is asked by {@link applyWraps}. */
export type WrapRequest = {
  parts: number;
  wrap: Wrap;
  /** What the parts are, for the solver (`settle.ts`): the children of a
   *  spread with the gap between two of them, or the words of a text, whose
   *  sizes are read once the text has its font: at its own size, or at
   *  another. */
  blocks:
    | { nodes: readonly GoFishAST[]; gap: Arrangement["gap"] }
    | {
        words: (size?: number) => {
          widths: number[];
          space: number;
          line: number;
        };
      };
  /** Put the parts in these rows. */
  lay: (rows: readonly RowSpan[]) => void | Promise<void>;
};

/** Check a `wrap` option of `what`. `false` and `undefined` are none. */
export function checkWrap(wrap: unknown, what: string): Wrap | undefined {
  if (wrap === undefined || wrap === false) return undefined;
  if (wrap === true) return wrap;
  const { w, cols, ...rest } = (
    typeof wrap === "object" && wrap !== null ? wrap : { rest: 0 }
  ) as { w?: unknown; cols?: unknown };
  const positive = (n: unknown): boolean =>
    typeof n === "number" && Number.isFinite(n) && n > 0;
  if (
    Object.keys(rest).length === 0 &&
    (cols === undefined
      ? positive(w)
      : w === undefined && positive(cols) && Number.isInteger(cols))
  )
    return wrap as Wrap;
  throw new Error(
    `${what}: wrap is true, { w } with the most pixels a row may take, or ` +
      `{ cols } with how many parts go in a row, got ${JSON.stringify(wrap)}.`
  );
}

/** The most pixels a row of `wrap` may take, if it says. */
export const wrapWidth = (wrap: Wrap): number | undefined =>
  wrap !== true && "w" in wrap ? wrap.w : undefined;

/** The names of the decisions of a wrap over `parts` parts, one for each
 *  place between two. `id` is the wrap's own name. */
export const placesOf = (id: string, parts: number): string[] =>
  Array.from({ length: Math.max(0, parts - 1) }, (_, i) => `${id}|${i}`);

/** The rows of a wrap over `parts` parts in `line`, with the names of its
 *  decisions. `solve` is the solve it is part of. */
export function rowsIn(
  line: Straightline,
  id: string,
  { parts, wrap }: Pick<WrapRequest, "parts" | "wrap">,
  solve: string
): { rows: RowSpan[]; places: string[] } {
  if (wrap !== true && "cols" in wrap) {
    const rows: RowSpan[] = [];
    for (let i = 0; i < parts; i += wrap.cols)
      rows.push([i, Math.min(parts, i + wrap.cols)]);
    return { rows, places: [] };
  }
  const places = placesOf(id, parts);
  const breaks = line.inSolve(solve, () =>
    places.flatMap((place, i) =>
      line.pick(place, [false, true], { kind: "bestFit", wrap: parts - i - 1 })
        ? [i + 1]
        : []
    )
  );
  const edges = [0, ...breaks, parts];
  return {
    rows: edges.slice(1).map((end, i): RowSpan => [edges[i], end]),
    places,
  };
}

/** Put the parts of `n`, which asks to wrap, in the rows `line` gives it. `id`
 *  is the wrap's name, and `solve` the solve it is part of. */
export function wrapNode(
  n: GoFishNode,
  line: Straightline,
  id: string,
  solve: string
): void | Promise<void> {
  const request = n.wrapRequest!;
  const { rows, places } = rowsIn(line, id, request, solve);
  n.arrangement = {
    dir: "column",
    ...n.arrangement,
    places,
    room: wrapWidth(request.wrap),
  };
  return request.lay(rows);
}

/** The solve a node is in, once the tree is built. */
export function solveOf(n: GoFishNode): string {
  for (let a: GoFishNode | undefined = n; a !== undefined; a = a.parent)
    if (a.costBox?.solve !== undefined) return a.costBox.solve;
  return WHOLE;
}

/**
 * Put every wrap of a built tree in the rows `line` gives it. A wrap is known
 * across builds by where it is in the tree, from the nearest node a choice
 * resolved to down (`GoFishNode.chosenBy`), so it keeps its name whatever the
 * choices outside that alternative take.
 */
export async function applyWraps(
  root: GoFishNode,
  line: Straightline
): Promise<void> {
  const visit = async (
    n: GoFishNode,
    path: string,
    solve: string
  ): Promise<void> => {
    const by = n.chosenBy?.[n.chosenBy.length - 1];
    if (by !== undefined) path = `${by.id}:${by.taken}/`;
    if (n.costBox?.solve !== undefined) solve = n.costBox.solve;
    // Its parts first: a wrap puts them in rows, which moves them in the tree.
    for (const [i, c] of n.children.entries())
      if (c instanceof GoFishNode) await visit(c, `${path}${i}.`, solve);
    if (n.wrapRequest !== undefined) await wrapNode(n, line, path, solve);
  };
  await visit(root, "", WHOLE);
}
