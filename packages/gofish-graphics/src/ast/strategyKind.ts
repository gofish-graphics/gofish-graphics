/**
 * Bare strategy kinds (#1133). A kind of a strategy family with no required
 * options is a value as it is, and calling it sets options:
 * `Curve.monotone` is `Curve.monotone()`, `Calendar.month` is
 * `Calendar.month()`, and `Calendar.month({ every: 3 })` sets its step. A
 * kind with a required option stays a call only (`Binning.step(0.5)`). d3 does
 * the same (`d3.timeMonth`, `d3.curveMonotoneX`), and so do SwiftUI's
 * leading-dot values.
 *
 * {@link bareKind} makes such a kind from its factory. The bare kind is the
 * value the factory makes with no arguments, made callable: a function with
 * that value's own keys and prototype, so it reads, spreads, compares and
 * serializes as that value. JSON has no functions, so it also carries the
 * value as `toJSON()` (a Calendar value has its own), so `JSON.stringify`
 * and the shared IR encoder (`Frontend.encodeIR`) write it as that value.
 *
 * Options enter through a few doors, and each replaces a bare kind by its
 * value once, there, at any depth ({@link kindValue},
 * {@link withKindValues}): a chart's options (`chart(data, options)`), a
 * `layer`'s `scales`, an
 * operator's and a mark's options (`createOperator`, `createMark`,
 * `createRelationalMark`), a `.bin(...)` partition (`checkBinStep`), and an
 * axis's `levels` (`levelsFromOption`, which render options reach without
 * passing a chart). `curveName` and `displayFilter` read a bare kind
 * themselves. So no reader of a strategy, the IR encoder included, ever sees
 * a function.
 */

import { Frontend } from "gofish-ir";

/** Marks a bare kind, so {@link kindValue} tells it from a callback. */
const BARE: unique symbol = Symbol("gofish.bareKind");

/** A strategy kind used bare: the value its factory makes with no
 *  arguments, which can also be called like the factory. */
export type BareKind<F extends (opts?: never) => object> = F & ReturnType<F>;

/** Whether the kind `label` (`"Merge.none"`) takes its params as
 *  arguments, as its family declares in gofish-ir's `STRATEGIES`
 *  (`positional`). */
const takesArguments = (label: string): boolean => {
  const [family, name] = label.split(".");
  const kinds = (
    Frontend.STRATEGIES as Record<
      string,
      { kinds: Record<string, { positional?: readonly string[] }> }
    >
  )[family]?.kinds;
  return (kinds?.[name]?.positional?.length ?? 0) > 0;
};

/**
 * The bare kind of a factory whose options are all optional. `label` names
 * the kind in errors (`"Curve.arc"`). A call takes one options object, or
 * nothing; a kind whose family declares its params positional
 * (`Merge.none("overlapping")`) takes them as arguments, and its factory
 * checks them.
 */
export function bareKind<F extends (opts?: never) => object>(
  label: string,
  make: F
): BareKind<F> {
  const value = make();
  const positional = takesArguments(label);
  const kind = ((opts?: unknown) => {
    if (
      !positional &&
      opts !== undefined &&
      (opts === null || typeof opts !== "object" || Array.isArray(opts))
    ) {
      throw new Error(
        `[gofish] ${label}(${typeof opts === "string" ? JSON.stringify(opts) : String(opts)}): ` +
          `expected an options object, as in ${label}({ ... }), or no ` +
          `arguments. ${label} alone is the kind with its defaults.`
      );
    }
    return (make as (opts?: unknown) => object)(opts);
  }) as unknown as BareKind<F>;
  // Its own keys are the value's, and nothing else: a function's own `name`
  // and `length` go.
  delete (kind as { name?: unknown }).name;
  delete (kind as { length?: unknown }).length;
  Object.setPrototypeOf(kind, Object.getPrototypeOf(value));
  Object.defineProperties(kind, Object.getOwnPropertyDescriptors(value));
  if (typeof (kind as { toJSON?: unknown }).toJSON !== "function") {
    Object.defineProperty(kind, "toJSON", { value: () => make() });
  }
  Object.defineProperty(kind, BARE, { value: true });
  return kind;
}

/** The value a strategy option holds: a kind used bare is the value its
 *  call with no arguments makes (`Curve.monotone` is `Curve.monotone()`);
 *  anything else is as it is. */
export const kindValue = <V>(v: V): V =>
  typeof v === "function" && BARE in v ? ((v as () => V)() as V) : v;

/** `opts` with each bare kind in it replaced by its value
 *  ({@link kindValue}), at any depth of its plain objects and arrays
 *  (`axes.x.levels[0]`). Shares every part that holds none, so `opts` comes
 *  back as it is when it holds none. */
export function withKindValues<O>(opts: O): O {
  const v = kindValue(opts);
  if (v !== opts) return v;
  if (Array.isArray(opts)) {
    let out: unknown[] | undefined;
    opts.forEach((item, i) => {
      const next = withKindValues(item);
      if (next !== item) (out ??= opts.slice())[i] = next;
    });
    return (out ?? opts) as O;
  }
  if (!Frontend.isPlainObject(opts)) return opts;
  let out: Record<string, unknown> | undefined;
  for (const [k, item] of Object.entries(opts)) {
    const next = withKindValues(item);
    if (next !== item) (out ??= { ...opts })[k] = next;
  }
  return (out ?? opts) as O;
}

/** The options that were given: an option left `undefined` does not
 *  override a preset (`Overlap.sina({ smoothing: undefined })` keeps the
 *  preset's smoothing). */
export const given = <T extends object>(opts: T): Partial<T> =>
  Object.fromEntries(
    Object.entries(opts).filter(([, v]) => v !== undefined)
  ) as Partial<T>;

/** `value` with each option it leaves unset filled in with the default its
 *  family declares for it (gofish-ir's `STRATEGIES`), so a strategy's
 *  defaults are written once. An option with no declared default stays
 *  unset, so read those from `value` itself. */
export function withDefaults<V extends { kind: string }>(
  family: Frontend.StrategyFamilyName,
  value: V
): Required<V> {
  const kinds = Frontend.STRATEGIES[family].kinds as Record<
    string,
    { params?: Record<string, { default?: unknown }> }
  >;
  const declared = Object.fromEntries(
    Object.entries(kinds[value.kind]?.params ?? {})
      .filter(([, p]) => p.default !== undefined)
      .map(([k, p]) => [k, p.default])
  );
  return { ...declared, ...given(value) } as Required<V>;
}
