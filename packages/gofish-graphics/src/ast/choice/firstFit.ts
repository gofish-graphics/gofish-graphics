// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * `firstFit([a, b, c])`: a choice among values, drawn by the first
 * straightline spec that fits.
 *
 * A spec with choices in it stands for a list of straightline specs: the
 * specs with each choice replaced by one of its alternatives. One `firstFit`
 * value is one choice wherever it appears, so a choice used as the mark of
 * a chart draws the same alternative for every item. The list is in order:
 * the first alternative of every choice first, and the choice met later
 * gives way first, so `[a, b]` and then `[x, y]` are tried as ax, ay, bx,
 * by. The render lays the straightline specs out in that order and draws
 * the first whose laid-out result passes the check (see `choice/score.ts`),
 * or, when none passes, the one with the least score, the earlier on a tie.
 *
 * A {@link Straightline} is one entry of that list: which alternative each
 * choice takes. A build reads a choice through the straightline it is
 * built under, where the choice enters the spec (`straightline()`), so the
 * tree a build makes is the tree of a straightline spec. The straightline
 * also records the choices in the order the build meets them, which is the
 * order the list is in: a choice inside an alternative is met only in the
 * straightline specs that draw that alternative.
 */

import { Frontend } from "gofish-ir";

/** A lexicographic score: compare the first entry, then the second, and so
 *  on. Lower is better. */
export type Score = readonly number[];

/** Negative when `a` is better than `b`, positive when worse, 0 when equal. */
export function compareScores(a: Score, b: Score): number {
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

/** A choice among `alternatives`, in order of preference. */
export class FirstFit<T> {
  constructor(readonly alternatives: readonly T[]) {
    if (alternatives.length === 0)
      throw new Error("[gofish] firstFit: give it at least one alternative.");
  }

  /** The same choice with `f` applied to each alternative: a check or a
   *  normalization a factory runs on the value it is given. A choice among
   *  the alternatives is mapped too. */
  map<U>(f: (alternative: T) => U): FirstFit<U> {
    const mapped = new FirstFit(
      this.alternatives.map((a) =>
        a instanceof FirstFit ? (a.map(f) as unknown as U) : f(a)
      )
    );
    mapped.key = this.key;
    return mapped;
  }

  /** The values it can come to: its alternatives, and those of a choice
   *  among them. */
  get values(): T[] {
    return this.alternatives.flatMap((a) =>
      a instanceof FirstFit ? (a.values as T[]) : [a]
    );
  }

  /** What makes two choices one: a choice and its `map`s are one choice. */
  key: object = this;
}

/**
 * `firstFit([a, b, c])`: the first of the alternatives, in order, whose
 * straightline spec fits. A value: it goes where the alternatives would go
 * (a chart's options, a mark, a combinator's child, an axis's `label` or
 * `label.angle`).
 */
export function firstFit<T>(alternatives: readonly T[]): FirstFit<T> {
  return new FirstFit(alternatives);
}

/** A value, or a choice among such values. */
export type Choosable<T> = T | FirstFit<T>;

/**
 * Which alternative each choice takes in one straightline spec. `prefix`
 * gives the alternatives of the first choices met; every choice past it
 * takes its first alternative.
 */
export class Straightline {
  /** How many alternatives each choice met has, in the order met. */
  private readonly counts: number[] = [];
  /** Which alternative each choice met takes. */
  private readonly picks: number[] = [];
  private readonly positions = new Map<unknown, number>();

  constructor(
    private readonly prefix: readonly number[] = [],
    authored = false,
    /** Whether the spec was built before, as another straightline or as this
     *  one. The first build reads the parts of a spec at the same time. A later
     *  one reads them in the order they are written, and takes no node that was
     *  laid out before (`resolveMarkResult`). */
    readonly again = false
  ) {
    this.authored = authored;
  }

  /** The alternative the choice `key` takes. A key is met once per
   *  straightline: meeting it again gives the same alternative. */
  pick<T>(key: unknown, alternatives: readonly T[]): T {
    let i = this.positions.get(key);
    if (i === undefined) {
      i = this.counts.length;
      this.positions.set(key, i);
      this.counts.push(alternatives.length);
      this.picks.push(Math.min(this.prefix[i] ?? 0, alternatives.length - 1));
    }
    return alternatives[this.picks[i]];
  }

  /** Whether one of the choices is a `firstFit` in the spec, rather than one
   *  the render makes for itself (`label.angle: "auto"`). A `Straightline`
   *  made by `next()` keeps its predecessor's answer. */
  authored: boolean;

  /** Whether the build met any choice. */
  get hasChoices(): boolean {
    return this.counts.length > 0;
  }

  /** The straightline after this one in the list: the last choice met that
   *  has an alternative left takes it, and every choice after it starts
   *  over. `undefined` after the last.
   *
   *  The first build of a spec meets its choices in the order its async parts
   *  finish, so when it met more than one, the straightline after it is itself,
   *  built again in the written order. */
  next(): Straightline | undefined {
    if (!this.again && this.authored && this.counts.length > 1)
      return new Straightline(this.picks, true, true);
    for (let i = this.counts.length - 1; i >= 0; i--)
      if (this.picks[i] + 1 < this.counts[i])
        return new Straightline(
          [...this.picks.slice(0, i), this.picks[i] + 1],
          this.authored,
          true
        );
    return undefined;
  }

  /** The alternatives taken, in the order the choices were met. */
  get taken(): readonly number[] {
    return this.picks;
  }
}

/**
 * `value` with every choice in it replaced by the alternative `line` gives
 * it: a choice, or a choice inside a plain object or an array, at any depth
 * (an alternative can hold choices of its own). What has no choice in it is
 * returned as is. Without a straightline (a node built outside a render), a
 * choice is an error.
 */
export function straightline<T>(
  value: Choosable<T>,
  line: Straightline | undefined
): T {
  // Not `Frontend.walk`: its swap reads `undefined` as "no swap", and an
  // alternative may be `undefined`.
  if (value instanceof FirstFit) {
    if (line === undefined)
      throw new Error(
        "[gofish] firstFit: met outside a render. A firstFit is resolved " +
          "when its chart is rendered: render it with chart(...).render(...), " +
          "a mark's .render(...), or a component thunk passed to gofish()."
      );
    line.authored = true;
    return straightline(line.pick(value.key, value.alternatives), line) as T;
  }
  if (Array.isArray(value)) {
    let out: unknown[] | undefined;
    value.forEach((v, i) => {
      const s = straightline(v, line);
      if (s !== v) (out ??= value.slice())[i] = s;
    });
    return (out ?? value) as T;
  }
  if (Frontend.isPlainObject(value)) {
    let out: Record<string, unknown> | undefined;
    for (const [k, v] of Object.entries(value)) {
      const s = straightline(v, line);
      if (s !== v) (out ??= { ...value })[k] = s;
    }
    return (out ?? value) as T;
  }
  return value as T;
}

/** Whether some way to take the choices in `value` gives a value at `path`
 *  that passes `test`. */
export function someAlternative(
  value: unknown,
  path: readonly string[],
  test: (v: unknown) => boolean
): boolean {
  if (value instanceof FirstFit)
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
  if (!(value instanceof FirstFit)) {
    // The author's data in an option (`join`'s rows) may refer to itself.
    if (seen.has(value)) return;
    seen.add(value);
  }
  const branches = branchesOf(type);
  if (value instanceof FirstFit) {
    if (!branches.some(Frontend.isChoiceBranch)) {
      const where =
        path.length === 0 ? what : `the option "${path.join(".")}" of ${what}`;
      throw new Error(
        `[gofish] firstFit: ${where} does not take a choice. A firstFit goes ` +
          `in a chart's options, a mark position, or an axis's label or ` +
          `label.angle. Choose between whole marks instead: ` +
          `firstFit([rect(...), rect(...)]).`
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

/** The straightline spec of the synchronous mark call in progress, if any. */
let scoped: Straightline | undefined;

/** Call `fn`, user code reached from a build, with `line` as the straightline
 *  spec a root registry made in it is built as. Synchronous, like
 *  `withRegistrar` (`interaction/resolveContext.ts`). */
export function withStraightline<T>(
  line: Straightline | undefined,
  fn: () => T
): T {
  const prev = scoped;
  scoped = line;
  try {
    return fn();
  } finally {
    scoped = prev;
  }
}

export const scopedStraightline = (): Straightline | undefined => scoped;

/** How many straightline specs a render tries, at most. A count, not a time,
 *  so a spec draws the same on every machine. */
export const MAX_TRIES = 64;

/**
 * Lay out the straightline specs of a spec in order, from `start`, and take
 * the first that passes: `run` builds and lays out one straightline spec,
 * `score` scores its result, and `passes` is the check. When none passes, the
 * result with the least score, the earlier on a tie. `run` gives `undefined`
 * when it cannot lay out another, and the best so far is taken. A spec with no
 * choice is laid out once and not scored. At most {@link MAX_TRIES} are laid
 * out.
 */
export async function firstPassing<R>(
  start: Straightline,
  run: (line: Straightline) => Promise<R | undefined>,
  score: (result: R, line: Straightline) => Score,
  passes: (score: Score) => boolean
): Promise<R> {
  let line: Straightline | undefined = start;
  let best: { result: R; score: Score } | undefined;
  for (let tries = 1; line !== undefined; tries++) {
    const result = await run(line);
    if (result === undefined) break;
    if (!line.hasChoices) return result;
    const s = score(result, line);
    if (passes(s)) return result;
    if (best === undefined || compareScores(s, best.score) < 0)
      best = { result, score: s };
    line = line.next();
    if (tries === MAX_TRIES && line !== undefined) {
      console.warn(
        `[gofish:layout] firstFit: none of the first ${MAX_TRIES} straightline ` +
          `specs fits, and the rest are not tried; the best of them is drawn. ` +
          `A choice written once and used for every item is one choice, not ` +
          `one per item.`
      );
      break;
    }
  }
  return best!.result;
}
