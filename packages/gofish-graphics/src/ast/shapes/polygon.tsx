import { squareSwatch } from "./rect";
import { getColumnTypes, setColumnTypes } from "../schema";
import { impliedExtents, literalBoxExtents } from "../extent";
import {
  callMark,
  datumOfInput,
  markContext,
  type LayerContext,
} from "../marks/markResult";
import { GoFishNode } from "../_node";
import {
  boxOfDims,
  outlinePaint,
  ringExtent,
  ringOutline,
  ringsEnclosingCircle,
  type StrokeAlign,
} from "../geometry";
import { GoFishAST } from "../_ast";
import { Size, type AxisScope } from "../dims";
import { pointOf } from "../coordinateTransforms/coordinateMap";
import { UNDEFINED, UnderlyingSpace, CONTINUOUS } from "../underlyingSpace";
import { createMark } from "../withGoFish";
import { nameableMark, type NameableMark } from "../marks/createOperator";
import { layer as Layer } from "../graphicalOperators/layer";
import { getValue, isValue, MaybeValue, value } from "../data";
import { posFn } from "../domain";
import { interval } from "../../util/interval";
import { shapeColor, resolvePaint, type PaintValue } from "../paint";
import type { DisplayList } from "gofish-ir";
import { lowerStyle, ringItem } from "../displayList/lowerHelpers";
import { withWire } from "../wire";
import { MARK_CHANNELS } from "../markChannels.generated";
import { DEFAULT_TONE } from "../roles";

export type Ring = [number, number][];

export type PolygonProps = {
  fill?: PaintValue;
  stroke?: PaintValue;
  strokeWidth?: number;
  /** Where the pen draws: inside the shape's edge (the default), so the shape
   *  is drawn at its own size, or centered on it. */
  strokeAlign?: StrokeAlign;
  opacity?: number;
  /**
   * The ring's vertices. Two readings, told apart the way every other channel
   * tells them apart — by the `Value` wrapper:
   *   - a plain array is in LOCAL coordinates (pixels), placed by the parent;
   *   - a `value([...])` (what a field-bound `points` produces) is in DATA
   *     coordinates, so the vertices go through the axis position scales and the
   *     polygon places itself, exactly as a data-positioned `rect` does. A
   *     vertex is `[x, y]`, or, under a space whose coordinates are not
   *     each an axis (ternary), `[a, b, c]` in those coordinates
   *     ({@link ringInScope}).
   */
  points: MaybeValue<Ring>;
};

/**
 * A closed polygon.
 *
 * With literal points it is a local-coordinate shape (in the axis order of the
 * polygon's own frame: pixels, y down) whose bounding box comes from the points and whose placement comes from the parent
 * constraint system. With data-bound points (a `value(ring)`) it is a
 * data-positioned mark: it declares a POSITION space per axis spanning the
 * ring's extent, maps its vertices through the axis scales, and self-places at
 * its own low corner — which is how a country outline lands in the right place
 * under a `geo` coordinate space.
 */
export const Polygon = ({
  fill = DEFAULT_TONE.ink,
  stroke = fill,
  strokeWidth = 0,
  strokeAlign = "inside",
  opacity = 1,
  points,
}: PolygonProps) => {
  const dataBound = isValue(points);
  let ring: Ring = dataBound ? (getValue(points) as Ring) : (points as Ring);

  // Without an explicit guard an empty ring's extent is (Infinity, -Infinity),
  // producing a bbox with size: -Infinity that silently corrupts downstream
  // layout. Three points is the closed-polygon floor.
  if (ring.length < 3) {
    throw new Error(`polygon requires at least 3 points, got ${ring.length}`);
  }
  // A literal ring's extent. A data-bound ring's is read once the space it
  // is written in is known (it may be in a ternary space's three
  // coordinates, `ringInScope`).
  const literalExtent = dataBound ? undefined : ringExtent(ring);

  // The vertices in LOCAL coordinates, in the polygon's own axis order, as
  // `layout` resolved them: the literal points, or — when data-bound — the
  // scaled points minus the node's own translate. `lower` and `geometry` read
  // this, in pixels (y times the polygon's direction), so they emit exactly
  // what layout measured.
  const localRef: { current: Ring } = { current: ring };

  // How it paints its outline, read once.
  const paint = outlinePaint({ fill, stroke, strokeWidth, strokeAlign });
  const node: GoFishNode = new GoFishNode(
    {
      type: "polygon",
      drawnThrough: true,
      // Labeled by its outline: inside it when filled, around it when not.
      labelPlacement: "outline",
      color: shapeColor(fill, stroke),
      paints: [fill, stroke],
      strokeOverhang: paint.reach,
      resolveUnderlyingSpace: (
        _children: Size<UnderlyingSpace>[],
        _childNodes: readonly GoFishAST[]
      ): Size<UnderlyingSpace> => {
        if (!dataBound) return [UNDEFINED, UNDEFINED];
        const { minX, maxX, minY, maxY } = ringExtent(ring);
        return [
          CONTINUOUS(interval(minX, maxX), "pinned"),
          CONTINUOUS(interval(minY, maxY), "pinned"),
        ];
      },
      // A literal ring is a shape of known size, as a literal rect is: its
      // box is the ring's extent, where its own coordinates put it, and it
      // claims that box (#493), so whatever composes it leaves it room and a
      // space that lands on it (`Coord.envelope(ref(...))`) has its box to
      // read. A data-bound ring's size comes from the scales it is drawn
      // through, so it claims what its space implies.
      resolveExtent: (_ce, _cs, spaces) => {
        if (dataBound) return impliedExtents(spaces);
        const { minX, maxX, minY, maxY } = literalExtent!;
        return literalBoxExtents(
          spaces,
          [
            { min: minX, max: maxX },
            { min: minY, max: maxY },
          ],
          undefined
        );
      },
      // Its outline is drawn through the space, so its box embeds both axes.
      layout: (_size, scales) => {
        if (!dataBound) {
          const { minX, maxX, minY, maxY } = literalExtent!;
          return {
            intrinsicDims: [
              { min: minX, size: maxX - minX, embedded: true },
              { min: minY, size: maxY - minY, embedded: true },
            ],
            // translate is set by the parent's constraint placement.
            transform: { translate: [undefined, undefined] },
          };
        }
        // Data-bound: the axis maps take degrees (or whatever the data's units
        // are) to the enclosing scope's coordinates. Absent a map the data IS
        // the coordinate, which is the identity — the same fallback a
        // data-positioned rect takes.
        const mapX = posFn(scales?.[0]?.map) ?? ((d: number) => d);
        const mapY = posFn(scales?.[1]?.map) ?? ((d: number) => d);
        // One array for the whole mapping: scale in place, take the extent, then
        // rebase the same points onto the node's own low corner.
        const mapped: Ring = new Array(ring.length);
        for (let i = 0; i < ring.length; i++) {
          mapped[i] = [mapX(ring[i][0]), mapY(ring[i][1])];
        }
        const { minX: tx, maxX: hiX, minY: ty, maxY: hiY } = ringExtent(mapped);
        for (const p of mapped) {
          p[0] -= tx;
          p[1] -= ty;
        }
        localRef.current = mapped;
        return {
          intrinsicDims: [
            { min: 0, size: hiX - tx, embedded: true },
            { min: 0, size: hiY - ty, embedded: true },
          ],
          transform: { translate: [tx, ty] },
        };
      },
      // IR lowering: a local point in axis order maps to its pixel through
      // the node's `local` map. Under a nonlinear coordinate space the edges are
      // adaptively resampled so a straight edge in data space draws as the
      // curve the projection makes of it — a country outline, not its
      // vertices joined.
      lower: (
        { pageBox, coordinateTransform, toPixel, local },
        _children,
        node
      ): DisplayList.DisplayItem[] => {
        const resolvedFill = resolvePaint(fill, node, pageBox);
        const resolvedStroke =
          resolvePaint(stroke, node, pageBox) ?? resolvedFill ?? "black";
        return [
          ringItem(
            localRef.current.map((p) => local(p)),
            coordinateTransform,
            toPixel,
            node.datum,
            lowerStyle({
              fill: resolvedFill,
              stroke: resolvedStroke,
              strokeWidth: strokeWidth ?? 0,
              strokeAlign,
              opacity,
            })
          ),
        ];
      },
      // The smallest circle through the ring's vertices (Welzl, via d3's
      // `packEnclose` over zero-radius circles), in the local frame `layout`
      // resolved the ring into. Its outline is the ring.
      geometry: ({ intrinsicDims }, _children, node) => ({
        box: boxOfDims(intrinsicDims, node.type),
        outline: () => [
          ringOutline(localRef.current, node.yFrame.direction, paint),
        ],
        enclosingCircle: () =>
          ringsEnclosingCircle([localRef.current], node.yFrame.direction),
      }),
    },
    []
  );
  // A data-bound ring's vertices are in the coordinates of the space the
  // polygon is in, known once the axis names are resolved.
  if (dataBound)
    node._elaborateInAxisScope = (outer) => {
      ring = ringInScope(ring, outer);
    };
  node.swatch = {
    draw: squareSwatch,
    style: { fill, stroke, strokeWidth, strokeAlign, opacity },
  };
  return node;
};

/**
 * A data ring's vertices on the box's axes. Under a space whose coordinates
 * are not each an axis (ternary), a vertex of three numbers is a point in
 * those coordinates, placed by the space's map (`pointOf`) as a scatter's
 * point is; a vertex of two is on the box's axes, `x` and `y`, in every
 * space.
 */
const ringInScope = (ring: Ring, scope: AxisScope): Ring =>
  ring.every((vertex) => (vertex as number[]).length === 2)
    ? ring
    : ring.map((vertex) => {
        const v = vertex as number[];
        if (v.length === 2) return vertex;
        if (scope.point === undefined || v.length !== scope.point.names.length)
          throw new Error(
            `polygon: a vertex of ${v.length} numbers, [${v.join(", ")}], but ` +
              `a vertex here is [x, y]` +
              (scope.point === undefined
                ? "."
                : ` or [${scope.point.names.join(", ")}].`)
          );
        return pointOf(scope.point.map, v, "polygon") as [number, number];
      });

/** `fill`/`stroke` are color channels, as on `rect`: a field name (or
 *  `field(...)`) reads the row's value and goes through the chart's color
 *  scale; any other string is a literal color. */
const basePolygon = createMark(Polygon, MARK_CHANNELS.polygon, "polygon");

export type PolygonMarkProps = Omit<
  Parameters<typeof basePolygon>[0],
  "points"
> & {
  /** A literal ring, or the name of a field holding one ring per row. */
  points: Ring | string;
};

/**
 * `polygon` — a closed ring, either literal or field-bound.
 *
 * `points: [[x, y], …]` is the local-coordinate shape. `points: "ring"` reads
 * the ring off each row of the mark's data, so one row is one ring and a whole
 * basemap is `chart(world110m).mark(polygon({ points: "ring" }))`. Field-bound
 * rings are data positions: they go through the axis scales and, under a `geo`
 * space, land at their own longitude and latitude.
 */
export const polygon = (opts: PolygonMarkProps): NameableMark<any> => {
  if (typeof opts.points !== "string") {
    return basePolygon(opts as any);
  }
  const field = opts.points;
  const mark = async (
    rows: any[],
    _key?: string | number,
    given?: LayerContext
  ) => {
    const layerContext = markContext(given);
    const types = getColumnTypes(rows);
    const nodes = await Promise.all(
      rows.map(async (row) => {
        const ring = row?.[field];
        // Validates the ring COLUMN's value type (a field-bound `points`
        // column holds coordinate arrays), not the shape of the data.
        if (!Array.isArray(ring)) {
          throw new Error(
            `polygon({ points: "${field}" }): row has no array in field ` +
              `"${field}" — a field-bound \`points\` reads one ring per row.`
          );
        }
        // Each row is one ordinary `polygon` mark over that row's one-row
        // group `[row]`, tagged with the column types like a split leaf: the
        // mark factory resolves `fill`/`stroke` against
        // the row exactly as it does for a literal ring (and as `rect` does),
        // and the `value(...)` ring passes through as the data-bound reading.
        const node = (await callMark(
          basePolygon({ ...opts, points: value(ring as Ring) } as any),
          types ? setColumnTypes([row], types) : [row],
          undefined,
          layerContext
        )) as GoFishNode;
        node.name("");
        return node;
      })
    );
    if (nodes.length === 1) return nodes[0];
    const group = (await Layer({}, nodes)) as GoFishNode;
    group.datum = datumOfInput(rows);
    return group;
  };
  const result = nameableMark(mark);
  withWire(result, { type: "polygon", opts });
  return result;
};
