// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Labels — /internals/frontend/labels
// </gofish-wiki>

import { plainItems } from "../displayList/plainItems";
import { Frontend, type DisplayList } from "gofish-ir";
import { GoFishNode } from "../_node";
import type { GoFishAST } from "../_ast";
import type { MarkAt } from "../_ref";
import { displayTranslate } from "../dims";
import { UNDEFINED } from "../underlyingSpace";
import { boxExtent } from "../extent";
import type { Dimensions } from "../dims";
import { itemsContain } from "../displayList/reach";
import type { CoordinateTransform } from "../coordinateTransforms/coord";
import {
  lowerStyle,
  pageDirection,
  roleFor,
} from "../displayList/lowerHelpers";
import { estimateTextDimensions } from "../shapes/text";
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

/**
 * What a placement step may change on a label after layout: the angle the
 * text is drawn at (a sloped label takes its path's), and whether it is
 * hidden (no free spot). Reset by every layout.
 */
export type LabelState = {
  angle: number;
  hidden: boolean;
};

export type LabelNodeOptions = {
  text: string;
  /** The font, resolved in the scopes of the mark it labels. */
  font: ResolvedFont;
  /** The text color, or a function that picks it when the label is lowered
   *  (the auto color reads where the label landed), given the paint the
   *  label draws behind its own glyphs, and, for a label placed on the page
   *  inside a coordinate space ({@link placeOnPage}), whether it landed
   *  inside its mark's drawing. */
  fill:
    | string
    | DatumValueImpl
    | ((
        node: GoFishNode,
        backdrop: LabelBackdrop,
        inside: boolean | undefined
      ) => string);
  /** A fixed rotation in degrees, clockwise on screen. */
  rotate?: number;
  halo?: LabelHalo;
  background?: LabelBackground;
  /** The mark the label describes: its box in the label's own frame (a
   *  sibling `ref()` stand-in, or a sibling node), and the node that draws
   *  it, with its row there when the node holds several, whose drawing a label inside a coordinate space is placed against
   *  ({@link placeOnPage}). */
  mark: { readonly dims: Dimensions } & Readonly<MarkAt<GoFishAST>>;
  /** How the label sits against its mark inside a coordinate space
   *  ({@link placeOnPage}), given only to a label drawn there. Such a label
   *  is laid out as a point, which takes no room in the space's units: what
   *  it takes on the page is measured where it is drawn (`placedLabelsBox`
   *  in `coord.tsx`). Undefined for a label the layout places, outside a
   *  coordinate space, and for one the chooser places, which is never inside
   *  one (`placementOf` in `elaborate.tsx`). */
  moves?: readonly LabelMove[];
  /** Where the label's center lands on the page `space` maps into, given
   *  its half box, for a label that is not placed against its mark: an axis
   *  title, which sits past the tick labels of its axis
   *  (`axes/coordGuides.tsx`). */
  at?: (space: CoordinateTransform, half: HalfSize) => [number, number];
};

/**
 * One step of a label away from its mark inside a coordinate space: along a
 * direction of the space, past the outline the mark drew or inside it.
 */
export type LabelMove = {
  /** A direction in the frame the label is laid out in (the space's). */
  readonly dir: readonly [number, number];
  /** Whether the label goes past the mark's outline or stays inside it. */
  readonly outside: boolean;
  /** Pixels. Past the outline, the gap between it and the label's near
   *  side; inside, how far in from it the label's far side sits. */
  readonly gap: number;
};

/** The label's measured text, and the room its chrome takes, in pixels. */
export type LabelMetrics = {
  /** Text width and height (ascent + descent). */
  w: number;
  h: number;
  ascent: number;
  /** Pixels the chrome adds on each side of the text, per axis. */
  pad: [number, number];
};

/** A label node and the state a placement writes. */
export type LabelNode = {
  node: GoFishNode;
  state: LabelState;
  metrics: LabelMetrics;
  /** Half the width and height of the label's box (text and chrome) turned
   *  by `angle` degrees: the box a placement seats. */
  halfSize(angle: number): HalfSize;
};

/** Every label node by its node, so a check of the laid-out result can read
 *  each label's box (`choice/score.ts`). */
export const labelNodes = new WeakMap<
  GoFishNode,
  LabelNode & { onPage: boolean }
>();

/**
 * A label: text with optional chrome (a halo, a background box), drawn as
 * one mark, the node `.label()` elaborates into. Its box is the text's box
 * plus the chrome, rotated by its angle and centered on the node's local
 * origin, so it reads the same in either y direction. A placement step may
 * turn it to another angle after layout (`setExtent` then resizes its box)
 * or hide it.
 *
 * Unrotated and with no chrome, it draws exactly as a `Text` of the same
 * font does: the glyphs start at the box's left edge, on the baseline
 * `ascent` below its top. Rotated, the text turns about the box's center;
 * the box is the rotated text's bounding box, which is where a `Text` turned
 * about its anchor sits too, once its box is placed.
 */
export function LabelText(opts: LabelNodeOptions): LabelNode {
  const { text, font } = opts;
  const dims = estimateTextDimensions(text, font);
  const haloPad = opts.halo ? (opts.halo.width ?? HALO.width) / 2 : 0;
  const bgPad: [number, number] =
    opts.background === undefined
      ? [0, 0]
      : typeof opts.background.padding === "number"
        ? [opts.background.padding, opts.background.padding]
        : (opts.background.padding ?? BACKGROUND.padding);
  const metrics: LabelMetrics = {
    w: dims.width,
    h: dims.height,
    ascent: dims.ascent,
    pad: [Math.max(haloPad, bgPad[0]), Math.max(haloPad, bgPad[1])],
  };
  const baseAngle = opts.rotate ?? 0;
  const state: LabelState = { angle: baseAngle, hidden: false };
  const halfSize = (angle: number): HalfSize => {
    const hx = metrics.w / 2 + metrics.pad[0];
    const hy = metrics.h / 2 + metrics.pad[1];
    const b = turnedBox({ minX: -hx, maxX: hx, minY: -hy, maxY: hy }, angle);
    return { hx: b.maxX, hy: b.maxY };
  };
  // The half box the layout sees: the label's own, or, for a label drawn on
  // the page inside a coordinate space (`moves`), a point.
  const laidOutHalf = (): HalfSize =>
    opts.moves === undefined ? halfSize(baseAngle) : { hx: 0, hy: 0 };

  const node: GoFishNode = new GoFishNode(
    {
      type: "label",
      color: typeof opts.fill === "string" ? opts.fill : undefined,
      resolveUnderlyingSpace: () => [UNDEFINED, UNDEFINED],
      // A label has a size of its own, known before layout: its box at its
      // base angle, centered on its origin, as `layout` lays it out. So a
      // label a position string seats beside its mark takes room, as a
      // `Text` does (#493). Drawn on the page inside a coordinate space, it
      // is a point (`moves`).
      resolveExtent: (_ce, _cs, spaces) => {
        const { hx, hy } = laidOutHalf();
        return [boxExtent(spaces[0], hx, hx), boxExtent(spaces[1], hy, hy)];
      },
      // A label is placed, never bent: its box embeds neither axis.
      layout: () => {
        state.angle = baseAngle;
        state.hidden = false;
        const { hx, hy } = laidOutHalf();
        return {
          intrinsicDims: [
            { min: -hx, size: 2 * hx, embedded: false },
            { min: -hy, size: 2 * hy, embedded: false },
          ],
          transform: { translate: [undefined, undefined] },
        };
      },
      lower: (
        { intrinsicDims, transform, coordinateTransform, toPixel },
        _children,
        self
      ) => {
        if (state.hidden) return [];
        if (coordinateTransform === undefined && opts.moves !== undefined)
          throw new Error(
            "[gofish] a label given moves on the page was drawn outside a " +
              "coordinate space"
          );
        // A label placed against its mark's drawing is drawn unless its
        // space culled its mark (past a frame, behind a solid): there is
        // nothing there to place it against. A mark that draws nothing of
        // its own (a blank, a hidden mark) still has a place, its center.
        if (
          coordinateTransform !== undefined &&
          opts.at === undefined &&
          culledMark(opts.mark, self.getRenderSession().culled)
        )
          return [];
        const [tx, ty] = displayTranslate(transform);
        const x = intrinsicDims![0];
        const y = intrinsicDims![1];
        const center: [number, number] = [
          tx + x.min! + x.size! / 2,
          ty + y.min! + y.size! / 2,
        ];
        // The box's center, in pixels, and, placed against its mark's
        // drawing, whether it landed inside it.
        const half = halfSize(state.angle);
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
              : labelOnPage(
                  opts,
                  coordinateTransform,
                  center,
                  self,
                  half,
                  toPixel
                );
        const deg = state.angle;
        const { w, h, ascent, pad } = metrics;
        const items: DisplayList.DisplayItem[] = [];
        const backdrop: LabelBackdrop = {
          background:
            opts.background === undefined
              ? undefined
              : (opts.background.fill ?? BACKGROUND.fill),
          halo:
            opts.halo === undefined
              ? undefined
              : (opts.halo.color ?? HALO.color),
        };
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
        // The glyph anchor: the start of the baseline.
        const [gx, gy] = turnPoint([-w / 2, -h / 2 + ascent], deg, [cx, cy]);
        const fill =
          typeof opts.fill === "string"
            ? opts.fill
            : typeof opts.fill === "function"
              ? opts.fill(self, backdrop, inside)
              : self.roleColor(opts.fill);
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
        const item: DisplayList.TextItem = {
          kind: "text",
          x: gx,
          y: gy,
          text,
          fontSize: font.size,
          fontFamily: font.family,
          fontStyle: font.style,
          fontWeight: font.weight,
          textAnchor: "start",
          dominantBaseline: "auto",
          role: roleFor(self.datum),
          datum: self.datum,
          style,
        };
        if (deg) item.rotate = deg;
        items.push(item);
        return items;
      },
    },
    []
  );
  const label = { node, state, metrics, halfSize };
  labelNodes.set(node, { ...label, onPage: opts.moves !== undefined });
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
 * Where the label `self`, laid out with its center at `center`, lands on
 * the page inside the space `space`: against what its mark drew
 * ({@link placeOnPage}), and whether it landed inside that drawing: it did
 * when none of its moves takes it past the mark's outline. The mark has
 * lowered by then: the label layer is a ring whose content, which holds the
 * mark, lowers before its labels.
 */
function labelOnPage(
  { mark, moves }: LabelNodeOptions,
  space: CoordinateTransform,
  center: [number, number],
  self: GoFishNode,
  half: HalfSize,
  toPixel: (p: [number, number]) => [number, number]
): { at: [number, number]; inside: boolean } {
  if (moves === undefined)
    throw new Error(
      "[gofish] a label inside a coordinate space was given no moves"
    );
  // The mark's center, in the frame `center` is in: the label's laid-out
  // box and the mark's are in one frame, so their difference carries over.
  const own = self.dims;
  const m: [number, number] = [
    center[0] - own[0].center! + mark.dims[0].center!,
    center[1] - own[1].center! + mark.dims[1].center!,
  ];
  const contains = itemsContain(drawnBy(mark, self.getRenderSession().drawn!));
  return {
    at: toPixel(
      placeOnPage(
        space,
        m,
        [mark.dims[0].size!, mark.dims[1].size!],
        moves,
        half,
        (p) => contains(toPixel(p))
      )
    ),
    inside: moves.every((move) => !move.outside),
  };
}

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
