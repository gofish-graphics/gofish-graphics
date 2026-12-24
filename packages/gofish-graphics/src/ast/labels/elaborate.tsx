// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Labels — /internals/frontend/labels
// </gofish-wiki>

import { autoLabelColorForStyle, type LabelBackdrop } from "./autoLabelColor";
import { pitch } from "../../families/spacing";
import { GoFishNode } from "../_node";
import type { GoFishAST } from "../_ast";
import type { GoFishRef } from "../_ref";
import { loadedFonts, measureTexts, type MeasuredTexts } from "../shapes/text";
import { LabelText, type LabelMove, type LabelNode } from "./labelNode";
import { Constraint, type ConstraintSpec } from "../constraints";
import type { Axis, ConstraintRef } from "../constraints/shared";
import { HeldRows } from "../marks/rowMarks";
import { withRegistrar } from "../../interaction/resolveContext";
import { step } from "../../interaction/steps";
import type { Outline } from "../geometry";
import { pointInRing } from "../geometry/plane";
import {
  createLabelPlaceConstraint,
  PlacedOutlines,
  rowPlaceables,
  type LabelPlaceItem,
} from "./placeStep";
import { avoidedRefs } from "../nodeRefs";
import type { Placement } from "../../families/placement";
import { DEFAULT_STYLE } from "../roles";
import type { DrawnTier, SelectionLayer } from "../selectionLayer";
import { selectMark } from "../marks/resolveRefData";
import { Frontend, type DisplayList } from "gofish-ir";
import { inCoordinateSpace, wrapperDirection } from "../axisDirection";
import {
  type LabelPlacement,
  type LabelPosition,
  type LabelSpec,
  parseLabelPosition,
  resolveLabelText,
} from "./labelPlacement";
import { describedNode } from "../marks/describedMark";
import { pushAll } from "../../util/arrays";

/**
 * Label elaboration: turn `.label(...)` specs into ordinary GoFish shapes +
 * constraints, the same way `src/ast/axes/elaborate.tsx` turns an inferred
 * axis into Rect/Text/Layer nodes. This replaces the bespoke post-layout
 * overlay path (the former `src/ast/labels/renderLabel.tsx`): a label is no
 * longer a privileged render-time display item, it's a real `Text` node
 * seated beside (or inside) the labeled node via a `ref()` stand-in and
 * ordinary `align`/`distribute` constraints — exactly the technique
 * `elaborateOrdinalAxis` uses for its ref-based tick labels.
 *
 * `.label()` is a layer over its selection (`selectionLayer.ts`, the
 * lowering every such modifier shares). The pass first resolves each
 * `.label()` spec to its TARGET node (`resolveLabelTargets`, replacing the
 * old `GoFishNode.resolveLabels` method). Then a label is a layer of text on
 * its chart: the content of the nearest `chart()` around the labeled mark
 * (or the render root) is wrapped once in a `Layer` with one ref + label
 * pair per (labeled node × spec), so a label takes room in its chart and
 * never moves the marks it describes (see `drawLabels`).
 */

// Visual constants — chosen to match the previous bespoke label styling.
const DEFAULT_OFFSET = 6; // tuned down from the old 10px baseOffset now that the offset is real layout space

/**
 * Whether label `row` of `label`, placed, sits inside the row `markRow` of its
 * mark: its center is inside one of the mark's filled closed outlines. Inside
 * an unfilled one, the page shows through, so the label is read as outside.
 * Both are read in the label layer's frame: the label's own box, and the mark
 * through its `ref()` stand-in (a sibling of the label), in pixels. A label
 * inside a coordinate space is placed on the page against the mark's drawing,
 * which knows whether it landed inside it (`onPage`, from `placeOnPage` in
 * `labelNode.tsx`); its laid-out box is not where it is drawn.
 */
function sitsInside(
  label: GoFishNode,
  row: number,
  target: GoFishRef,
  markRow: number,
  onPage: boolean | undefined
): boolean {
  const mark = PlacedOutlines.of(rowPlaceables(target)(markRow));
  // A mark with no filled region (a line) has no inside.
  if (!mark.local.some(filledRegion)) return false;
  if (onPage !== undefined) return onPage;
  const d = label.rowDims(row);
  if (d[0].center === undefined || d[1].center === undefined) return false;
  const c: [number, number] = [d[0].center, d[1].center];
  if (mark.farFrom(c)) return false;
  return mark.outlines.some((o) => filledRegion(o) && insideOutline(c, o));
}

const filledRegion = (o: Outline) => o.closed && o.filled;

/** Whether `c` is inside a closed outline (even-odd), read from its exact
 *  box when it has one: the same answer `pointInRing` gives on the box's
 *  corners, half-open on each axis. */
function insideOutline(c: [number, number], o: Outline): boolean {
  if (o.box === undefined) return pointInRing(c, o.points);
  const [[x0, y0], [x1, y1]] = [o.box.min, o.box.max];
  return c[0] < x0 !== c[0] < x1 && c[1] < y0 !== c[1] < y1;
}

/**
 * The auto label color (see `autoLabelColorForStyle`), picked when the label
 * is drawn, from the style its mark painted and the paint the label draws
 * behind its own glyphs. The mark lowers first: the label layer is a ring
 * whose content, which holds the mark, paints before its labels, and nothing
 * reorders a ring's children (the content's own z-order moves to the ring,
 * see `wrapPreservingIdentity`). Inside is read from the outline, not the
 * position, so a `"center"` label on a C-shaped polygon, whose box center is
 * outside the shape, is colored for the page.
 */
function autoLabelColor(
  mark: GoFishNode,
  stand: GoFishRef,
  rows?: Uint32Array
) {
  // Marks of one color share their painted style, so each is read once. The
  // labels of one call draw the same paint behind their glyphs.
  const picked = [false, true].map(
    () => new Map<DisplayList.Style | undefined, string>()
  );
  return (
    label: GoFishNode,
    row: number,
    backdrop: LabelBackdrop,
    onPage: boolean | undefined
  ): string => {
    const style = describedNode(mark).paintedStyle(rows?.[row]);
    const inside = sitsInside(label, row, stand, rows?.[row] ?? 0, onPage);
    const colors = picked[inside ? 1 : 0];
    let color = colors.get(style);
    if (color === undefined)
      colors.set(
        style,
        (color = autoLabelColorForStyle(style, inside, backdrop))
      );
    return color;
  };
}

/** Is this placement a `Placement` strategy (not a position string)? */
const isPlacement = (p: unknown): p is Placement =>
  p !== null && typeof p === "object" && "kind" in (p as object);

/** The coordinate space a node is drawn in when it is not linear (a polar
 *  `coord`), or undefined. */
function warpedSpace(node: GoFishAST): string | undefined {
  for (let cur: GoFishAST | undefined = node; cur; cur = cur.parent) {
    const space = (cur as GoFishNode)._space;
    if (space !== undefined && space.type !== "linear") return space.type;
  }
  return undefined;
}

/** How a label call reads in a message: `.label("country")`. */
function callName(accessor: LabelSpec["accessor"]): string {
  if (typeof accessor === "string")
    return `.label(${JSON.stringify(accessor)})`;
  if (typeof accessor === "function") return ".label(fn)";
  return `.label(field(${JSON.stringify(accessor.name)}))`;
}

/**
 * The placement of a spec's label on `target`: its own, or the target's
 * default (`GoFishNode.labelPlacement`), or `"outset"`. A `Placement`
 * strategy reads the target's outline in screen space, which a polar or
 * other warped coordinate space does not give yet: there, a default falls
 * back to `"outset"` (by the box, as before), and a strategy written out is
 * an error.
 */
function placementOf(
  spec: LabelSpec,
  target: GoFishNode
): LabelPlacement | "outline" {
  const given = spec.placement;
  if (isPlacement(given))
    Frontend.checkStrategy("Placement", given, ".label({ placement })");
  const space = warpedSpace(target);
  if (given !== undefined) {
    if (isPlacement(given) && space !== undefined)
      throw new Error(
        `[gofish] .label({ placement: Placement.${given.kind}() }): Placement ` +
          `strategies read a mark's outline on the screen, which a ${space} ` +
          `coordinate space does not give yet (#1201: ` +
          `https://github.com/gofish-graphics/gofish-graphics/issues/1201). Use a position string, which places the label ` +
          `by the mark's box.`
      );
    return given;
  }
  if (space !== undefined) return "outset";
  return describedNode(target).labelPlacement ?? "outset";
}

/**
 * Push each node's `_labels` down to its child nodes when the node is a
 * group: it has no datum of its own and draws no ink of its own, so it
 * merely relays a label to whichever descendant should actually carry it (a
 * spread's per-key band). A node WITH a datum (a leaf shape, or a group
 * combinator that stamped its own subdata) keeps its own label rather than
 * propagating it further, and so does a mark that draws its own ink between
 * or around its children (an `arrow`, a `line`), which says where its label
 * goes (`labelPlacement`). Mirrors the old `GoFishNode.resolveLabels()`,
 * generalized to an array of specs. Runs ONCE, top-down, before the
 * elaboration walk below.
 */
function resolveLabelTargets(node: GoFishNode): void {
  if (
    node._labels &&
    node._labels.length > 0 &&
    node.datum === undefined &&
    node.labelPlacement === undefined &&
    node.children.some((c) => c instanceof GoFishNode)
  ) {
    for (const child of node.children) {
      if (
        child instanceof GoFishNode &&
        (!child._labels || child._labels.length === 0)
      ) {
        child._labels = node._labels;
      }
    }
    node._labels = undefined;
  }
  for (const child of node.children) {
    if (child instanceof GoFishNode) resolveLabelTargets(child);
  }
}

/**
 * The sides of its mark a label at a position string sits against
 * (`LabelMove`): past the edge the position names, by `offset`, for an outset
 * label, or `offset` inside it for an inset one; on the other axis, flush
 * with the side `align` names for an outset label, or `offset` inside it for
 * an inset one, and none for `"center"`, which centers it there. A side is
 * one of the screen, so `"start"` is the left or the top.
 */
function labelMoves(
  positionStr: LabelPosition,
  offset: number = DEFAULT_OFFSET
): LabelMove[] {
  if (positionStr === "center") return [];
  const { side, edge, align } = parseLabelPosition(positionStr);
  const outside = side === "outset";
  const [dir, across] = EDGE_DIRECTIONS[edge ?? "top"];
  const moves: LabelMove[] = [{ dir, outside, gap: offset }];
  if (align !== "center") {
    const [x, y] = across;
    moves.push({
      dir: align === "end" ? [x, y] : [-x, -y],
      outside: false,
      gap: outside ? 0 : offset,
    });
  }
  return moves;
}

/** Each edge as a direction in pixels, and the direction along it from its
 *  `"start"` to its `"end"`. */
const EDGE_DIRECTIONS = {
  top: [
    [0, -1],
    [1, 0],
  ],
  bottom: [
    [0, 1],
    [1, 0],
  ],
  left: [
    [-1, 0],
    [0, 1],
  ],
  right: [
    [1, 0],
    [0, 1],
  ],
} as const;

/**
 * The constraints that place the labels of one call on one mark, `text`, at a
 * position string: they relate the label node's origin to its mark's, which
 * `stand` has (the label node lays its labels out about it, `labelNode.tsx`).
 *
 * The relation on an axis says what the labels are there. Where a label sits
 * at a distance from an edge of its mark, a distribute keeps that distance,
 * and the label is beside the plot (dressing). Where it sits at the mark's
 * middle, or flush with its edge, an align puts it at the mark's place, so it
 * is part of what the mark is part of (`alignedParts` in `layer.tsx`).
 */
function relateToMark(
  position: LabelPosition,
  stand: ConstraintRef,
  text: ConstraintRef
): ConstraintSpec[] {
  const { side, edge, align } = parseLabelPosition(position);
  const main: Axis = edge === "left" || edge === "right" ? "x" : "y";
  const apart: Axis[] =
    position === "center"
      ? []
      : side === "inset" && align !== "center"
        ? ["x", "y"]
        : [main];
  const flush = (["x", "y"] as const).filter((axis) => !apart.includes(axis));
  return [
    ...apart.map((dir) =>
      Constraint.distribute({ dir, spacing: pitch(0, { at: "baseline" }) }, [
        stand,
        text,
      ])
    ),
    ...(flush.length === 0
      ? []
      : [
          Constraint.align(
            Object.fromEntries(flush.map((axis) => [axis, "baseline"])),
            [text, stand]
          ),
        ]),
  ];
}

/** The labels of one call on one mark, a node that holds one row or several, at
 *  their placement: a position string, a `Placement` strategy, or
 *  `"outline"`, a default the chooser reads from the target's outline (see
 *  `GoFishNode.labelPlacement`). */
type LabelPair = {
  target: GoFishNode;
  spec: LabelSpec;
  placement: LabelPlacement | "outline";
};

/** The texts of a call's labels on one mark, and, when the mark holds
 *  several rows, the row each is for: a row whose accessor gives no text has
 *  no label. */
class CallTexts {
  readonly held: HeldRows;
  constructor(
    readonly texts: MeasuredTexts,
    readonly rows: Uint32Array | undefined
  ) {
    this.held = HeldRows.withoutData(texts.text.length);
  }
}

/** The {@link CallTexts} of `spec` on `node`, undefined when no row has a
 *  text. */
function callTexts(node: GoFishNode, spec: LabelSpec): CallTexts | undefined {
  // In the data label style of the scopes of the mark it labels, the
  // label's own `font` filled in over it.
  const font = node.font(spec.font, DEFAULT_STYLE.dataLabel, ".label(): font");
  const read = (): CallTexts | undefined => {
    const text: string[] = [];
    const rows: number[] = [];
    for (let row = 0; row < node.rowCount; row++) {
      const own = resolveLabelText(spec.accessor, node.rowDatum(row));
      if (!own) continue; // empty/null accessor result: no label
      text.push(own);
      rows.push(row);
    }
    if (text.length === 0) return undefined;
    return new CallTexts(
      measureTexts(text, font),
      node.rowCount === 1 ? undefined : Uint32Array.from(rows)
    );
  };
  const registrar = node.tryGetRenderSession()?.registrar;
  return withRegistrar(registrar, () =>
    node.held === undefined
      ? read()
      : step(
          registrar?.steps,
          node.held,
          "label",
          [spec.accessor, font, loadedFonts()],
          read
        )
  );
}

/** Whether a placement is made by the chooser after the solve (a `Placement`
 *  strategy, or a default read from the outline) rather than by the solve
 *  (a position string). */
const isChosen = (p: LabelPlacement | "outline"): p is Placement | "outline" =>
  p === "outline" || isPlacement(p);

/**
 * The label tier over one home (`labelLayer`'s `draw`): per label pair, a
 * ref to its target and a label node, in order, beside the home's content. The
 * node holds a label for each row of the target that has a text, its accessor
 * over that row's data. Labels at a position string are
 * placed by the solve, by the constraints `relateToMark` derives
 * from it; labels the chooser places are placed after the solve, by one
 * `labelPlace` constraint over all of them, which also keeps them off the
 * labels at a position string and the labels of the charts inside the home
 * (`inside`, placed before it, read through refs). It draws every label it
 * seated.
 */
function drawLabels(
  pairs: LabelPair[],
  { home, inside }: { home: GoFishNode; inside: LabelNode[][] }
): DrawnTier<LabelNode[]> {
  // The chooser reads the area it is given in the wrapper's axis order,
  // which is the wrapped node's: the wrapper's spaces are the node's.
  const yDirection = wrapperDirection(home);
  // Inside a coordinate space a label is drawn on the page against what its
  // mark drew (`placeOnPage`), by its moves, not where the layout seats it:
  // the layout sees it as a point at its mark's center, so it takes no room
  // in the space's own units, which are not pixels (the room it takes on
  // the page is measured where it is drawn, `placedLabelsBox` in
  // `coord.tsx`).
  const onPage = home.parent !== undefined && inCoordinateSpace(home.parent);
  const seated: LabelNode[] = [];
  const refs: GoFishAST[] = [];
  // Labels at a position string, placed by the solve.
  const fixed: {
    stand: GoFishAST;
    position: LabelPosition;
    label: LabelNode;
  }[] = [];
  // Labels the chooser places after the solve.
  const placed: {
    stand: GoFishAST;
    avoid: GoFishAST[];
    spec: LabelSpec;
    placement: Placement | "outline";
    label: LabelNode;
    rows: Uint32Array | undefined;
  }[] = [];
  // The nodes each call keeps off, read through refs made once per call.
  const avoided = new Map<unknown, GoFishAST[]>();

  for (const { target, spec, placement } of pairs) {
    const call = callTexts(target, spec);
    if (call === undefined) continue;
    const { texts, rows, held } = call;

    const stand = selectMark({ node: target });
    refs.push(stand);

    const chosen = isChosen(placement);
    const auto = autoLabelColor(target, stand, rows);
    const label: LabelNode = LabelText({
      texts,
      fill: spec.color ?? ((...at) => auto(label.node, ...at)),
      rotate: spec.rotate,
      halo: spec.halo,
      background: spec.background,
      mark: {
        ref: stand,
        rows,
        moves: chosen ? undefined : labelMoves(placement, spec.offset),
        onPage: onPage && !chosen,
      },
    });
    if (texts.text.length > 1) label.node.holdRows(held);
    seated.push(label);
    // The label is part of its target as a mark, though it lives out of
    // the target's subtree; record that, so whatever takes the mark over
    // (a `time.transition()`) takes the label with it, and the label
    // paints under its mark's build-in animation.
    target.INTERNAL_attach(label.node, rows);
    if (!chosen) {
      fixed.push({ stand, position: onPage ? "center" : placement, label });
      continue;
    }
    // The chooser places it after the solve, so the claim walk cannot
    // know where it lands: it is ink, which takes no room, and the canvas
    // grows to hold it where the render gives no size (#1032).
    label.node.inkOn = [true, true];
    let avoid = avoided.get(spec.group);
    if (avoid === undefined) {
      avoid = avoidedRefs(
        spec.avoiding,
        undefined,
        ".label({ avoiding })",
        ".label()"
      );
      pushAll(refs, avoid);
      avoided.set(spec.group, avoid);
    }
    placed.push({ stand, avoid, spec, placement, label, rows });
  }
  // The labels of the charts inside, which the chooser keeps its labels
  // off as it does those at a position string here.
  const insideStands =
    placed.length === 0
      ? []
      : inside.flat().map((label) => {
          const stand = selectMark({ node: label.node });
          refs.push(stand);
          return { node: stand as GoFishAST, label };
        });

  // The home's content is seated at its own origin first (`wrapRing`), so
  // every label constraint (which reads a target via its ref) sees it
  // already placed and only moves the label. The chooser runs after the
  // solve.
  return {
    drawn: seated,
    nodes: [...refs, ...seated.map(({ node }) => node)] as GoFishNode[],
    constraints: (at) => [
      ...fixed.flatMap(({ stand, position, label }) =>
        relateToMark(position, at(stand), at(label.node))
      ),
      ...(placed.length === 0
        ? []
        : [
            createLabelPlaceConstraint(
              placed.map(
                (p): LabelPlaceItem => ({
                  group: p.spec.group,
                  target: at(p.stand),
                  rows: p.rows,
                  label: at(p.label.node),
                  node: p.label,
                  placement: p.placement,
                  offset: p.spec.offset,
                  avoiding: p.avoid.map(at),
                  call: callName(p.spec.accessor),
                })
              ),
              [
                ...fixed.map(({ label }) => ({ node: label.node, label })),
                ...insideStands,
              ].map(({ node, label }) => ({ ref: at(node), label })),
              yDirection
            ),
          ]),
    ],
  };
}

/**
 * Take every node's `_labels` off it, each spec resolved ONCE to its
 * placement on its target (`placementOf`), into `out`: a subtree's labels
 * before those of the nodes that hold it, and siblings' in order.
 */
function holdLabels(node: GoFishNode, out: LabelPair[]): void {
  for (const child of node.children)
    if (child instanceof GoFishNode) holdLabels(child, out);
  for (const child of node.children)
    if (child instanceof GoFishNode) takeLabels(child, out);
}

/** `node`'s labels, those of each call, taken off it into `out`. */
function takeLabels(node: GoFishNode, out: LabelPair[]): void {
  if (node._labels === undefined) return;
  for (const spec of node._labels)
    out.push({ target: node, spec, placement: placementOf(spec, node) });
  node._labels = undefined;
}

/**
 * `.label()` as a layer over its selection (`selectionLayer.ts`). Its stamps
 * are the label specs on the nodes, relayed from a group to the nodes that
 * carry them (`resolveLabelTargets`), and taken off in `holdLabels`'s order;
 * the tier over each home is `drawLabels`. The pipeline lowers it after
 * chrome (`gofish.tsx`). A label is a text in one layer on its chart
 * (`homeOf` in `selectionLayer.ts`): each chart's content is wrapped once,
 * with every label of the chart, so a chart's labels take room in the
 * chart, the chooser places them all in one run, and a label never moves
 * the marks it describes.
 */
export const labelLayer: SelectionLayer<LabelPair, LabelNode[]> = {
  take(root) {
    resolveLabelTargets(root);
    const pairs: LabelPair[] = [];
    holdLabels(root, pairs);
    takeLabels(root, pairs);
    return pairs;
  },
  target: (pair) => pair.target,
  draw: drawLabels,
};
