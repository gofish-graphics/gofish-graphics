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
import { GoFishNode, type RenderSession } from "../_node";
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
   *  another; and the rows it is in. */
  blocks:
    | { nodes: readonly GoFishAST[]; gap: Arrangement["gap"] }
    | {
        words: (size?: number) => {
          widths: number[];
          space: number;
          line: number;
        };
        lines: () => readonly string[];
      };
  /** Put the parts in these rows. */
  lay: (rows: readonly RowSpan[]) => void | Promise<void>;
  /** Once its rows are decided: the names of its decisions, one for each place
   *  it can break at. */
  places?: readonly string[];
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

/** The rows of `parts` parts, `cols` in each. */
export const rowsOf = (parts: number, cols: number): RowSpan[] =>
  Array.from({ length: Math.ceil(parts / cols) }, (_, i) => [
    i * cols,
    Math.min(parts, (i + 1) * cols),
  ]);

/** The least room the words of a text that wraps can be put in on an axis: the
 *  widest that stays on one row on x, and its fewest rows on y. */
export function leastRoomOf(
  { wrap, blocks }: WrapRequest,
  axis: 0 | 1
): number {
  if (!("words" in blocks)) return 0;
  const { widths, space, line } = blocks.words();
  const widthOf = ([start, end]: RowSpan): number =>
    widths.slice(start, end).reduce((sum, w) => sum + w + space, -space);
  const cols = wrap !== true && "cols" in wrap ? wrap.cols : undefined;
  if (axis === 0)
    return Math.max(...rowsOf(widths.length, cols ?? 1).map(widthOf));
  if (cols !== undefined) return rowsOf(widths.length, cols).length * line;
  const most = wrapWidth(wrap) ?? Infinity;
  let [rows, start] = [1, 0];
  for (let end = 1; end <= widths.length; end++)
    if (end - 1 > start && widthOf([start, end]) > most) {
      rows++;
      start = end - 1;
    }
  return rows * line;
}

/** The rows of a wrap over `parts` parts in `line`, with the names of its
 *  decisions, one for each place between two parts. `id` is the wrap's own
 *  name, and `solve` the solve it is part of. */
export function rowsIn(
  line: Straightline,
  id: string,
  { parts, wrap }: Pick<WrapRequest, "parts" | "wrap">,
  solve: string
): { rows: RowSpan[]; places: string[] } {
  if (wrap !== true && "cols" in wrap)
    return { rows: rowsOf(parts, wrap.cols), places: [] };
  const places = Array.from(
    { length: Math.max(0, parts - 1) },
    (_, i) => `${id}|${i}`
  );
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
 *  is the wrap's name. `within` is a node of the tree in the solve it is part
 *  of: `n` itself, or what a label is made for before it is in the tree. */
export function wrapNode(
  n: GoFishNode,
  line: Straightline,
  id: string,
  within: GoFishNode = n
): void | Promise<void> {
  const request = n.wrapRequest!;
  const { rows, places } = rowsIn(line, id, request, solveOf(within));
  request.places = places;
  return request.lay(rows);
}

/** The solve a node is in, once the tree is built. */
function solveOf(n: GoFishNode): string {
  for (let a: GoFishNode | undefined = n; a !== undefined; a = a.parent)
    if (a.costBox?.solve !== undefined) return a.costBox.solve;
  return WHOLE;
}

/**
 * Put every wrap of the built tree under `root` in the rows the render's
 * straightline gives it. A wrap is known across builds by where it
 * is in the tree, from `place` down, and by the choices that resolved to a node
 * around it (`GoFishNode.chosenBy`): a wrap in one alternative is no wrap of
 * another, and one drawn for many items is a wrap of each.
 */
export async function applyWraps(
  root: GoFishNode,
  session: RenderSession,
  place = ""
): Promise<void> {
  const line = session.straightline!;
  const found: { n: GoFishNode; id: string }[] = [];
  const visit = (n: GoFishNode, path: string): void => {
    const by = n.chosenBy?.[n.chosenBy.length - 1];
    // The name of what is in an alternative starts with it
    // (`Straightline.inside`).
    if (by !== undefined) path = `${by.id}:${by.taken}/${path}`;
    // Its parts first: a wrap puts them in rows, which moves them in the tree.
    n.children.forEach((c, i) => {
      if (c instanceof GoFishNode) visit(c, `${path}${i}.`);
    });
    if (n.wrapRequest !== undefined) found.push({ n, id: path });
  };
  visit(root, place);
  for (const { n, id } of found) await wrapNode(n, line, id);
  if (found.length > 0) (session.wraps ??= []).push(...found.map(({ n }) => n));
}

/** Which child each node from the root down to `n` is. */
export const placeInTree = (n: GoFishNode): string =>
  n.parent === undefined
    ? ""
    : `${placeInTree(n.parent)}.${n.parent.indexOfChild(n) ?? 0}`;
