// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Labels — /internals/frontend/labels
// </gofish-wiki>

import { plainItems } from "../displayList/plainItems";
import { Frontend, type DisplayList } from "gofish-ir";
import { GoFishNode, type LowerRows } from "../_node";
import type { GoFishAST } from "../_ast";
import type { GoFishRef, MarkAt } from "../_ref";
import {
  displayTranslate,
  type Dimensions,
  type Size,
  type Transform,
} from "../dims";
import { UNDEFINED } from "../underlyingSpace";
import { boxExtent, Extent } from "../extent";
import { rowExtents } from "../solver/plan";
import { numbers, values, type Arith } from "../solver/arith";
import * as Pwl from "../solver/pwl";
import { itemsContain } from "../displayList/reach";
import type { CoordinateTransform } from "../coordinateTransforms/coord";
import {
  lowerStyle,
  pageDirection,
  roleFor,
} from "../displayList/lowerHelpers";
import { estimateTextDimensions, type TextDimensions } from "../shapes/text";
import {
  ringPathData,
  turnPoint,
  turnedBox,
  turnedCorners,
} from "../geometry/plane";
import { halfAlong, type HalfSize } from "./collide";
import type { LabelBackdrop } from "./autoLabelColor";
import type { DatumValueImpl } from "../data";
import type { ResolvedFont } from "../font";

/** A text outline painted behind the glyphs (SVG `paint-order: stroke`),
 *  so a label stays legible over lines and fills. */
export type LabelHalo = {
  /** Default `"white"`. */
  color?: string;
  /** The outline's width in pixels. Default 3. */
  width?: number;
};

/** A filled box behind the text. */
export type LabelBackground = {
  /** Default `"white"`. */
  fill?: string;
  /** Pixels around the text: one number for both axes, or `[x, y]`.
   *  Default `[2, 1]`. */
  padding?: number | [number, number];
};

/** The default of one field of a label's `halo` or `background`, as
 *  `Frontend.LABEL_OPTIONS` declares it. */
function chromeDefault<T>(option: "halo" | "background", field: string): T {
  const type = Frontend.LABEL_OPTIONS[option].type;
  if (type.kind !== "object")
    throw new Error(`[gofish] label option ${option} is not an object`);
  return type.fields[field].default as T;
}
const HALO = {
  color: chromeDefault<string>("halo", "color"),
  width: chromeDefault<number>("halo", "width"),
};
const BACKGROUND = {
  fill: chromeDefault<string>("background", "fill"),
  padding: chromeDefault<[number, number]>("background", "padding"),
};

export type LabelNodeOptions = {
  /** The text of each label, one for each row the node holds
   *  (`GoFishNode.rowCount`), measured in its font ({@link labelTexts}). */
  texts: LabelTexts;
  /** The text color, or a function that picks it when a label is lowered
   *  (the auto color reads where the label landed), given the label's row,
   *  the paint the label draws behind its own glyphs, and, for a label
   *  placed on the page inside a coordinate space ({@link placeOnPage}),
   *  whether it landed inside its mark's drawing. */
  fill:
    | string
    | DatumValueImpl
    | ((
        row: number,
        backdrop: LabelBackdrop,
        inside: boolean | undefined
      ) => string);
  /** A fixed rotation in degrees, clockwise on screen. */
  rotate?: number;
  halo?: LabelHalo;
  background?: LabelBackground;
  /** The mark the labels describe. */
  mark?: LabeledMark;
  /** Where the label's center lands on the page `space` maps into, given
   *  its half box, for a label that is not placed against its mark: an axis
   *  title, which sits past the tick labels of its axis
   *  (`axes/coordGuides.tsx`). */
  at?: (space: CoordinateTransform, half: HalfSize) => [number, number];
};

/** The mark a label node describes, a node that holds one row or several,
 *  and where its labels go. */
export type LabeledMark = {
  /** The `ref()` stand-in for the mark, a sibling of the label node, which
   *  has the mark's own origin. */
  readonly ref: GoFishRef;
  /** The row of the mark each label is for, when the mark holds several. */
  readonly rows?: Uint32Array;
  /** The sides of the mark a label at a position string sits against.
   *  Undefined for labels the chooser places after the solve. */
  readonly moves?: readonly LabelMove[];
  /** Whether the labels are drawn inside a coordinate space, where they are
   *  placed on the page against what their mark drew ({@link placeOnPage}).
   *  The layout sees such a label as a point at its mark's center, which
   *  takes no room in the space's units: what it takes on the page is
   *  measured where it is drawn (`placedLabelsBox` in `coord.tsx`). */
  readonly onPage: boolean;
};

/**
 * One step of a label away from the center of its mark, along an axis: past
 * the mark's edge or inside it. Outside a coordinate space the edge is that
 * of the mark's box, and on an axis with no move the label is centered on the
 * box ({@link seatOn}). Inside one it is the outline the mark drew
 * ({@link placeOnPage}).
 */
export type LabelMove = {
  /** A direction in pixels (y runs down) of the frame the label is laid out
   *  in, along one axis. */
  readonly dir: readonly [number, number];
  /** Whether the label goes past the mark's edge or stays inside it. */
  readonly outside: boolean;
  /** Pixels. Past the edge, the gap between it and the label's near
   *  side; inside, how far in from it the label's far side sits. */
  readonly gap: number;
};

/** The texts of a label node, one for each row, with their font and their
 *  measured size in pixels. */
export type LabelTexts = {
  readonly text: readonly string[];
  readonly font: ResolvedFont;
  /** Each text's width, its height (ascent + descent), and its ascent. */
  readonly w: Float64Array;
  readonly h: Float64Array;
  readonly ascent: Float64Array;
};

/** `text` measured in `font`, each distinct text once. */
export function labelTexts(
  text: readonly string[],
  font: ResolvedFont
): LabelTexts {
  const n = text.length;
  const [w, h, ascent] = [0, 0, 0].map(() => new Float64Array(n));
  const measured = new Map<string, TextDimensions>();
  text.forEach((t, row) => {
    let dims = measured.get(t);
    if (dims === undefined)
      measured.set(t, (dims = estimateTextDimensions(t, font)));
    w[row] = dims.width;
    h[row] = dims.height;
    ascent[row] = dims.ascent;
  });
  return { text, font, w, h, ascent };
}

/** A label node, which holds a label for each of its rows, and what a
 *  placement step may change on each after layout. Every layout resets it. */
export type LabelNode = {
  node: GoFishNode;
  texts: LabelTexts;
  /** The angle each label is drawn at (a sloped label takes its path's). */
  angle: Float64Array;
  /** Whether each label is hidden (no free spot): 1 when it is. */
  hidden: Uint8Array;
  /** Half the width and height of a label's box (text and chrome) turned
   *  by `angle` degrees: the box a placement seats. */
  halfSize(angle: number, row?: number): HalfSize;
  /** Pixels the chrome adds on each side of the text, per axis. */
  pad: readonly [number, number];
  /** Whether it is placed only when it is lowered ({@link LabeledMark}). */
  onPage: boolean;
};

/** Half the width and height of the box of a label `w` by `h`, `pad` wider on
 *  each side, turned by `angle` degrees. */
export function labelHalfSize(
  w: number,
  h: number,
  pad: readonly [number, number],
  angle: number
): HalfSize {
  const hx = w / 2 + pad[0];
  const hy = h / 2 + pad[1];
  if (!angle) return { hx, hy };
  const b = turnedBox({ minX: -hx, maxX: hx, minY: -hy, maxY: hy }, angle);
  return { hx: b.maxX, hy: b.maxY };
}

/** Every label node by its node, so a check of the laid-out result can read
 *  each label's box (`choice/score.ts`). */
export const labelNodes = new WeakMap<GoFishNode, LabelNode>();

/**
 * Where a position string seats a label on one axis: its center, when its
 * mark's box runs from `lo` to `hi` and half the label is `half`. With no
 * `move` it is centered on the mark. Written once over an `Arith`: the claim
 * walk reads it in values in σ, and layout in pixels.
 */
function seatOn<T>(
  T: Arith<T>,
  lo: T,
  hi: T,
  half: number,
  move: { sign: number; outside: boolean; gap: number } | undefined
): T {
  if (move === undefined) return T.scale(0.5, T.add(lo, hi));
  const { sign, outside, gap } = move;
  const past = T.constant(sign * (outside ? 1 : -1) * (gap + half));
  return T.add(sign > 0 ? hi : lo, past);
}

/**
 * Labels: text with optional chrome (a halo, a background box), the node
 * `.label()` elaborates into. It holds one label for each row of the mark it
 * describes that has a text (`GoFishNode.rowCount`), as the mark's node holds
 * the rows. A label's box is its text's box plus the chrome, rotated by its
 * angle. A placement step may turn it to another angle after layout, move
 * its box (`GoFishNode.seatRows`) or hide it.
 *
 * A label at a position string is laid out beside its mark: the node's local
 * frame is its mark's, so relating the two origins places every label. Any
 * other label is laid out centered on the node's origin, for whatever places
 * it to move.
 *
 * Unrotated and with no chrome, it draws exactly as a `Text` of the same
 * font does: the glyphs start at the box's left edge, on the baseline
 * `ascent` below its top. Rotated, the text turns about the box's center;
 * the box is the rotated text's bounding box, which is where a `Text` turned
 * about its anchor sits too, once its box is placed.
 */
export function LabelText(opts: LabelNodeOptions): LabelNode {
  const { texts, mark } = opts;
  const { font } = texts;
  const rows = texts.text.length;
  const haloPad = opts.halo ? (opts.halo.width ?? HALO.width) / 2 : 0;
  const bgPad: [number, number] =
    opts.background === undefined
      ? [0, 0]
      : typeof opts.background.padding === "number"
        ? [opts.background.padding, opts.background.padding]
        : (opts.background.padding ?? BACKGROUND.padding);
  // Pixels the chrome adds on each side of the text, per axis.
  const pad: [number, number] = [
    Math.max(haloPad, bgPad[0]),
    Math.max(haloPad, bgPad[1]),
  ];
  const baseAngle = opts.rotate ?? 0;
  const angle = new Float64Array(rows);
  const hidden = new Uint8Array(rows);
  const halfSize = (angle: number, row = 0): HalfSize =>
    labelHalfSize(texts.w[row], texts.h[row], pad, angle);
  const onPage = mark?.onPage === true;
  // The half box the layout sees: the label's own, or, for a label drawn on
  // the page inside a coordinate space, a point.
  const laidOutHalf = (row: number): [number, number] => {
    if (onPage) return [0, 0];
    const { hx, hy } = halfSize(baseAngle, row);
    return [hx, hy];
  };
  // How a label is seated against its mark's box on an axis (`seatOn`). One
  // drawn on the page is a point at its mark's center.
  const moveOn = (axis: 0 | 1) => {
    const move = onPage
      ? undefined
      : mark?.moves?.find(({ dir }) => dir[axis] !== 0);
    return move && { ...move, sign: Math.sign(move.dir[axis]) };
  };
  const moves = [moveOn(0), moveOn(1)] as const;
  const markRow = (row: number) => mark?.rows?.[row] ?? 0;

  // The claim of the labels a position string seats: on each axis, the hull
  // of their boxes, each beside its mark's own claim. A label is ink on an
  // axis where the claim walk does not know where its mark lands. The claim is
  // undefined where that is every label, and the node is then ink there.
  const seatedClaim = (): Size<Extent | undefined> => {
    const target = mark?.ref.targetNode;
    if (mark?.moves === undefined || target === undefined)
      return [undefined, undefined];
    const layer = node.parent!;
    const extents = rowExtents(target, layer);
    const directionOf = (n: GoFishNode, axis: number) =>
      axis === 0 ? 1 : n.yFrame.direction;
    const inLayer = [directionOf(layer, 0), directionOf(layer, 1)];
    const reach = [0, 1].map(() => ({
      before: [] as Pwl.Value[],
      after: [] as Pwl.Value[],
      ink: new Set<number>(),
    }));
    for (let row = 0; row < rows; row++) {
      const halves = laidOutHalf(row);
      extents(markRow(row)).forEach((e, axis) => {
        if (e === undefined) {
          reach[axis].ink.add(row);
          return;
        }
        const [lo, hi] =
          inLayer[axis] === 1
            ? [Pwl.negate(e.descent), e.ascent]
            : [Pwl.negate(e.ascent), e.descent];
        const half = halves[axis];
        const center = seatOn(values, lo, hi, half, moves[axis]);
        reach[axis].before.push(Pwl.addConstant(Pwl.negate(center), half));
        reach[axis].after.push(Pwl.addConstant(center, half));
      });
    }
    node.inkRows = reach.map(({ ink }) =>
      ink.size < rows ? ink : new Set<number>()
    ) as Size<Set<number>>;
    const session = node.tryGetRenderSession();
    if (session !== undefined && node.inkRows.some((ink) => ink.size > 0))
      (session.inkLayers ??= new Set()).add(layer);
    return reach.map(({ before, after }, axis) => {
      if (before.length === 0) return undefined;
      const [start, end] = [Pwl.envelope(before), Pwl.envelope(after)];
      return directionOf(node, axis) === 1
        ? Extent(end, start)
        : Extent(start, end);
    }) as Size<Extent | undefined>;
  };

  /** What a label draws behind its own glyphs. */
  const backdrop: LabelBackdrop = {
    background:
      opts.background === undefined
        ? undefined
        : (opts.background.fill ?? BACKGROUND.fill),
    halo: opts.halo === undefined ? undefined : (opts.halo.color ?? HALO.color),
  };
  /** The middle of a label's box where its node is drawn at `transform`. */
  const middleOf = (
    [x, y]: Dimensions,
    transform: Transform | undefined
  ): [number, number] => {
    const [tx, ty] = displayTranslate(transform);
    return [tx + x.min! + x.size! / 2, ty + y.min! + y.size! / 2];
  };
  /** Where the glyphs of label `row` start on the baseline, when the middle of
   *  its box is at `middle` and it is turned by `deg` degrees. */
  const glyphsAt = (row: number, deg: number, middle: [number, number]) =>
    turnPoint(
      [-texts.w[row] / 2, -texts.h[row] / 2 + texts.ascent[row]],
      deg,
      middle
    );
  const fillOf = (
    self: GoFishNode,
    row: number,
    inside: boolean | undefined
  ): string | undefined =>
    typeof opts.fill === "string"
      ? opts.fill
      : typeof opts.fill === "function"
        ? opts.fill(row, backdrop, inside)
        : self.roleColor(opts.fill);
  const glyphStyle = (fill: string | undefined) => {
    const style = lowerStyle({
      fill,
      stroke: backdrop.halo,
      strokeWidth:
        opts.halo === undefined ? 0 : (opts.halo.width ?? HALO.width),
    });
    if (opts.halo !== undefined) {
      style.paintOrder = "stroke";
      style.strokeLinejoin = "round";
    }
    return style;
  };

  // The labels as one item: a text each, in one font. A background is an item
  // of its own under its text, and a label in a coordinate space is placed
  // against what its mark drew there.
  const lowerRows: LowerRows = (self, { rows, transform, space, toPixel }) => {
    if (opts.background !== undefined || space !== undefined || onPage)
      return undefined;
    const drawn = rows.filter((row) => !hidden[row]);
    if (drawn.length === 0) return undefined;
    // Each color once, and which one each label has.
    const codes = new Map<string | undefined, number>();
    const styleOf = Uint32Array.from(drawn, (row) => {
      const fill = fillOf(self, row, undefined);
      const code = codes.get(fill) ?? codes.size;
      if (code === codes.size) codes.set(fill, code);
      return code;
    });
    const rotate = Float64Array.from(drawn, (row) => angle[row]);
    const styles = [...codes.keys()].map(glyphStyle) as DisplayList.RowStyle[];
    return {
      rows: drawn,
      given: { texts, styleOf, rotate, styles },
      draw: () => {
        const n = drawn.length;
        const [x, y] = [new Float64Array(n), new Float64Array(n)];
        drawn.forEach((row, i) => {
          const middle = middleOf(self.drawnDims(row)!, transform);
          [x[i], y[i]] = glyphsAt(row, rotate[i], toPixel(middle));
        });
        return {
          kind: "labels",
          x,
          y,
          text: drawn.map((row) => texts.text[row]),
          ...(rotate.some((deg) => deg !== 0) && { rotate }),
          font,
          styles,
          styleOf,
        };
      },
    };
  };

  const node: GoFishNode = new GoFishNode(
    {
      type: "label",
      color: typeof opts.fill === "string" ? opts.fill : undefined,
      // A label on the page is a point of the space, with no pixels there.
      drawnThrough: onPage,
      resolveUnderlyingSpace: () => [UNDEFINED, UNDEFINED],
      // A label has a size of its own, known before layout, where `layout`
      // lays it out. So a label a position string seats beside its mark
      // takes room, as a `Text` does (#493).
      resolveExtent: (_ce, _cs, spaces) => {
        const half = [0, 0];
        for (let row = 0; row < rows; row++) {
          const own = laidOutHalf(row);
          half[0] = Math.max(half[0], own[0]);
          half[1] = Math.max(half[1], own[1]);
        }
        return seatedClaim().map(
          (claim, axis) =>
            claim ?? boxExtent(spaces[axis], half[axis], half[axis])
        ) as Size<Extent | undefined>;
      },
      rowGiven: () => mark?.moves && mark.ref.rowsRead(),
      // A label is placed, never bent: its box embeds neither axis.
      layout: (_size, _scales, _children, self, _shape, row) => {
        if (row === 0) {
          angle.fill(baseAngle);
          hidden.fill(0);
        }
        const half = laidOutHalf(row);
        const box = mark?.moves && mark.ref.localRowDims(markRow(row));
        const startOn = (axis: 0 | 1): number => {
          if (box === undefined) return -half[axis];
          const { min, size } = box[axis];
          const center = seatOn(
            numbers,
            min!,
            min! + size!,
            half[axis],
            moves[axis]
          );
          return axis === 0 || self.yFrame.direction === 1
            ? center - half[axis]
            : -(center + half[axis]);
        };
        return {
          intrinsicDims: [
            { min: startOn(0), size: 2 * half[0], embedded: false },
            { min: startOn(1), size: 2 * half[1], embedded: false },
          ],
          transform: { translate: [undefined, undefined] },
        };
      },
      lowerRows,
      lower: (
        { intrinsicDims, transform, coordinateTransform, toPixel, row },
        _children,
        self
      ) => {
        if (hidden[row]) return [];
        if (coordinateTransform === undefined && onPage)
          throw new Error(
            "[gofish] a label placed on the page was drawn outside a " +
              "coordinate space"
          );
        // A label placed against its mark's drawing is drawn unless its
        // space culled its mark (past a frame, behind a solid): there is
        // nothing there to place it against. A mark that draws nothing of
        // its own (a blank, a hidden mark) still has a place, its center.
        if (
          coordinateTransform !== undefined &&
          opts.at === undefined &&
          culledMark(markAt(row), self.getRenderSession().culled)
        )
          return [];
        const center = middleOf(intrinsicDims!, transform);
        // Nor is there where its mark has no place (`GoFishNode.rowBoxes`).
        if (center.some(Number.isNaN)) return [];
        // The box's center, in pixels, and, placed against its mark's
        // drawing, whether it landed inside it.
        const deg = angle[row];
        const half = halfSize(deg, row);
        const {
          at: [cx, cy],
          inside,
        } =
          coordinateTransform === undefined
            ? { at: toPixel(center), inside: undefined }
            : opts.at !== undefined
              ? {
                  at: toPixel(opts.at(coordinateTransform, half)),
                  inside: undefined,
                }
              : labelOnPage(row, coordinateTransform, center, half, toPixel);
        const [w, h] = [texts.w[row], texts.h[row]];
        const items: DisplayList.DisplayItem[] = [];
        if (backdrop.background !== undefined) {
          const fill = backdrop.background;
          const bw = w / 2 + pad[0];
          const bh = h / 2 + pad[1];
          const style = lowerStyle({ fill });
          if (!deg)
            items.push({
              kind: "rect",
              x: cx - bw,
              y: cy - bh,
              w: 2 * bw,
              h: 2 * bh,
              rx: 2,
              ry: 2,
              role: "overlay",
              style,
            });
          else
            items.push({
              kind: "path",
              d: ringPathData(
                turnedCorners(
                  { minX: -bw, maxX: bw, minY: -bh, maxY: bh },
                  deg,
                  [cx, cy]
                )
              ),
              role: "overlay",
              style,
            });
        }
        const [gx, gy] = glyphsAt(row, deg, [cx, cy]);
        const item: DisplayList.TextItem = {
          kind: "text",
          x: gx,
          y: gy,
          text: texts.text[row],
          fontSize: font.size,
          fontFamily: font.family,
          fontStyle: font.style,
          fontWeight: font.weight,
          textAnchor: "start",
          dominantBaseline: "auto",
          ...(deg !== 0 && { rotate: deg }),
          style: glyphStyle(fillOf(self, row, inside)),
          datum: self.datum,
          role: roleFor(self.datum),
        };
        items.push(item);
        return items;
      },
    },
    []
  );
  /** The mark label `row` is for. */
  const markAt = (row: number): MarkAt<GoFishAST> => ({
    node: mark!.ref.targetNode!,
    row: mark!.rows?.[row],
  });
  /**
   * Where label `row`, laid out as a point at its mark's center `m`, lands
   * on the page inside the space `space`: against what its mark drew
   * ({@link placeOnPage}), and whether it landed inside that drawing: it did
   * when none of its moves takes it past the mark's outline. The mark has
   * lowered by then: the label layer is a ring whose content, which holds the
   * mark, lowers before its labels.
   */
  const labelOnPage = (
    row: number,
    space: CoordinateTransform,
    m: [number, number],
    half: HalfSize,
    toPixel: (p: [number, number]) => [number, number]
  ): { at: [number, number]; inside: boolean } => {
    if (!onPage || mark.moves === undefined)
      throw new Error(
        "[gofish] a label inside a coordinate space was given no moves"
      );
    const [x, y] = mark.ref.localRowDims(markRow(row))!;
    const contains = itemsContain(
      drawnBy(markAt(row), node.getRenderSession().drawn!)
    );
    return {
      at: toPixel(
        placeOnPage(space, m, [x.size!, y.size!], mark.moves, half, (p) =>
          contains(toPixel(p))
        )
      ),
      inside: mark.moves.every((move) => !move.outside),
    };
  };
  const label: LabelNode = {
    node,
    texts,
    angle,
    hidden,
    halfSize,
    pad,
    onPage,
  };
  labelNodes.set(node, label);
  return label;
}

/**
 * Whether the space the mark is in left it undrawn: it is among the marks
 * the space culled, or it draws only its children and the space culled
 * every one of them.
 */
function culledMark(
  { node, row }: MarkAt<GoFishAST>,
  culled: ReadonlySet<string> | undefined
): boolean {
  if (culled === undefined || !(node instanceof GoFishNode)) return false;
  return (
    culled.has(node.uid) ||
    (row !== undefined && culled.has(node.rowId(row))) ||
    (node.children.length > 0 &&
      node.children.every((child) => culledMark({ node: child }, culled)))
  );
}

/**
 * What a mark drew in this render, as it lowered: its own items, or, for a
 * node that draws only its children (a group), theirs.
 */
function drawnBy(
  { node, row }: MarkAt<GoFishAST>,
  drawn: WeakMap<GoFishNode, DisplayList.PaintItem[]>
): DisplayList.DisplayItem[] {
  if (!(node instanceof GoFishNode)) return [];
  const items = drawn.get(node);
  if (items === undefined)
    return node.children.flatMap((child) => drawnBy({ node: child }, drawn));
  return row === undefined
    ? plainItems(items)
    : (itemsById(items).get(node.rowId(row)) ?? []);
}

/** The items a node drew, by the row each draws (`GoFishNode.rowId`). Kept
 *  with the items, since each of the node's labels asks. */
const byRow = new WeakMap<
  DisplayList.PaintItem[],
  Map<string | undefined, DisplayList.DisplayItem[]>
>();
const itemsById = (items: DisplayList.PaintItem[]) => {
  let ids = byRow.get(items);
  if (ids === undefined)
    byRow.set(items, (ids = Map.groupBy(plainItems(items), (item) => item.id)));
  return ids;
};

/**
 * Where a label's center lands on the page a coordinate space maps into,
 * placed against what its mark drew there. `m` is the mark's center in the
 * space's frame and `size` its box's size there; `contains(p)` is whether
 * the page point `p` is on the mark's drawing.
 *
 * The label starts at the mark's center and takes each of its moves. A move
 * slides it from the mark's center along the coordinate line the move's
 * direction names, the page curve that line maps to, until it leaves what
 * the mark drew ({@link exitAlong}): its exit point. There it goes on along
 * the curve's page direction (`pageDirection`) until it clears the drawing
 * by the move's gap (outside), or it stays the gap inside the exit point,
 * its far side there (inside), its own half box measured along that
 * direction. Each move shifts the label by where it would put it from the
 * mark's center. With no moves (a centered label) it sits on the mark's
 * center.
 *
 * The clearance is local: the label clears the drawing along the curve's
 * direction from the exit point, not every part of the drawing, so a mark
 * that bends round can come near the label elsewhere. Through the identity
 * the curve is a straight line, a mark that draws its box leaves it at its
 * box's side, and this is where the layout seats the label.
 */
export function placeOnPage(
  space: CoordinateTransform,
  m: [number, number],
  size: readonly [number, number],
  moves: readonly LabelMove[],
  half: HalfSize,
  contains: (p: [number, number]) => boolean
): [number, number] {
  const start = space.transform(m);
  const placed: [number, number] = [start[0], start[1]];
  for (const { dir, outside, gap } of moves) {
    const t = exitAlong(space, m, dir, size, contains);
    const q: [number, number] = [m[0] + t * dir[0], m[1] + t * dir[1]];
    const p = space.transform(q);
    const u = pageDirection(space, q, [dir[0], dir[1]]);
    const s = (outside ? 1 : -1) * (gap + halfAlong(half, u));
    placed[0] += p[0] + u[0] * s - start[0];
    placed[1] += p[1] + u[1] * s - start[1];
  }
  return placed;
}

/** The page distance, in pixels, between the points {@link exitAlong} tries
 *  along a curve, and across the mark at each. */
const EXIT_STEP = 0.5;
/** The most points {@link exitAlong} tries along a curve, or across the
 *  mark at one point. */
const EXIT_MAX_STEPS = 4096;

/**
 * Where a label sliding from the mark's center `m` along the frame direction
 * `d` leaves what the mark drew: the `t` of the frame point `m + t·d` past
 * which the drawing ends. The drawing is read across the mark there: at each
 * `t`, the frame segment through `m + t·d` square to `d` that spans the
 * mark's box (its size `size`), as the page curve it maps to. So a mark of
 * several pieces (bars side by side, a glyph, a column of dots) ends where
 * its last piece does, as its box does, though the curve through its center
 * misses some of them; for one piece the segment's middle, the curve through
 * the center, is what reads it.
 *
 * The search runs in page pixels, whatever the frame's unit (data under
 * `geo`): each step in `t` is sized by how far the curve moves on the page
 * there. It goes back from the box's side to the last `t` with ink there
 * (the box can hold gaps, between the pieces of a group), then forward from
 * it while the ink goes on (a dot is drawn at its own pixel size, past a box
 * that is a point), then halves the last step. A mark that drew nothing
 * across its box is the point at its center: `t` is 0.
 */
function exitAlong(
  space: CoordinateTransform,
  m: readonly [number, number],
  d: readonly [number, number],
  size: readonly [number, number],
  contains: (p: [number, number]) => boolean
): number {
  const e: [number, number] = [-d[1], d[0]];
  const hw = { hx: Math.abs(size[0]) / 2, hy: Math.abs(size[1]) / 2 };
  // How far the box runs from m along d, and across it.
  const far = halfAlong(hw, d);
  const wide = halfAlong(hw, e);
  const at = (t: number, s: number) =>
    space.transform([m[0] + t * d[0] + s * e[0], m[1] + t * d[1] + s * e[1]]);
  const dist = (a: [number, number], b: [number, number]) =>
    Math.hypot(a[0] - b[0], a[1] - b[1]);
  // The frame's scale, for a step that measures the curve's speed and for
  // the longest step where the curve stands still (the center of a polar
  // space, along the angle).
  const scale =
    Math.max(
      far,
      wide,
      ...space.domain.map(({ size }) =>
        size !== undefined && Number.isFinite(size) ? Math.abs(size) : 0
      )
    ) || 1;
  const step = (t: number) => {
    const h = scale * 1e-6;
    const speed = dist(at(t + h, 0), at(t, 0)) / h;
    return speed > 0 ? Math.min(EXIT_STEP / speed, scale / 16) : scale / 16;
  };
  // Whether the drawing has ink across the mark at t, read every EXIT_STEP
  // pixels along the page curve the segment maps to (its middle included).
  const inkAt = (t: number): boolean => {
    if (contains(at(t, 0))) return true;
    if (!(wide > 0)) return false;
    let length = 0;
    let prev = at(t, -wide);
    for (let k = 1; k <= 8; k++) {
      const next = at(t, -wide + (wide * k) / 4);
      length += dist(prev, next);
      prev = next;
    }
    const n = Math.min(EXIT_MAX_STEPS, Math.ceil(length / EXIT_STEP) || 1);
    for (let k = 0; k <= n; k++)
      if (contains(at(t, -wide + (2 * wide * k) / n))) return true;
    return false;
  };

  // Back from the box's side to the last ink.
  let lo = far;
  for (let k = 0; !inkAt(lo); k++) {
    if (lo === 0 || k === EXIT_MAX_STEPS) return 0;
    lo = Math.max(0, lo - step(lo));
  }
  // Forward while the ink goes on.
  let hi = lo + step(lo);
  for (let k = 0; inkAt(hi); k++) {
    if (k === EXIT_MAX_STEPS) return hi;
    lo = hi;
    hi = lo + step(lo);
  }
  // Halve the last step, keeping lo on the ink.
  for (let k = 0; k < 40; k++) {
    const mid = (lo + hi) / 2;
    if (mid <= lo || mid >= hi) break;
    if (inkAt(mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}
