// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * The values `firstFit([a, b])` and `bestFit([a, b])` as they are written in a
 * spec. How a render settles them is in `firstFit.ts`.
 */

import { Frontend } from "gofish-ir";
import type { SplitBy } from "../datumProjection";

/** How a choice is settled: by the first alternative that fits, or by the
 *  one that costs the least. */
export type ChoiceKind = "firstFit" | "bestFit";

/** What makes the decisions of a choice: `by` a column, or a function of the
 *  row, one for each group. */
export type ChoiceOptions = {
  by?: SplitBy;
};

/** A choice among `alternatives`, in order of preference. */
export class Choice<T> {
  constructor(
    readonly kind: ChoiceKind,
    readonly alternatives: readonly T[],
    readonly by?: ChoiceOptions["by"]
  ) {
    if (alternatives.length === 0)
      throw new Error(`[gofish] ${kind}: give it at least one alternative.`);
  }

  /** The same choice with `f` applied to each alternative: a check or a
   *  normalization a factory runs on the value it is given. A choice among
   *  the alternatives is mapped too. */
  map<U>(f: (alternative: T) => U): Choice<U> {
    const mapped = new Choice(
      this.kind,
      this.alternatives.map((a) =>
        a instanceof Choice ? (a.map(f) as unknown as U) : f(a)
      ),
      this.by
    );
    mapped.key = this.key;
    return mapped;
  }

  /** The values it can come to: its alternatives, and those of a choice
   *  among them. */
  get values(): T[] {
    return this.alternatives.flatMap((a) =>
      a instanceof Choice ? (a.values as T[]) : [a]
    );
  }

  /** What makes two choices one: a choice and its `map`s are one choice. */
  key: object = this;
}

/** The arguments of `firstFit` and `bestFit` read: a list of alternatives, or
 *  a list of values and the function that makes an alternative of each. */
function choiceOf<T>(
  kind: ChoiceKind,
  values: readonly unknown[],
  makeOrOptions: ((value: any, i: number) => T) | ChoiceOptions | undefined,
  options: ChoiceOptions | undefined
): Choice<T> {
  const make = typeof makeOrOptions === "function" ? makeOrOptions : undefined;
  const { by, ...unknown } =
    (make === undefined ? (makeOrOptions as ChoiceOptions) : options) ?? {};
  const [extra] = Object.keys(unknown);
  if (extra !== undefined)
    throw new Error(
      `[gofish] ${kind}: "${extra}" is not an option of it. It takes by.` +
        (extra === "minimize" ? " It goes on the chart or the layer." : "")
    );
  return new Choice<T>(
    kind,
    make === undefined
      ? (values as readonly T[])
      : Array.from(values, (v, i) => make(v, i)),
    by
  );
}

/**
 * `firstFit([a, b, c])`: the first of the alternatives, in order, whose
 * straightline spec fits. A value: it goes where the alternatives would go
 * (a chart's options, a mark, a combinator's child, an axis's `label` or
 * `label.angle`, a label's `placement`). `firstFit(values, make)` is short for
 * `firstFit(values.map(make))`.
 */
export function firstFit<T>(
  alternatives: readonly T[],
  options?: ChoiceOptions
): Choice<T>;
export function firstFit<V, T>(
  values: readonly V[],
  make: (value: V, i: number) => T,
  options?: ChoiceOptions
): Choice<T>;
export function firstFit(
  values: readonly unknown[],
  makeOrOptions?: ((value: any, i: number) => unknown) | ChoiceOptions,
  options?: ChoiceOptions
): Choice<unknown> {
  return choiceOf("firstFit", values, makeOrOptions, options);
}

/**
 * `bestFit([a, b, c])`: the alternative whose layout costs the least, by the
 * `minimize` of the chart or layer around it, and the earlier one on a tie. It goes
 * where `firstFit` goes, and takes the same arguments.
 */
export function bestFit<T>(
  alternatives: readonly T[],
  options?: ChoiceOptions
): Choice<T>;
export function bestFit<V, T>(
  values: readonly V[],
  make: (value: V, i: number) => T,
  options?: ChoiceOptions
): Choice<T>;
export function bestFit(
  values: readonly unknown[],
  makeOrOptions?: ((value: any, i: number) => unknown) | ChoiceOptions,
  options?: ChoiceOptions
): Choice<unknown> {
  return choiceOf("bestFit", values, makeOrOptions, options);
}

/** A value, or a choice among such values. */
export type Choosable<T> = T | Choice<T>;

/** Whether some way to take the choices in `value` gives a value at `path`
 *  that passes `test`. */
export function someAlternative(
  value: unknown,
  path: readonly string[],
  test: (v: unknown) => boolean
): boolean {
  if (value instanceof Choice)
    return value.values.some((a) => someAlternative(a, path, test));
  if (path.length === 0) return test(value);
  return (
    Frontend.isPlainObject(value) &&
    someAlternative(value[path[0]], path.slice(1), test)
  );
}

/** Throw when a choice sits in `value`, the options of `what`, where their
 *  declared `type` does not take one (`t.choosable` in gofish-ir's descriptor
 *  table, the one list of the options that do; none by default): untyped code
 *  would have it ignored, or read as something else. */
export function rejectChoices(
  value: unknown,
  what: string,
  type?: Frontend.FieldType,
  path: readonly string[] = [],
  seen: Set<unknown> = new Set()
): void {
  if (typeof value !== "object" || value === null) return;
  if (!(value instanceof Choice)) {
    // The author's data in an option (`join`'s rows) may refer to itself.
    if (seen.has(value)) return;
    seen.add(value);
  }
  const branches = branchesOf(type);
  if (value instanceof Choice) {
    if (!branches.some(Frontend.isChoiceBranch)) {
      const where =
        path.length === 0 ? what : `the option "${path.join(".")}" of ${what}`;
      throw new Error(
        `[gofish] ${value.kind}: ${where} does not take a choice. A ` +
          `${value.kind} goes in a chart's options, a mark position, an ` +
          `axis's label or label.angle, or a label's placement. Choose ` +
          `between whole marks instead: ` +
          `${value.kind}([rect(...), rect(...)]).`
      );
    }
    for (const v of value.values) rejectChoices(v, what, type, path, seen);
  } else if (Array.isArray(value)) {
    for (const v of value) rejectChoices(v, what, undefined, path, seen);
  } else if (Frontend.isPlainObject(value)) {
    for (const [k, v] of Object.entries(value)) {
      const field = branches.flatMap((b) =>
        b.kind === "record"
          ? [b.valueType]
          : b.kind === "object" && Object.hasOwn(b.fields, k)
            ? [b.fields[k].type]
            : []
      )[0];
      rejectChoices(v, what, field, [...path, k], seen);
    }
  }
}

/** The types a value of `type` may have: a union's options, and what a named
 *  option type stands for. */
function branchesOf(
  type: Frontend.FieldType | undefined
): Frontend.FieldType[] {
  if (type?.kind === "union") return type.options.flatMap(branchesOf);
  if (type?.kind === "ref" && Object.hasOwn(Frontend.OPTION_TYPES, type.name))
    return branchesOf(Frontend.OPTION_TYPES[type.name].type);
  return type === undefined ? [] : [type];
}
