// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Labels — /internals/frontend/labels
// </gofish-wiki>

import { Frontend, type DisplayList } from "gofish-ir";
import { GoFishNode } from "../_node";
import { displayTranslate } from "../dims";
import { UNDEFINED } from "../underlyingSpace";
import { boxExtent } from "../extent";
import type { Dimensions } from "../dims";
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
import type { HalfSize } from "./collide";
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
   *  label draws behind its own glyphs. */
  fill: string | ((node: GoFishNode, backdrop: LabelBackdrop) => string);
  /** A fixed rotation in degrees, clockwise on screen. */
  rotate?: number;
  halo?: LabelHalo;
  background?: LabelBackground;
  /** The mark the label describes, as its box in the label's own frame (a
   *  sibling `ref()` stand-in, or a sibling node): inside a coordinate space
   *  the label is placed from the point of the mark nearest it
   *  ({@link placedCenter}), unless the mark places its label itself
   *  (`placeLabel`: an axis tick, which is a segment with a direction, not a
   *  box, places its label past its end, `axes/coordGuides.tsx`). */
  mark: {
    readonly dims: Dimensions;
    /** Where the label's center lands on the page `space` maps into, given
     *  the label's half box. */
    readonly placeLabel?: (
      space: CoordinateTransform,
      half: HalfSize
    ) => [number, number];
  };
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
        // The box's center, in pixels.
        const [cx, cy] = toPixel(
          coordinateTransform === undefined
            ? center
            : opts.mark.placeLabel !== undefined
              ? opts.mark.placeLabel(coordinateTransform, halfSize(state.angle))
              : placedCenter(
                  coordinateTransform,
                  center,
                  self.dims,
                  opts.mark.dims,
                  halfSize(state.angle)
                )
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
          typeof opts.fill === "string" ? opts.fill : opts.fill(self, backdrop);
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
 * Where a label's center lands inside a coordinate space, given `center`,
 * where the layout put it (in the frame the transform reads). The layout
 * places a label in the space's own frame, by its mark's box, and the label
 * reads that placement as an anchor and an offset, per axis. `own` is the
 * label's laid-out box and `target` its mark's, both in that frame (an axis
 * tick label's mark is its tick, see `axes/coordGuides.tsx`):
 *
 * - The anchor is the point of the mark nearest the label's center. On an
 *   axis the mark embeds (as its laid-out box records, a group's included),
 *   that is the center clamped into the mark's extent: an edge for a label
 *   outside it, the center itself for one inside. On an axis the mark does
 *   not embed (a dot's size), it is the mark's center, since the mark is
 *   drawn there at its own size.
 * - The offset is what is left, and it is in pixels: the label's half box,
 *   the half size the mark is drawn at on an axis it does not embed, and
 *   the gap past them.
 *
 * The anchor goes through the transform. Each offset goes in the page
 * direction its axis takes at the anchor (`pageDirection`), with the two
 * half boxes measured again along that direction and the gap kept, so an
 * outset label clears its mark by the same pixels in any space, upright.
 * The label's half box is upright, and so is a mark's that embeds no axis;
 * a mark that embeds an axis is drawn along the space, so its half size on
 * the other axis is measured along the direction that axis takes. Through
 * the identity this is `center` again.
 */
export function placedCenter(
  space: CoordinateTransform,
  center: [number, number],
  own: Dimensions,
  target: Dimensions,
  half: HalfSize
): [number, number] {
  const labelHalf = [half.hx, half.hy];
  // Whether the mark embeds each axis, as its laid-out box records (a
  // group's from its children, `groupEmbeds`), and the half size it is
  // drawn at on an axis it does not embed.
  const embeds = target.map((d) => d.embedded === true);
  const markHalf = target.map((d, k) =>
    embeds[k] ? 0 : Math.abs(d.size ?? 0) / 2
  );
  const anchor: [number, number] = [center[0], center[1]];
  const steps: { axis: 0 | 1; sign: number; gap: number }[] = [];
  for (const k of [0, 1] as const) {
    const c = own[k].center!;
    const { min, max, center: mid } = target[k];
    const [lo, hi] =
      !embeds[k] || min === undefined || max === undefined
        ? [mid!, mid!]
        : [Math.min(min, max), Math.max(min, max)];
    const offset = c - Math.min(Math.max(c, lo), hi);
    anchor[k] -= offset;
    if (offset !== 0)
      steps.push({
        axis: k,
        sign: Math.sign(offset),
        gap: Math.abs(offset) - labelHalf[k] - markHalf[k],
      });
  }
  // A box's half extent along the unit vector `u`, its sides along the
  // directions `e`.
  const along = (h: number[], u: [number, number], e: [number, number][]) =>
    e.reduce((s, ek, k) => s + Math.abs(u[0] * ek[0] + u[1] * ek[1]) * h[k], 0);
  const upright: [number, number][] = [
    [1, 0],
    [0, 1],
  ];
  // A mark that embeds no axis is drawn upright at its own size, as the
  // label is. One that embeds an axis is drawn along the space, so its own
  // size on the other axis lies along the direction that axis takes.
  const markAxes = embeds.some((e) => e)
    ? [
        pageDirection(space, anchor, [1, 0]),
        pageDirection(space, anchor, [0, 1]),
      ]
    : upright;
  const placed: [number, number] = [...space.transform(anchor)];
  for (const { axis, sign, gap } of steps) {
    const u = pageDirection(space, anchor, axis === 0 ? [sign, 0] : [0, sign]);
    const reach =
      gap + along(labelHalf, u, upright) + along(markHalf, u, markAxes);
    placed[0] += u[0] * reach;
    placed[1] += u[1] * reach;
  }
  return placed;
}
