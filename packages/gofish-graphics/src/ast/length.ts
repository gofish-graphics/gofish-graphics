// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Underlying Space — /internals/core/underlying-space
// </gofish-wiki>

// Lengths (#1176 step 6): a size or a gap given as pixels (a number), as a
// percent of the room it is laid out in, or as an `fr` weight, a share of
// the nearest σ-scope. A font size may also be an `em` length, a multiple of
// the base size of the font scale it is read in (#1324).

import * as Pwl from "./solver/pwl";
import { Frontend } from "gofish-ir";

/** The canvas an axis the render gives no size is laid out against: a data
 *  σ is solved in it (`layout` in gofish.tsx), and a percent there is a
 *  percent of it. */
export const DEFAULT_CANVAS_SIZE = 400;

/**
 * A length that is not plain pixels: a percent of a room plus pixels, an
 * `fr` weight, or an `em` multiple of a font scale's base size. Its wire
 * form is its own fields: `{ type: "length", percent, px }`,
 * `{ type: "length", fr }` or `{ type: "length", em }`, which Python builds
 * as a dict and the engine reads as it is ({@link isLength}).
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
    /** A multiple of the base size of the font scale it is read in. */
    public readonly em?: number,
    /** Of a gap: the least it may be ({@link atLeast}). With an `fr`, it
     *  also takes that share of what is left (`Slack.even()`). */
    public readonly least?: number
  ) {}

  /** This percent plus `px` pixels (CSS `calc(30% + 10px)`). An `fr`
   *  weight and an `em` size take no offset. */
  offset(px: number): LengthValue {
    if (this.percent === undefined)
      throw new Error(
        `${printLength(this)}.offset(...): only a percent takes an offset.`
      );
    if (!Number.isFinite(px))
      throw new Error(
        `percent(...).offset(px): px must be a finite number, got ${px}.`
      );
    return new LengthValue(this.percent, (this.px ?? 0) + px);
  }

  toJSON(): Length {
    if (this.least !== undefined) return { type: "length", least: this.least };
    return this.em !== undefined
      ? { type: "length", em: this.em }
      : this.fr !== undefined
        ? { type: "length", fr: this.fr }
        : this.px === undefined || this.px === 0
          ? { type: "length", percent: this.percent! }
          : { type: "length", percent: this.percent!, px: this.px };
  }
}

/** The wire form of a {@link LengthValue}. */
export type Length = Frontend.LengthIR;

/** The fields of a length of either kind, each read where it is given. */
type LengthFields = {
  percent?: number;
  px?: number;
  fr?: number;
  em?: number;
  least?: number;
};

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

/** A font size `k` times the base size of the font scale it is read in
 *  (CSS's `1.2em`): in `Font.styles`, the table's `base` size. It is read
 *  only as a font size there; anywhere else it is an error. */
export const em = (k: number): LengthValue => {
  if (!(Number.isFinite(k) && k > 0))
    throw new Error(`em(k): k must be a finite number above 0, got ${k}.`);
  return new LengthValue(undefined, undefined, undefined, k);
};

/** A loose gap: `n` pixels or more (`spacing: atLeast(6)`). It is `n` pixels
 *  unless the spread shares its leftover room among its gaps
 *  (`slack: Slack.even()`). It is read only as the amount of a spacing. */
export const atLeast = (n: number): LengthValue => {
  if (!(Number.isFinite(n) && n >= 0))
    throw new Error(
      `atLeast(n): n must be a finite number of pixels, 0 or more, got ${n}.`
    );
  return new LengthValue(undefined, undefined, undefined, undefined, n);
};

/** `n` pixels and `k` shares of what is left (`Slack.even()`). */
export const frAtLeast = (k: number, n: number): LengthValue =>
  new LengthValue(undefined, undefined, k, undefined, n);

/** The least size of the length `v` when it is a loose gap. */
export const leastOf = (v: unknown): number | undefined =>
  isLength(v) ? (v as LengthFields).least : undefined;

/** The multiple `k` of the length `v` when it is `em(k)`. */
export const emSize = (v: Length | LengthValue): number | undefined =>
  (v as LengthFields).em;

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
  const { percent: p, px, fr: k, em: e, least } = v as LengthFields;
  if (least !== undefined) return `atLeast(${least})`;
  if (e !== undefined) return `em(${e})`;
  if (k !== undefined) return `fr(${k})`;
  return px === undefined || px === 0
    ? `percent(${p})`
    : `percent(${p}).offset(${px})`;
};

/**
 * The length `v` laid out in `room` (a value in σ: a constant at a scope
 * whose room is known, `kσ` in a band), and the σ of its scope for `fr`:
 * `ρ·room + px` for a percent, `kσ` for an `fr` weight, and `n` pixels for
 * `atLeast(n)`. A number is its pixels.
 */
export const lengthIn = (
  v: number | Length | LengthValue,
  room: () => Pwl.Value
): Pwl.Value => {
  if (typeof v === "number") return Pwl.constant(v);
  rejectEm("this length", v);
  const { percent: p, px, fr: k, least = 0 } = v as LengthFields;
  if (k !== undefined) return Pwl.affine(k, least);
  if (p === undefined) return Pwl.constant(least);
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
    rejectEm(`${what}'s ${key}`, len);
    if (key !== "spacing" && leastOf(len) !== undefined)
      throw new Error(
        `${what}'s ${key} is ${printLength(len)}, which is a loose gap: it ` +
          `goes in a spacing. Here, give pixels, percent(n) or fr(k).`
      );
    if (!Object.hasOwn(fields, key) || !takesLength(fields[key].type))
      rejectLength(`${what}'s ${key}`, len);
  }
}

/** An `em` size where a length is read as a room's share: `em` is a font
 *  size, measured from a font scale's base, and nothing else has one. */
const rejectEm = (what: string, v: Length | LengthValue): void => {
  const e = emSize(v);
  if (e !== undefined)
    throw new Error(
      `${what} is em(${e}). An em length is a font size, k times the base ` +
        `size of the font scale it is read in: write it as a size in ` +
        `Font.styles ({ title: { size: em(${e}) } }). Here, give pixels, ` +
        `percent(n) or fr(k).`
    );
};

/** A length where only pixels are accepted, named for its message: `what`
 *  takes no percent or fr. */
export const rejectLength = (what: string, v: unknown): void => {
  if (isLength(v))
    throw new Error(
      `${what} takes pixels, not ${printLength(v)}: a percent or fr ` +
        `length is not accepted there.`
    );
};
