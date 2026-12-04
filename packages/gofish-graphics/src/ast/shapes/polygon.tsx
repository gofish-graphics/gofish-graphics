import { getColumnTypes, setColumnTypes } from "../schema";
import {
  callMark,
  datumOfInput,
  markContext,
  type LayerContext,
} from "../marks/markResult";
import { GoFishNode, outlineOverhang } from "../_node";
import {
  boxOfDims,
  outlinePaint,
  ringExtent,
  ringOutline,
  ringsEnclosingCircle,
} from "../geometry";
import { GoFishAST } from "../_ast";
import { Size } from "../dims";
import { UNDEFINED, UnderlyingSpace, CONTINUOUS } from "../underlyingSpace";
import { createMark } from "../withGoFish";
import { nameableMark, type NameableMark } from "../marks/createFlowOperator";
import { layer as Layer } from "../graphicalOperators/layer";
import { getValue, isValue, MaybeValue, value } from "../data";
import { posFn } from "../domain";
import { interval } from "../../util/interval";
import { resolveColorChannel } from "../../color";
import type { DisplayList } from "gofish-ir";
import { lowerStyle, ringItem } from "../displayList/lowerHelpers";
import { withWire } from "../wire";
import { MARK_CHANNELS } from "../markChannels.generated";
import { connect as Connect } from "../graphicalOperators/connect";
import { createRelationalMark, type RelationalMark } from "../marks/chart";

export type Ring = [number, number][];

export type PolygonProps = {
  fill?: MaybeValue<string>;
  stroke?: MaybeValue<string>;
  strokeWidth?: number;
  opacity?: number;
  /**
   * The ring's vertices. Two readings, told apart the way every other channel
   * tells them apart — by the `Value` wrapper:
   *   - a plain array is in LOCAL coordinates (pixels), placed by the parent;
   *   - a `value([...])` (what a field-bound `points` produces) is in DATA
   *     coordinates, so the vertices go through the axis position scales and the
   *     polygon places itself, exactly as a data-positioned `rect` does.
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
  fill = "black",
  stroke = fill,
  strokeWidth = 0,
  opacity = 1,
  points,
}: PolygonProps) => {
  const dataBound = isValue(points);
  const ring: Ring = dataBound ? (getValue(points) as Ring) : (points as Ring);

  // Without an explicit guard an empty ring's extent is (Infinity, -Infinity),
  // producing a bbox with size: -Infinity that silently corrupts downstream
  // layout. Three points is the closed-polygon floor.
  if (ring.length < 3) {
    throw new Error(`polygon requires at least 3 points, got ${ring.length}`);
  }
  const { minX, maxX, minY, maxY } = ringExtent(ring);

  // The vertices in LOCAL coordinates, in the polygon's own axis order, as
  // `layout` resolved them: the literal points, or — when data-bound — the
  // scaled points minus the node's own translate. `lower` and `geometry` read
  // this, in pixels (y times the polygon's direction), so they emit exactly
  // what layout measured.
  const localRef: { current: Ring } = { current: ring };

  // How it paints its outline, read once.
  const paint = outlinePaint({ fill, stroke, strokeWidth });
  return new GoFishNode(
    {
      type: "polygon",
      // Labeled by its outline: inside it when filled, around it when not.
      labelPlacement: "outline",
      // Used to seed the unit color scale. Prefer whichever channel is
      // data-driven — the same rule `rect` follows.
      color: isValue(fill) ? fill : stroke,
      strokeOverhang: outlineOverhang(stroke, strokeWidth),
      resolveUnderlyingSpace: (
        _children: Size<UnderlyingSpace>[],
        _childNodes: readonly GoFishAST[]
      ): Size<UnderlyingSpace> =>
        dataBound
          ? [
              CONTINUOUS(interval(minX, maxX), "pinned"),
              CONTINUOUS(interval(minY, maxY), "pinned"),
            ]
          : [UNDEFINED, UNDEFINED],
      layout: (_size, scales) => {
        if (!dataBound) {
          return {
            intrinsicDims: [
              { min: minX, size: maxX - minX },
              { min: minY, size: maxY - minY },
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
            { min: 0, size: hiX - tx },
            { min: 0, size: hiY - ty },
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
        { coordinateTransform, toPixel, local },
        _children,
        node
      ): DisplayList.DisplayItem[] => {
        const unitScale = node.getRenderSession().scaleContext?.unit;
        const resolvedFill = resolveColorChannel(fill, unitScale);
        const resolvedStroke =
          resolveColorChannel(stroke, unitScale) ?? resolvedFill ?? "black";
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
};

/** `fill`/`stroke` are color channels, as on `rect`: a field name (or
 *  `field(...)`) reads the row's value and goes through the chart's color
 *  scale; any other string is a literal color. */
const basePolygon = createMark(Polygon, MARK_CHANNELS.polygon, "polygon");

export type PolygonMarkProps = Omit<
  Parameters<typeof basePolygon>[0],
  "points"
> & {
  /** A literal ring, or the name of a field holding one ring per row.
   *  Omitted, the ring runs through the centers of the marks the polygon is
   *  applied to. */
  points?: Ring | string;
};

/** The options of `polygon` over marks: its paint. */
type PolygonRingOptions = Omit<PolygonMarkProps, "points">;

// `polygon` over marks: the closed ring through the centers of the marks,
// a ring-mode connector. It reads its operands as `line` does (connect.tsx).
const polygonRing = createRelationalMark<PolygonRingOptions>(
  "polygon",
  (o, children) =>
    Connect(
      {
        mode: "ring",
        fill: o.fill as MaybeValue<string> | undefined,
        stroke: o.stroke as MaybeValue<string> | undefined,
        strokeWidth: o.strokeWidth as number | undefined,
        opacity: o.opacity as number | undefined,
      },
      children
    )
);

/**
 * `polygon` — a closed ring: literal, field-bound, or through marks.
 *
 * `points: [[x, y], …]` is the local-coordinate shape. `points: "ring"` reads
 * the ring off each row of the mark's data, so one row is one ring and a whole
 * basemap is `chart(world110m).mark(polygon({ points: "ring" }))`. Field-bound
 * rings are data positions: they go through the axis scales and, under a `geo`
 * space, land at their own longitude and latitude.
 *
 * With no `points`, the ring runs through the centers of marks another flow
 * placed, in order, with straight edges, the last back to the first: over a
 * ref bag, `chart(selectAll("pts")).mark(polygon())`, or over explicit
 * children, `polygon({}, [a, b, c])`. It reads the marks as `line` does.
 */
export function polygon(
  opts: PolygonMarkProps & { points: Ring | string }
): NameableMark<any>;
export function polygon(
  opts: PolygonRingOptions | undefined,
  children: GoFishAST[]
): GoFishNode;
export function polygon(opts?: PolygonRingOptions): RelationalMark;
export function polygon(
  opts?: PolygonMarkProps,
  children?: GoFishAST[]
): NameableMark<any> | RelationalMark | GoFishNode {
  if (opts?.points === undefined)
    return children === undefined
      ? polygonRing(opts)
      : polygonRing(opts, children);
  if (children !== undefined)
    throw new Error(
      "[gofish] polygon({ points }, children): `points` gives the ring, and " +
        "the children give it too, as the ring through their centers. Pass " +
        "one: drop `points` to draw the ring through the children."
    );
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
}
