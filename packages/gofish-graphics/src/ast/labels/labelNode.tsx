// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Labels — /internals/frontend/labels
// </gofish-wiki>

import { Frontend, type DisplayList } from "gofish-ir";
import { GoFishNode } from "../_node";
import type { GoFishAST } from "../_ast";
import { displayTranslate } from "../dims";
import { UNDEFINED } from "../underlyingSpace";
import { boxExtent } from "../extent";
import type { Dimensions } from "../dims";
import { itemsReach } from "../displayList/reach";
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
  fontSize: number;
  fontFamily: string;
  fontWeight?: number | string;
  fontStyle?: string;
  /** The text color, or a function that picks it when the label is lowered
   *  (the auto color reads where the label landed), given the paint the
   *  label draws behind its own glyphs, and, for a label placed on the page
   *  inside a coordinate space ({@link placeOnPage}), whether it landed
   *  inside its mark's drawing. */
  fill:
    | string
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
   *  it, whose drawing a label inside a coordinate space is placed against
   *  ({@link placeOnPage}). */
  mark: {
    readonly dims: Dimensions;
    readonly node: GoFishAST;
  };
  /** How the label sits against its mark inside a coordinate space
   *  ({@link placeOnPage}). Undefined for a label the chooser places, which
   *  is never inside one (`placementOf` in `elaborate.tsx`). */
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
  const { text, fontSize, fontFamily, fontWeight, fontStyle } = opts;
  const dims = estimateTextDimensions(
    text,
    fontSize,
    fontFamily,
    fontStyle,
    fontWeight
  );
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

  const node: GoFishNode = new GoFishNode(
    {
      type: "label",
      color: typeof opts.fill === "string" ? opts.fill : undefined,
      resolveUnderlyingSpace: () => [UNDEFINED, UNDEFINED],
      // A label has a size of its own, known before layout: its box at its
      // base angle, centered on its origin, as `layout` lays it out. So a
      // label a position string seats beside its mark takes room, as a
      // `Text` does (#493).
      resolveExtent: (_ce, _cs, spaces) => {
        const { hx, hy } = halfSize(baseAngle);
        return [boxExtent(spaces[0], hx, hx), boxExtent(spaces[1], hy, hy)];
      },
      // A label is placed, never bent: its box embeds neither axis.
      layout: () => {
        state.angle = baseAngle;
        state.hidden = false;
        const { hx, hy } = halfSize(baseAngle);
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
            : opts.fill(self, backdrop, inside);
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
          fontSize,
          fontFamily,
          fontStyle,
          fontWeight,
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
  return { node, state, metrics, halfSize };
}

/**
 * What `node` drew in this render, as it lowered: its own items, or, for a
 * node that draws only its children (a group), theirs.
 */
function drawnBy(
  node: GoFishAST,
  drawn: WeakMap<GoFishNode, DisplayList.DisplayItem[]>
): DisplayList.DisplayItem[] {
  if (!(node instanceof GoFishNode)) return [];
  return (
    drawn.get(node) ?? node.children.flatMap((child) => drawnBy(child, drawn))
  );
}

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
  const drawn = drawnBy(mark.node, self.getRenderSession().drawn!);
  return {
    at: toPixel(
      placeOnPage(space, m, moves, half, (p, u) =>
        itemsReach(drawn, toPixel(p), u)
      )
    ),
    inside: moves.every((move) => !move.outside),
  };
}

/**
 * Where a label's center lands on the page a coordinate space maps into,
 * placed against what its mark drew there. `m` is the mark's center in the
 * space's frame, and `reach(p, u)` how far the mark's drawing reaches from
 * the page point `p` along the page direction `u`, or undefined when the
 * mark drew nothing (then the mark is the point `p`).
 *
 * The label starts at the mark's center on the page and takes each of its
 * moves. A move's direction in the space becomes the direction it takes on
 * the page at the mark's center (`pageDirection`), and the label goes along
 * it until it clears the mark's drawing by the move's gap (outside), or until
 * its far side is the gap inside the drawing (inside), its own half box
 * measured along that direction. With no moves (a centered label) it sits on
 * the mark's center. Through the identity, a mark that draws its box reaches
 * its box's sides, and this is where the layout seats the label.
 */
export function placeOnPage(
  space: CoordinateTransform,
  m: [number, number],
  moves: readonly LabelMove[],
  half: HalfSize,
  reach: (p: [number, number], u: [number, number]) => number | undefined
): [number, number] {
  const p: [number, number] = [...space.transform(m)];
  const placed: [number, number] = [p[0], p[1]];
  for (const { dir, outside, gap } of moves) {
    const u = pageDirection(space, m, [dir[0], dir[1]]);
    const r = reach(p, u) ?? 0;
    const own = halfAlong(half, u);
    const t = outside ? r + gap + own : r - gap - own;
    placed[0] += u[0] * t;
    placed[1] += u[1] * t;
  }
  return placed;
}
