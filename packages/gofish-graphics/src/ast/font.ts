// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Color Scale Resolution — /internals/layout/color-scales
// </gofish-wiki>

/**
 * Fonts (#1324, #1396): how a `font` option and a `scales` entry's `font`
 * range are read. A font goes through a scale as a color does: a value of
 * a unit (`TextStyle("title")`) or a value read from a column
 * (`font: "depth"`) is drawn with the font the range around its mark gives
 * it, found by the same walk (`GoFishNode.font`). This module holds the
 * part that is only about fonts: reading a value through the font ranges
 * stated for it, and filling a font in field by field.
 */
import type { Font, FontSpec, StylesFont } from "../families/font";
import { emSize, isLength, printLength, type Length } from "./length";
import type { LengthValue } from "./length";

/** A font every field of which is known, as a text is measured and drawn
 *  with it. */
export type ResolvedFont = {
  size: number;
  family: string;
  weight?: number | string;
  style?: string;
};

/** A font some fields of which may still be unknown. */
export type PartialFont = Partial<ResolvedFont>;

/** `font` as a CSS `font` value, which is how a canvas takes one. */
export const cssFont = ({ size, family, weight, style }: ResolvedFont) =>
  `${style ? `${style} ` : ""}${
    weight !== undefined ? `${weight} ` : ""
  }${size}px ${family}`;

/** The keys of a font, in the order a message lists them. */
const FONT_KEYS = ["size", "family", "weight", "style"] as const;

/** The options `text` and `.label()` had before `font` (#1324), each with
 *  the key of `font` that replaces it. */
const REMOVED_FONT_OPTIONS = {
  fontSize: "size",
  fontFamily: "family",
  fontWeight: "weight",
  fontStyle: "style",
} as const;

/** Throw, with the new spelling, when `opts` (the options of `what`) holds
 *  one of the font options `font` replaced. */
export const rejectRemovedFontOptions = (
  opts: Record<string, unknown> | undefined,
  what: string
): void => {
  if (opts === undefined || opts === null) return;
  for (const [old, key] of Object.entries(REMOVED_FONT_OPTIONS))
    if (old in opts && opts[old] !== undefined)
      throw new Error(
        `${what}: ${old} is gone. A font is one option: write ` +
          `font: { ${key}: ${JSON.stringify(opts[old])} }, or name a text ` +
          `style, font: TextStyle("title").`
      );
};

/** `b`'s fields over `a`'s: a field `b` leaves out is `a`'s. */
export const fillFont = <T extends PartialFont>(
  a: T,
  b: PartialFont | undefined
): T => {
  const out: PartialFont = { ...a };
  for (const k of FONT_KEYS)
    if (b?.[k] !== undefined) (out as Record<string, unknown>)[k] = b[k];
  return out as T;
};

/** Whether `v` is a literal font, a plain record of font fields. */
export const isFontSpec = (v: unknown): v is FontSpec =>
  typeof v === "object" &&
  v !== null &&
  !Array.isArray(v) &&
  Object.getPrototypeOf(v) === Object.prototype &&
  (v as { type?: unknown }).type === undefined;

/** Check a literal font's keys, so a misspelled one is not dropped. */
const checkFontKeys = (spec: FontSpec, what: string): void => {
  for (const key of Object.keys(spec))
    if (!(FONT_KEYS as readonly string[]).includes(key))
      throw new Error(
        `${what} has the key "${key}". A font takes ` +
          `${FONT_KEYS.map((k) => `"${k}"`).join(", ")}.`
      );
};

/** A literal font written on a mark or a label: its size must be pixels,
 *  since there is no table whose base an `em` would be measured from. */
export const literalFont = (spec: FontSpec, what: string): PartialFont => {
  checkFontKeys(spec, what);
  const { size, ...rest } = spec;
  if (size !== undefined && typeof size !== "number") {
    const e = isLength(size) ? emSize(size) : undefined;
    throw new Error(
      `${what}.size is ${isLength(size) ? printLength(size) : JSON.stringify(size)}. ` +
        (e !== undefined
          ? `An em size is measured from the base size of the font scale ` +
            `it is written in, and a font on a mark is in none: give ` +
            `pixels, or name a style whose size is in em ` +
            `(font: TextStyle("title")).`
          : `A size is a number of pixels.`)
    );
  }
  return size === undefined ? rest : { ...rest, size };
};

/** The pixels of a size written in a `Font.styles` table whose base is
 *  `base` pixels: a number as it is, `em(k)` as `k · base`. */
const sizeIn = (
  size: number | Length | LengthValue,
  base: number | undefined,
  at: string
): number => {
  if (typeof size === "number") return size;
  const k = emSize(size);
  if (k === undefined)
    throw new Error(
      `${at} is ${printLength(size)}. A font size is pixels, or em(k) in ` +
        `a Font.styles table.`
    );
  if (base === undefined)
    throw new Error(
      `${at} is em(${k}), and no Font.styles around it gives its base a ` +
        `size in pixels to measure it from: state base: { size } there.`
    );
  return k * base;
};

/** The tables of a run of `Font.styles` ranges, nearest first, merged into
 *  one: each style, `base` included, field by field, a nearer table's
 *  fields over an outer one's. */
const mergeStyles = (run: readonly StylesFont[]): Record<string, FontSpec> => {
  const merged: Record<string, FontSpec> = {};
  for (const range of [...run].reverse())
    for (const [name, spec] of Object.entries(range.styles)) {
      checkFontKeys(spec, `Font.styles: ${name}`);
      merged[name] = { ...merged[name], ...definedFields(spec) };
    }
  return merged;
};

const definedFields = (spec: FontSpec): FontSpec =>
  Object.fromEntries(
    Object.entries(spec).filter(([, v]) => v !== undefined)
  ) as FontSpec;

/**
 * The font `value` (one of `levels`, when its unit declares levels) is
 * drawn in under `ranges`, the font ranges stated for its unit, nearest
 * first. A run of `Font.styles` is read as one table, merged field by
 * field, nearer over outer, so a table that states only `base`, or only
 * some styles, inherits the rest from the tables around it; `em` sizes are
 * measured from the merged base. A value the table has no entry for is
 * drawn in its base. A `Font.modular` gives a size only: the value 0, or
 * the first level, at `size`, each step after it `ratio` times the step
 * before, never below `min`. What a range leaves out comes from the ranges
 * around it. Fields no range gives stay unknown.
 */
export const fontThrough = (
  value: unknown,
  levels: readonly unknown[],
  ranges: readonly Font[]
): PartialFont => {
  if (ranges.length === 0) return {};
  const [nearest] = ranges;
  if (nearest.kind === "modular") {
    const step =
      typeof value === "number" && levels.length === 0
        ? value
        : levels.indexOf(value);
    if (!(typeof step === "number" && Number.isFinite(step) && step >= 0))
      throw new Error(
        `Font.modular reads a number of 0 or more, or a value of a unit ` +
          `with levels, and was given ${JSON.stringify(value)}.`
      );
    const size = Math.max(
      nearest.min ?? 0,
      nearest.size * nearest.ratio ** step
    );
    return { ...fontThrough(value, levels, ranges.slice(1)), size };
  }
  let n = 0;
  while (n < ranges.length && ranges[n].kind === "styles") n++;
  const table = mergeStyles(ranges.slice(0, n) as StylesFont[]);
  const base = table.base ?? {};
  const baseSize =
    base.size === undefined
      ? undefined
      : sizeIn(base.size, undefined, "Font.styles: base.size");
  const name = String(value);
  const own = name === "base" ? {} : (table[name] ?? {});
  const spec = { ...base, ...definedFields(own) };
  const font: PartialFont = {
    ...(spec.family === undefined ? {} : { family: spec.family }),
    ...(spec.weight === undefined ? {} : { weight: spec.weight }),
    ...(spec.style === undefined ? {} : { style: spec.style }),
    ...(spec.size === undefined
      ? {}
      : { size: sizeIn(spec.size, baseSize, `Font.styles: ${name}.size`) }),
  };
  return fillFont(fontThrough(value, levels, ranges.slice(n)), font);
};

/** `font` with every field known, or an error naming the first that is
 *  not. */
export const completeFont = (font: PartialFont, what: string): ResolvedFont => {
  if (font.size === undefined || font.family === undefined)
    throw new Error(
      `${what}: no font around it gives a ${font.size === undefined ? "size" : "family"}. ` +
        `A scales entry's textStyle: { font: Font.styles({ base: { size, family } }) } gives both.`
    );
  return font as ResolvedFont;
};
