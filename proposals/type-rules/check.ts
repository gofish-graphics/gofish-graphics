/**
 * A prototype of the type rules in `README.md`, small enough to read whole.
 * It reads the serialized form of a GoFish chart (the same JSON Python sends),
 * so it checks real specs. It is a model of the rules, not library code.
 *
 * Keys go down the flow, axis types come up it, and the coordinate system
 * checks what arrives at the top.
 */

// ---- what the data provides
export type Merge = "sum" | "mean" | "constant" | "none" | "per";
export type Value = {
  /** amount: has a real 0 and adds. point: only gaps mean something.
   *  loop: a point that comes around again after `period`. */
  kind: "amount" | "point" | "loop";
  unit: string;
  /** The unit of the gap between two points. */
  gap?: string;
  merge?: Record<string, Merge>;
};
/** names: no neighbors. line: in order. loop: in order, and last meets first. */
export type Key = "names" | "line" | "loop";
export type Table = {
  keys: Record<string, Key>;
  /** Keys whose values pool different numbers of finer cells, e.g. day of the month. */
  uneven?: string[];
  values: Record<string, Value>;
};

// ---- what an axis holds
export type Axis =
  | { is: "blank" }
  /** One length, with no place yet. */
  | { is: "amount"; of: string; value?: Value }
  /** Places on one shared scale. */
  | { is: "positions"; of: string; unit?: string }
  /** One slot for each value of a key, each with an axis of its own. */
  | { is: "slots"; key: string; of: Axis };
export type Type = { x: Axis; y: Axis };
type Dir = "x" | "y";
const other = (d: Dir): Dir => (d === "x" ? "y" : "x");

// ---- what a coordinate system keeps, as measured by coords.ts
export type Keeps = {
  /** Equal amounts are drawn equally long wherever they start. */
  steps: boolean;
  /** Equal amounts are drawn equally long in every slot across. */
  across: boolean;
  /** The end of the axis meets its start. */
  loops: boolean;
  /** What moving along the axis does to the data. */
  moving: "adds" | "multiplies" | "neither";
};
const straight: Keeps = {
  steps: true,
  across: true,
  loops: false,
  moving: "adds",
};
const bent = (moving: Keeps["moving"]): Keeps => ({
  ...straight,
  steps: false,
  moving,
});
export const COORDS: Record<string, { x: Keeps; y: Keeps }> = {
  none: { x: straight, y: straight },
  polar: { x: { ...straight, across: false, loops: true }, y: straight },
  clock: { x: { ...straight, across: false, loops: true }, y: straight },
  wavy: { x: bent("neither"), y: bent("neither") },
  // Proposed in "Where a Scale Transform Runs", not in GoFish.
  log: { x: straight, y: bent("multiplies") },
  sqrt: { x: straight, y: bent("neither") },
};

export type Finding = { level: "error" | "note"; rule: string; text: string };
export type Result = { type: Type; trace: string[]; found: Finding[] };

export const show = (a: Axis): string =>
  a.is === "blank"
    ? "·"
    : a.is === "amount"
      ? `amount(${a.of})`
      : a.is === "positions"
        ? `positions(${a.of})`
        : `slots(${a.key}) of ${show(a.of)}`;
const core = (a: Axis): Axis => (a.is === "slots" ? core(a.of) : a);

type Spec = {
  operators: any[];
  mark: any;
  coord?: string;
  linked?: { closed?: boolean };
};

export function check(spec: Spec, table: Table): Result {
  const found: Finding[] = [];
  const trace: string[] = [];
  const err = (rule: string, text: string) =>
    found.push({ level: "error", rule, text });
  const note = (rule: string, text: string) =>
    found.push({ level: "note", rule, text });
  /** Lengths the drawing asks a reader to compare, per axis. */
  const lengths = { x: false, y: false };

  // Keys go down: each operator takes one, and the mark merges what is left.
  let left = Object.keys(table.keys);
  for (const op of spec.operators) left = left.filter((k) => k !== op.by);

  const column = (c: any): { name: string; fold?: string } | undefined =>
    typeof c === "string"
      ? { name: c }
      : c?.type === "field"
        ? {
            name: c.name,
            fold: c.ops?.find((o: any) =>
              ["sum", "mean", "median"].includes(o.op)
            )?.op,
          }
        : undefined;
  /** A channel's value once the rows of one mark are merged. */
  const read = (c: any): { of: string; value?: Value } | undefined => {
    const col = column(c);
    if (col === undefined) return undefined;
    const v = table.values[col.name];
    if (v === undefined) {
      if (table.keys[col.name] === undefined)
        note(
          "undeclared",
          `\`${col.name}\` has no declared type, so nothing about it is checked.`
        );
      return { of: col.name };
    }
    const summed = left.filter(
      (k) =>
        col.fold === "sum" || (!col.fold && (v.merge?.[k] ?? "sum") === "sum")
    );
    if (summed.length > 0 && v.kind !== "amount")
      err(
        "adds",
        `\`${col.name}\` is a ${v.kind} (${v.unit}): two of them do not add, so a mark cannot sum it along ${summed.join(", ")}.`
      );
    const pooled = left.filter((k) => table.uneven?.includes(k));
    const slotted = spec.operators.find((op) => table.uneven?.includes(op.by));
    if (slotted && !pooled.length && summed.length > 0)
      note(
        "uneven",
        `each ${slotted.by} pools a different number of rows, so their sums are not like for like. Means are.`
      );
    return { of: col.fold ? `${col.fold} of ${col.name}` : col.name, value: v };
  };

  // The mark gives the first axis types.
  const m = spec.mark;
  const markAxis = (d: Dir): Axis => {
    const size = read(d === "x" ? m.w : m.h);
    const at = read(m[d] ?? m[`c${d}`]);
    read(m[`${d}2`]);
    if (size?.value && size.value.kind !== "amount")
      err(
        "length",
        `a length shows how much, from 0. \`${size.of}\` is a ${size.value.kind} (${size.value.unit}) and has no real 0` +
          (size.value.gap
            ? `. The gap between two of them is an amount, in ${size.value.gap}.`
            : ".")
      );
    // A length from 0 is compared with other lengths. An interval is two positions.
    if (size && !at) lengths[d] = true;
    if (at) return { is: "positions", of: at.of, unit: at.value?.unit }; // point + amount = point
    if (size) return { is: "amount", ...size };
    return { is: "blank" };
  };
  let t: Type = { x: markAxis("x"), y: markAxis("y") };
  trace.push(`${m.type}: x ${show(t.x)}, y ${show(t.y)}`);

  /** Several children on one shared scale: amounts get a common 0, and are read
   *  as positions from it. If the data says the amount is the same for all of them
   *  (its merge along the key is `constant`), they still have one amount. */
  const share = (a: Axis, key?: string): Axis =>
    a.is === "amount" && a.value?.merge?.[key ?? ""] !== "constant"
      ? { is: "positions", of: a.of, unit: a.value?.unit }
      : a;

  // Axis types come up, innermost operator first.
  for (const op of [...spec.operators].reverse()) {
    const d: Dir = op.dir ?? "x",
      o = other(d);
    if (op.type === "stack") {
      const a =
        op.size !== undefined
          ? ({ is: "amount", ...(read(op.size) ?? { of: "size" }) } as Axis)
          : t[d];
      if (a.is === "amount") {
        const merge = a.value?.merge?.[op.by] ?? "sum";
        if (a.value && a.value.kind === "amount" && merge !== "sum")
          err(
            "whole",
            `the parts of a stack must add up to a whole. \`${a.of}\` along ${op.by} combines by ${merge === "per" ? "a weighted mean" : merge}, not by a sum.`
          );
        lengths[d] = true;
        t = { ...t, [d]: a, [o]: share(t[o], op.by) } as Type; // amount + amount = amount
      } else {
        err(
          "stack",
          `stack({ by: "${op.by}" }) adds amounts, but on ${d} each part is ` +
            (a.is === "positions"
              ? `${show(a)}: several marks on one scale, whose reach is the largest of them and not a total.`
              : a.is === "blank"
                ? "a fixed size that stands for no data. For parts laid end to end, use spread({ spacing: 0 })."
                : `${show(a)}.`)
        );
        t = { ...t, [o]: share(t[o], op.by) } as Type;
      }
    } else if (op.type === "spread") {
      t = {
        [d]: { is: "slots", key: op.by, of: t[d] },
        [o]: share(t[o], op.by),
      } as Type;
    } else if (op.type === "scatter") {
      const position = (e: Dir): Axis => {
        const v = read(op[e]);
        if (v === undefined) return share(t[e]);
        return { is: "positions", of: v.of, unit: v.value?.unit }; // point + amount = point
      };
      t = { x: position("x"), y: position("y") };
    } else t = { x: share(t.x), y: share(t.y) };
    trace.push(
      `${op.type}(${op.by ?? ""}${op.dir ? `, ${op.dir}` : ""}): x ${show(t.x)}, y ${show(t.y)}`
    );
  }

  // A line says which marks are next to each other.
  if (spec.linked) {
    const by = [...spec.operators]
      .reverse()
      .find((op) => op.by && table.keys[op.by])?.by;
    const k = by && table.keys[by];
    if (k === "names")
      err(
        "neighbors",
        `a line joins neighbors, but ${by} is only names: writing its rows in another order draws another line.`
      );
    if (spec.linked.closed && k === "line")
      err(
        "neighbors",
        `a closed line joins the last ${by} to the first, but ${by} runs in a line and its ends do not meet.`
      );
  }

  // The coordinate system checks what arrives.
  const coord = COORDS[spec.coord ?? "none"];
  for (const d of ["x", "y"] as const) {
    if (!lengths[d]) continue;
    if (!coord[d].steps)
      err(
        "coord",
        coord[d].moving === "multiplies"
          ? `lengths on ${d} are measured from 0, but on a ${spec.coord} axis there is no 0 and equal steps multiply. Dots and intervals are fine.`
          : `lengths on ${d} are compared, but ${spec.coord} draws the same amount at different lengths depending on where it starts.`
      );
    const across = t[other(d)];
    if (!coord[d].across && across.is === "slots")
      note(
        "coord",
        `equal amounts on ${d} are drawn longer farther out: compare them by angle, not by length.`
      );
  }
  for (const d of ["x", "y"] as const) {
    const a = core(t[d]);
    const v =
      a.is === "positions"
        ? Object.values(table.values).find(
            (w) => w.unit === a.unit && w.kind === "loop"
          )
        : undefined;
    if (v && !coord[d].loops)
      note(
        "coord",
        `${a.is === "positions" ? a.of : ""} comes around again, and a straight ${d} axis cuts it: its two ends are the same place.`
      );
  }
  return { type: t, trace, found };
}
