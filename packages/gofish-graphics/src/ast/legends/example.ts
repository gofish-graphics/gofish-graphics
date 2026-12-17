// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Legends — /internals/frontend/legends
// </gofish-wiki>

/**
 * `legend: { example }` (#1322): a chart's guides hung on one example of
 * its own mark, instead of listed beside the plot.
 *
 * ```js
 * chart(catchByLake, {
 *   legend: { example: { where: { lake: "Lake B" }, h: 300 } },
 * }).flow(scatter({ by: "lake", x: "x" })).mark(flower(30));
 * ```
 *
 * The example is the chart drawn again over the rows `where` picks
 * (`ChartBuilder.overExampleRows`): the same flow and mark, made once the
 * plot's scales are fixed and placed in the plot's scope (`guideIn`). With
 * no room it is drawn at the plot's scales; a room stated (`w`, `h`) owns
 * its scales, so its lengths fit the room. Its paints are bound to the
 * plot's color scales either way. Each guide is the same member body the listed block draws,
 * over other rows, and seated on the part of the example its field drives:
 *
 *  - A field that drives a length of a part (`h`, `w`): `Legend.bracket()`
 *    over the part's own value (`bracketNode`), a bracket in the example's
 *    room beside the part, as long as the part, with the guide's title and
 *    the value read.
 *  - A field that drives an area (`area`): the title and the value read
 *    under the part (`captionNode`). TODO(#1322): its bracket. The size an
 *    area reads is fit for the whole render (`fitGlyphs`), and a bracket's
 *    `rect` reads a length, so no bracket can be drawn as long as the
 *    part, and the example cannot draw the area larger than the plot does.
 *  - A field that paints a part (`fill`, `stroke`): its `Legend.swatches()`
 *    or `Legend.ramp()`, beside the example, with a leader from the row of
 *    the example's own value to the part, or from the whole guide when the
 *    example holds several values or the guide has no rows (a ramp).
 *  - A position: nothing; the axis is its guide.
 *
 * A guide's title left out is made from the binding, "channel = field"
 * ("height = count", "fill = species"). The value read is the part's
 * value in three significant digits, compact ("137", "1.27B"), and the
 * name of its measure, as a listed bracket names its amount.
 */
import { breadthFirst, GoFishNode, type ColorUnit } from "../_node";
import { layer as Layer } from "../graphicalOperators/layer";
import { arrow } from "../graphicalOperators/arrow";
import { ref } from "../shapes/ref";
import { Constraint } from "../constraints";
import { NodeOperand, slotOf } from "../constraints/shared";
import {
  getQuantity,
  getValue,
  getValueField,
  getValueFieldType,
  isValue,
} from "../data";
import { copyColumnTypes, type ColumnType } from "../schema";
import { colorNames } from "../scaleScopes";
import { unitKeyNames } from "../measure";
import type { Legend } from "../../families/legend";
import { blockNode, type LegendBlock, type LegendExample } from "./elaborate";
import { Text } from "../shapes/text";
import { DEFAULT_STYLE, DEFAULT_TONE } from "../roles";
import {
  bracketNode,
  captionNode,
  colorMember,
  isLegendMember,
  lengthMember,
  rowName,
  type LegendSlot,
} from "./members";

type Row = Record<string, unknown>;

const GUIDE_GAP = 48; // between the example and the guides beside it
const SEAT_GAP = 6; // between a part and the bracket seated on it
const TITLE_GAP = 10; // between the block's title and the example
// The leader is an `arrow`, thin, straight, with its head at the part.
// TODO(#1322, #521): a leader of its own (no head, ending on the part's
// outline, #975), whose stroke reads the muted tone as the guides' text
// does: an arrow's stroke is a color, not a role, so it is the muted
// tone's default color here and a theme does not reach it.
const LEADER = {
  stroke: "gray",
  strokeWidth: 1,
  bow: 0,
  stretch: 0,
  padStart: 3,
  padEnd: 3,
};

/** A length of a part of the example that a field drives: the part, the
 *  axis it runs along, the value it is drawn from, and whether it is an
 *  area (the length is its square root). */
type LengthPart = {
  field: string;
  node: GoFishNode;
  axis: 0 | 1;
  value: number;
  area: boolean;
  /** The name of the value's measure, as a listed bracket names it. */
  measure: string;
  /** The names its unit answers to as a key of `scales`, nearest first:
   *  its declared unit's name, else its column's, then its measure's. */
  names: string[];
  /** The column the value is read from: an area's, the column under the
   *  root. */
  column: string;
  fieldType: ColumnType | undefined;
};

/** The length a part's own box reads on one axis, when a field drives it
 *  (`ownDims`, a value read off the data). */
function lengthOf(v: unknown): Omit<LengthPart, "node" | "axis"> | undefined {
  if (!isValue(v as any)) return undefined;
  const value = getValue(v as any);
  if (typeof value !== "number") return undefined;
  const q = getQuantity(v as any);
  const field =
    getValueField(v as any) ?? q?.column ?? q?.rootOf?.column ?? undefined;
  if (field === undefined) return undefined;
  const measure = q?.rootOf?.name ?? q?.name ?? field;
  const column = q?.rootOf?.column ?? field;
  return {
    field,
    value,
    area: q?.rootOf !== undefined,
    measure,
    names: [...unitKeyNames((q?.rootOf ?? q)?.unit?.unit, [column]), measure],
    column,
    fieldType: getValueFieldType(v as any),
  };
}

/** The sum of `column` over the rows `node` is drawn from (its own, or
 *  the nearest node's around it), when they hold it. */
function amountIn(node: GoFishNode, column: string): number | undefined {
  let m: GoFishNode | undefined = node;
  while (m !== undefined && m.datum === undefined) m = m.parent;
  const rows = m === undefined ? [] : [m.datum].flat();
  const values = rows.map((r: any) => r?.[column]);
  return values.length > 0 && values.every((v) => typeof v === "number")
    ? values.reduce((a, b) => a + b, 0)
    : undefined;
}

/** Whether `node` is drawn inside a coordinate transform below `top`: its
 *  box is in the coordinate's units, not on the page. */
function insideCoord(node: GoFishNode, top: GoFishNode): boolean {
  for (let m = node.parent; m && m !== top; m = m.parent)
    if (m.type === "coord") return true;
  return false;
}

/** Each field's first length part in the example, outermost first. A part
 *  inside a coordinate transform is not seated: its length is in the
 *  coordinate's units. TODO(#1322). */
function lengthParts(ex: GoFishNode): LengthPart[] {
  const out = new Map<string, LengthPart>();
  for (const n of breadthFirst(ex)) {
    if (n === ex || insideCoord(n, ex)) continue;
    for (const axis of [0, 1] as const) {
      const l = lengthOf(n.ownDims?.[axis]?.size);
      if (l === undefined || out.has(l.field)) continue;
      // An area reads one value on both axes; it is seated once, across.
      // Its box reads the diameter the value is drawn at, so the value is
      // read off the part's rows instead.
      const value = l.area ? amountIn(n, l.column) : l.value;
      if (value === undefined) continue;
      out.set(l.field, { ...l, value, node: n, axis: l.area ? 0 : axis });
    }
  }
  return [...out.values()];
}

/** The part of the example that `unit` paints: the one node it paints, or
 *  the nearest node around all of them, and outside any coordinate
 *  transform (whose parts have no box on the page, #975); the channel it
 *  paints first; and the values it paints with. Undefined when it paints
 *  nothing in the example. */
function paintPart(
  ex: GoFishNode,
  unit: ColorUnit
):
  | { node: GoFishNode; channel: "fill" | "stroke"; values: unknown[] }
  | undefined {
  const names = new Set([...(unit.names ?? []), ...(unit.fields ?? [])]);
  const painted: GoFishNode[] = [];
  const values = new Set<unknown>();
  let channel: "fill" | "stroke" | undefined;
  for (const n of breadthFirst(ex))
    n.paints.forEach((p, i) => {
      if (!isValue(p as any)) return;
      const field = getValueField(p as any);
      const answers =
        (field !== undefined && names.has(field)) ||
        colorNames(p).some((k) => names.has(k));
      if (!answers) return;
      if (!painted.includes(n)) painted.push(n);
      values.add(getValue(p as any));
      channel ??= i === 0 ? "fill" : "stroke";
    });
  if (painted.length === 0) return undefined;
  let node = commonAncestor(painted);
  for (let m: GoFishNode | undefined = node; m && m !== ex; m = m.parent)
    if (m.type === "coord") node = m;
  return { node, channel: channel!, values: [...values] };
}

/** The nearest node that is or holds every one of `nodes`. */
function commonAncestor(nodes: GoFishNode[]): GoFishNode {
  const chain: GoFishNode[] = [];
  for (let m: GoFishNode | undefined = nodes[0]; m; m = m.parent) chain.push(m);
  const holds = (a: GoFishNode, n: GoFishNode) => {
    for (let m: GoFishNode | undefined = n; m; m = m.parent)
      if (m === a) return true;
    return false;
  };
  return chain.find((a) => nodes.every((n) => holds(a, n))) ?? nodes[0];
}

/** The outermost node in `guide` drawn over rows whose `column` holds
 *  `value`: that value's row of a legend. */
function rowOf(
  guide: GoFishNode,
  column: string,
  value: unknown
): GoFishNode | undefined {
  for (const n of breadthFirst(guide)) {
    const rows = Array.isArray(n.datum) ? n.datum : undefined;
    if (rows !== undefined && rows.length > 0)
      if (rows.every((r: Row) => r?.[column] === value)) return n;
  }
  return undefined;
}

const sameValue = (a: unknown, b: unknown): boolean =>
  a === b ||
  (a instanceof Date && b instanceof Date && a.getTime() === b.getTime());

/** The rows of a mark of the plot, as a `where` record: the value of each
 *  field the plot split its rows by on the way down to the mark. */
function keysOf(mark: GoFishNode): Row {
  const row = (Array.isArray(mark.datum) ? mark.datum[0] : mark.datum) as Row;
  const where: Row = {};
  for (let m: GoFishNode | undefined = mark; m; m = m.parent)
    if (typeof m.keyBy === "string" && row !== undefined)
      where[m.keyBy] = row[m.keyBy];
  return where;
}

/**
 * `example: true`: the `where` of the plot's mark whose bound values sit
 * nearest the middle of each field, so no part of it is tiny or huge. A
 * mark is one node the chart's `.mark()` draws, read off a copy of the
 * chart built apart (`ChartBuilder.exampleMarks`). Each field
 * a guide reads gives each mark a place in [0, 1]: a length its value
 * between the smallest and largest any mark draws, a palette its value's
 * place in the scale's order, a gradient its value in the scale's domain;
 * a mark painted with several values of a field gets no place for it. The
 * mark whose places sum nearest the middle wins, the first in the plot's
 * order on a tie. It is written as the values of the fields the chart
 * split by on the way down to it.
 */
function middleWhere(
  marks: readonly GoFishNode[],
  units: readonly ColorUnit[]
): Row {
  if (marks.length === 0) return {};
  const placesOf = (mark: GoFishNode): Map<string, number> => {
    const out = new Map<string, number>();
    for (const n of breadthFirst(mark)) {
      for (const axis of [0, 1] as const) {
        const l = lengthOf(n.ownDims?.[axis]?.size);
        if (l !== undefined && !out.has(l.field)) out.set(l.field, l.value);
      }
    }
    units.forEach((unit, i) => {
      const part = paintPart(mark, unit);
      if (part === undefined || part.values.length !== 1) return;
      const v = part.values[0];
      const key = `paint ${i}`;
      if (unit.color !== undefined) {
        const keys = [...unit.color.keys()];
        out.set(key, keys.indexOf(v));
      } else if (typeof v === "number") out.set(key, v);
    });
    return out;
  };
  const places = marks.map(placesOf);
  const fields = new Set(places.flatMap((p) => [...p.keys()]));
  const span = new Map(
    [...fields].map((f) => {
      const vs = places.map((p) => p.get(f)).filter((v) => v !== undefined);
      return [f, [Math.min(...vs), Math.max(...vs)] as const];
    })
  );
  const score = (p: Map<string, number>) =>
    [...p].reduce((sum, [f, v]) => {
      const [lo, hi] = span.get(f)!;
      return sum + Math.abs(hi > lo ? (v - lo) / (hi - lo) - 0.5 : 0);
    }, 0);
  let best = 0;
  places.forEach((p, i) => {
    if (score(p) < score(places[best])) best = i;
  });
  return keysOf(marks[best]);
}

/** The rows of the chart `owner` that `example` picks: those `where`
 *  matches, or with `true` those of the mark nearest the middle
 *  (`middleWhere`). None is an error. */
async function pickRows(
  owner: GoFishNode,
  example: true | LegendExample,
  units: readonly ColorUnit[]
): Promise<Row[]> {
  const over = owner._chartOver;
  if (over === undefined || !Array.isArray(over.rows))
    throw new Error(
      "[gofish] legend: { example } draws the chart's own mark again over " +
        "some of its rows, so it is an option of a chart over a list of rows."
    );
  const rows = over.rows as Row[];
  const where =
    example === true || example.where === undefined
      ? middleWhere(await over.marks(), units)
      : example.where;
  const picked = rows.filter((r) =>
    Object.entries(where).every(([k, v]) => sameValue(r[k], v))
  );
  if (picked.length === 0)
    throw new Error(
      `[gofish] legend: { example: { where: ${JSON.stringify(where)} } } ` +
        `picks none of the chart's ${rows.length} rows, so there is ` +
        `no example to draw.`
    );
  return copyColumnTypes(picked, rows);
}

const compact = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumSignificantDigits: 3,
});

/** What a field driving a length is called in a title made from the
 *  binding. */
const lengthChannel = (part: LengthPart): string =>
  part.area ? "area" : part.axis === 1 ? "height" : "width";

/** A paint guide of the block: the color scale, what its field's
 *  `scales` entry states, and the node its member draws (bound to the
 *  scale, as the listed block binds it). */
export type PaintGuide = {
  unit: ColorUnit;
  member: Legend | undefined;
  draw: (member: Legend) => Promise<GoFishNode>;
};

/**
 * The example and the guides hung on it, as one node: a layer of the
 * example's room (the example and the brackets on its lengths) and, beside
 * it, a column of the paint guides and every other legend of the block
 * (`listed`), joined to the parts they paint by leaders. `lengthSlot` reads
 * what a length field's `scales` entry states. `top` is the top of the
 * frame the block lays out in, as `legendRing` reads it.
 */
export async function exampleNode(args: {
  owner: GoFishNode;
  example: true | LegendExample;
  paints: readonly PaintGuide[];
  listed: readonly { names: readonly string[]; node: GoFishNode }[];
  lengthSlot: (names: readonly string[]) => LegendSlot | undefined;
  side: LegendBlock["side"];
  top: "start" | "end";
  /** The block's title, drawn above the example. */
  title?: string;
}): Promise<GoFishNode> {
  const { owner, example, paints, top } = args;
  // The guides sit on the far side of the example from the plot.
  const guidesLeft = args.side === "left";
  const rows = await pickRows(
    owner,
    example,
    paints.map((p) => p.unit)
  );
  const ex = await owner._chartOver!.over(rows).resolve();
  const room = example === true ? {} : { w: example.w, h: example.h };

  const painted = paints.map((p) => paintPart(ex, p.unit));
  const holds = (a: GoFishNode, b: GoFishNode) => {
    for (let m: GoFishNode | undefined = b; m; m = m.parent)
      if (m === a) return true;
    return false;
  };

  // The brackets on the example's lengths, in its room.
  const seated: GoFishNode[] = [];
  const seats: ((at: ReturnType<typeof slotOf>) => any[])[] = [];
  const seatedFields = new Set<string>();
  for (const part of lengthParts(ex)) {
    const slot = args.lengthSlot(part.names);
    if (slot === false) continue;
    // TODO(#1322): a node stated as a length's legend, seated on the
    // example. It is listed beside it.
    if (!isLegendMember(slot)) continue;
    const member = lengthMember(slot);
    seatedFields.add(part.field);
    for (const n of part.names) seatedFields.add(n);
    const title =
      member.title === false
        ? undefined
        : (member.title ?? `${lengthChannel(part)} = ${part.field}`);
    const lines = [
      ...(title === undefined ? [] : [title]),
      `${compact.format(part.value)} ${part.measure}`,
    ];
    const p = new NodeOperand(part.node);
    // A bracket beside a part a leader runs to goes on the part's other
    // side, so the leader does not cross it.
    const led = painted.some(
      (q) =>
        q !== undefined &&
        (holds(q.node, part.node) || holds(part.node, q.node))
    );
    const awayFromGuides = led !== guidesLeft;
    // An area's caption sits by it. TODO(#1322): a bracket across it.
    // Its size is read off the glyph fit, which a `rect` cannot measure.
    const guide = part.area
      ? await captionNode(lines)
      : await bracketNode(
          part.axis,
          part.value,
          part.field,
          part.fieldType,
          lines,
          part.axis === 1 && awayFromGuides
        );
    seated.push(guide);
    // Below the part: toward the start of a y that grows upward.
    const below = (g: any) => (top === "end" ? [g, p] : [p, g]);
    seats.push((at) => {
      // An area a leader runs to has its caption on its other side, as a
      // bracket does, and level with it; any other area has it below.
      if (part.area && led)
        return [
          Constraint.distribute(
            { dir: "x", spacing: SEAT_GAP },
            awayFromGuides ? [at(guide), p] : [p, at(guide)]
          ),
          Constraint.align({ y: "middle" }, [p, at(guide)]),
        ];
      if (part.area)
        return [
          Constraint.distribute(
            { dir: "y", spacing: SEAT_GAP },
            below(at(guide))
          ),
          Constraint.align({ x: "middle" }, [p, at(guide)]),
        ];
      // The bracket is moved to the part: a constraint moves a child of
      // the layer it is in, and only measures a node inside one
      // (`NestedOperand`), so the bracket's own box, not its line, is
      // aligned with the part's start. Its caption sits beside its line,
      // within its length, unless the part is shorter than the caption.
      return part.axis === 1
        ? [
            Constraint.distribute(
              { dir: "x", spacing: SEAT_GAP },
              awayFromGuides ? [at(guide), p] : [p, at(guide)]
            ),
            Constraint.align({ y: "start" }, [p, at(guide)]),
          ]
        : [
            Constraint.distribute(
              { dir: "y", spacing: SEAT_GAP },
              below(at(guide))
            ),
            Constraint.align({ x: "start" }, [p, at(guide)]),
          ];
    });
  }
  // A room stated is a chart with a size of its own: it owns its scales,
  // as a chart that states `scales: "independent"` does, so its marks
  // fill it. Its paints are still the plot's: a scale made after the
  // color pass holds no color domain, so they are bound to the scope
  // around it (`bindLatePaints`).
  const sized = room.w !== undefined || room.h !== undefined;
  let roomNode = (await (Layer as any)(
    sized ? { ...room, scales: "independent" } : {},
    [ex, ...seated]
  )) as GoFishNode;
  if (seats.length > 0) {
    const at = slotOf(roomNode);
    await roomNode.INTERNAL_relate(seats.flatMap((s) => s(at)));
  }
  // The block's title, centered above the example.
  if (args.title !== undefined) {
    const title = Text({
      text: args.title,
      font: DEFAULT_STYLE.label,
      fill: DEFAULT_TONE.muted,
    });
    const titled = (await (Layer as any)([title, roomNode])) as GoFishNode;
    const at = slotOf(titled);
    await titled.INTERNAL_relate([
      Constraint.distribute(
        { dir: "y", spacing: TITLE_GAP },
        top === "end" ? [at(roomNode), at(title)] : [at(title), at(roomNode)]
      ),
      Constraint.align({ x: "middle" }, [at(title), at(roomNode)]),
    ]);
    roomNode = titled;
  }

  // The paint guides beside it, each with a leader to its part.
  const guides: GoFishNode[] = [];
  const leaders: { from: GoFishNode; to: GoFishNode }[] = [];
  for (const [i, p] of paints.entries()) {
    const part = painted[i];
    const member = colorMember(p.member, p.unit);
    const column = rowName(p.unit);
    const title =
      member.title ??
      (part !== undefined && column !== undefined
        ? `${part.channel} = ${column}`
        : undefined);
    const guide = await p.draw({
      ...member,
      ...(title !== undefined && { title }),
    });
    guides.push(guide);
    if (part === undefined) continue;
    const row =
      part.values.length === 1 && column !== undefined
        ? rowOf(guide, column, part.values[0])
        : undefined;
    leaders.push({ from: row ?? guide, to: part.node });
  }
  for (const l of args.listed)
    if (!l.names.some((n) => seatedFields.has(n))) guides.push(l.node);
  if (guides.length === 0) return roomNode;
  const column =
    guides.length === 1
      ? guides[0]
      : await blockNode(guides, guidesLeft ? "left" : "right", top);

  const node = (await (Layer as any)({}, [roomNode, column])) as GoFishNode;
  const at = slotOf(node);
  const first = leaders[0];
  // The guides are centered on the first part they lead to. TODO(#1322):
  // on the row the leader starts at, as the prototype draws it. Only a
  // child of the layer moves, and the row is inside the column
  // (`NestedOperand`), so no constraint can move the column by its row.
  await node.INTERNAL_relate([
    Constraint.distribute(
      { dir: "x", spacing: GUIDE_GAP },
      guidesLeft ? [at(column), at(roomNode)] : [at(roomNode), at(column)]
    ),
    first === undefined
      ? Constraint.align({ y: top }, [at(roomNode), at(column)])
      : Constraint.align({ y: "middle" }, [
          new NodeOperand(first.to),
          at(column),
        ]),
    // Each leader is a drawing clause, laid out after the solve, so it
    // reads where the guides and the parts were placed.
    ...(await Promise.all(
      leaders.map(({ from, to }) =>
        (arrow as any)(LEADER, [ref(from), ref(to)])
      )
    )),
  ]);
  return node;
}
