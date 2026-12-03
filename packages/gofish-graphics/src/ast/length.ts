// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Underlying Space — /internals/core/underlying-space
// </gofish-wiki>

// Lengths (#1176 step 6): a size or a gap given as pixels (a number), as a
// percent of the room it is laid out in, or as an `fr` weight, a share of
// the nearest σ-scope.

import * as Pwl from "./solver/pwl";
import { Frontend } from "gofish-ir";

/** The canvas an axis the render gives no size is laid out against: a data
 *  σ is solved in it (`layout` in gofish.tsx), and a percent there is a
 *  percent of it. */
export const DEFAULT_CANVAS_SIZE = 400;

/**
 * A length that is not plain pixels: a percent of a room plus pixels, or an
 * `fr` weight. Its wire form is its own fields: `{ type: "length",
 * percent, px }` or `{ type: "length", fr }`, which Python builds as a dict
 * and the engine reads as it is ({@link isLength}).
 */
export class LengthValue {
  public readonly type = "length" as const;
  constructor(
    /** A percent of the room the length is laid out in. */
    public readonly percent?: number,
    /** Pixels added to the percent (`percent(n).offset(px)`). */
    public readonly px?: number,
    /** A weight: `fr` shares of the σ of the nearest scope. */
    public readonly fr?: number,
    read?: () => Pwl.Value
  ) {
    // Not an own enumerable field, so a percent or fr keeps exactly its
    // wire fields (the IR check walks them).
    if (read !== undefined)
      Object.defineProperty(this, "read", { value: read, enumerable: false });
  }
  /** PROTOTYPE (user-space layouts, stage 2): a length read off children
   *  (`measure` in `layoutProtocol.ts`), as a value in the σ of their
   *  scope, read when the claim walk asks for it. It is written before
   *  the children's claims exist, and its arithmetic stays symbolic. */
  declare readonly read?: () => Pwl.Value;

  /** This length plus another, or plus pixels. Only a measured length
   *  composes this way; a percent takes `offset`. */
  add(other: LengthValue | number): LengthValue {
    return measured(() => Pwl.add(readOf(this), readOf(other)));
  }
  /** This length less another, or less pixels. */
  sub(other: LengthValue | number): LengthValue {
    return measured(() => Pwl.add(readOf(this), Pwl.negate(readOf(other))));
  }
  /** This length times `k`. */
  times(k: number): LengthValue {
    return measured(() => Pwl.scale(k, readOf(this)));
  }
  /** Its pixels: only for a length with no scale in it, read once the
   *  claims exist. A comparison needs pixels, so a decision made on a
   *  length that the scale changes is an error. */
  get pixels(): number {
    const v = readOf(this);
    if (!Pwl.isConstant(v))
      throw new Error(
        "a measured length changes with the scale, so it has no pixels " +
          "before the scale is solved. Compose it with add, sub, times " +
          "and maxLength, and give it to a relation."
      );
    return Pwl.at(v, 0);
  }

  /** This percent plus `px` pixels (CSS `calc(30% + 10px)`). An `fr`
   *  weight takes no offset. */
  offset(px: number): LengthValue {
    if (this.read !== undefined) return this.add(px);
    if (this.fr !== undefined)
      throw new Error(
        `fr(${this.fr}).offset(...): an fr weight takes no offset.`
      );
    if (!Number.isFinite(px))
      throw new Error(
        `percent(...).offset(px): px must be a finite number, got ${px}.`
      );
    return new LengthValue(this.percent, (this.px ?? 0) + px);
  }

  toJSON(): Length {
    if (this.read !== undefined)
      throw new Error(
        "a measured length is read off children inside the engine, so it " +
          "has no wire form."
      );
    return this.fr !== undefined
      ? { type: "length", fr: this.fr }
      : this.px === undefined || this.px === 0
        ? { type: "length", percent: this.percent! }
        : { type: "length", percent: this.percent!, px: this.px };
  }
}

/** A measured length: `read` gives its value in σ once the claims exist. */
export const measured = (read: () => Pwl.Value): LengthValue =>
  new LengthValue(undefined, undefined, undefined, read);

/** The value in σ of a measured length or of pixels. A percent or an `fr`
 *  is a share of the bounds or the scope it is laid out in, so it does not
 *  compose with one. */
const readOf = (v: LengthValue | number): Pwl.Value => {
  if (typeof v === "number") return Pwl.constant(v);
  if (v.read === undefined)
    throw new Error(
      `${printLength(v)} does not compose with a measured length: a percent ` +
        `or an fr is a share of the bounds or the scope it is laid out in.`
    );
  return v.read();
};

/** The larger of lengths, at every scale. */
export const maxLength = (...ls: (LengthValue | number)[]): LengthValue =>
  measured(() => Pwl.envelope(ls.map(readOf)));

/** The wire form of a {@link LengthValue}. */
export type Length = Frontend.LengthIR;

/** The fields of a length of either kind, each read where it is given. */
type LengthFields = { percent?: number; px?: number; fr?: number };

/** `n` percent of the room the length is laid out in. */
export const percent = (n: number): LengthValue => {
  if (!Number.isFinite(n))
    throw new Error(`percent(n): n must be a finite number, got ${n}.`);
  return new LengthValue(n);
};

/** A weight of `n` shares of the nearest scope's room: a category band is
 *  `fr(1)`. */
export const fr = (n: number): LengthValue => {
  if (!(Number.isFinite(n) && n >= 0))
    throw new Error(`fr(n): n must be a finite number, 0 or more, got ${n}.`);
  return new LengthValue(undefined, undefined, n);
};

/** Whether `v` is a length (a {@link LengthValue}, or its wire form). */
export const isLength = (v: unknown): v is Length | LengthValue =>
  typeof v === "object" &&
  v !== null &&
  (v as { type?: unknown }).type === "length";

/** The weight `k` of the length `v` when it is `fr(k)`; undefined for a
 *  percent. */
export const frWeight = (v: Length | LengthValue): number | undefined =>
  (v as LengthFields).fr;

/** Whether the length `v` is an `fr` weight. */
export const isFr = (v: Length | LengthValue): boolean =>
  frWeight(v) !== undefined;

/** `v` as it is written: `percent(30)`, `percent(30).offset(10)`,
 *  `fr(2)`. */
export const printLength = (v: Length | LengthValue): string => {
  if ((v as LengthValue).read !== undefined) return "a measured length";
  const { percent: p, px, fr: k } = v as LengthFields;
  if (k !== undefined) return `fr(${k})`;
  return px === undefined || px === 0
    ? `percent(${p})`
    : `percent(${p}).offset(${px})`;
};

/**
 * The length `v` laid out in `room` (a value in σ: a constant at a scope
 * whose room is known, `kσ` in a band), and the σ of its scope for `fr`:
 * `ρ·room + px` for a percent, `kσ` for an `fr` weight. A number is its
 * pixels.
 */
export const lengthIn = (
  v: number | Length | LengthValue,
  room: () => Pwl.Value
): Pwl.Value => {
  if (typeof v === "number") return Pwl.constant(v);
  const read = (v as LengthValue).read;
  if (read !== undefined) return read();
  const { percent: p, px, fr: k } = v as LengthFields;
  if (k !== undefined) return Pwl.affine(k, 0);
  return Pwl.addConstant(Pwl.scale((p ?? 0) / 100, room()), px ?? 0);
};

/** Whether a field of this declared type takes a length: its type names the
 *  `Length` option type, alone or in a union, a tuple or a list. */
const takesLength = (type: Frontend.FieldType): boolean => {
  switch (type.kind) {
    case "ref":
      return type.name === "Length";
    case "union":
      return type.options.some(takesLength);
    case "tuple":
      return type.items.some(takesLength);
    case "array":
      return takesLength(type.items);
    default:
      return false;
  }
};

/** The length `v` holds, at its top or as an item of a list (a table's
 *  `[x, y]` spacing), if any. */
export const heldLength = (v: unknown): Length | LengthValue | undefined =>
  isLength(v)
    ? v
    : Array.isArray(v)
      ? (v.find(isLength) as Length | LengthValue | undefined)
      : undefined;

/**
 * Check that each option of a construct that holds a length is one its
 * descriptor declares as taking one (`t.ref("Length")` in gofish-ir's
 * descriptor table, the one list of the options that do): a length anywhere
 * else is an error, never dropped. `fields` are the construct's declared
 * fields (`Frontend.acceptedFields`); a construct with none has no wire form,
 * so it is not checked here.
 */
export function checkLengths(
  fields: Readonly<Record<string, { type: Frontend.FieldType }>> | undefined,
  what: string,
  opts: Record<string, unknown> | undefined
): void {
  if (fields === undefined || opts === undefined) return;
  for (const [key, v] of Object.entries(opts)) {
    const len = heldLength(v);
    if (len === undefined) continue;
    if (!Object.hasOwn(fields, key) || !takesLength(fields[key].type))
      rejectLength(`${what}'s ${key}`, len);
  }
}

/** A length where only pixels are accepted, named for its message: `what`
 *  takes no percent or fr. */
export const rejectLength = (what: string, v: unknown): void => {
  if (isLength(v))
    throw new Error(
      `${what} takes pixels, not ${printLength(v)}: a percent or fr ` +
        `length is not accepted there.`
    );
};
