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
import { labelsAt as axisLabelsAt } from "./labelChoice";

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
   *  normalization a factory runs on the value it is given. */
  map<U>(f: (alternative: T) => U): FirstFit<U> {
    const mapped = new FirstFit(this.alternatives.map(f));
    mapped.key = this.key;
    return mapped;
  }

  /** What makes two choices one: a choice and its `map`s are one choice. */
  key: object = this;
}

/**
 * `firstFit([a, b, c])`: the first of the alternatives, in order, whose
 * straightline spec fits. A value: it goes where the alternatives would go
 * (a chart's options, a mark, a combinator's child, an axis's `label` or
 * `label.angle`, a `.label()` call's options).
 */
export function firstFit<T>(alternatives: readonly T[]): FirstFit<T> {
  return new FirstFit(alternatives);
}

export const isFirstFit = (v: unknown): v is FirstFit<unknown> =>
  v instanceof FirstFit;

/** A value, or a choice among such values. */
export type Choosable<T> = T | FirstFit<T>;

/**
 * A choice of how one axis's labels are drawn: an angle for a row of labels,
 * or a step for a numeric axis's ticks (`choice/labelChoice.ts`). Its
 * alternatives change nothing but those labels, so the render can test them
 * on the labels of one layout (`choice/labelRows.ts`). What it holds is read
 * only there.
 */
export type LabelChoice = { readonly kind: string };

/** One choice a build met: its key, its alternatives, and, for a choice of
 *  labels, what they are. */
export type MetChoice = {
  key: unknown;
  alternatives: readonly unknown[];
  labels?: LabelChoice;
};

/**
 * Which alternative each choice takes in one straightline spec. `prefix`
 * gives the alternatives of the first choices met; every choice past it
 * takes its first alternative.
 *
 * With `labels`, the straightline settles its choices of labels apart
 * (`choice/labelChoice.ts`): they are not in `prefix`'s order, and each
 * takes the alternative `labels` gives its key, else its first. Without, it
 * puts every choice in order, which the tests use as their oracle.
 * `labelsAt` says which choices met in a spec's options are choices of
 * labels, by where they sit.
 */
export class Straightline {
  /** How many alternatives each choice met has, in the order met. */
  private readonly counts: number[] = [];
  /** Which alternative each choice met takes. */
  private readonly picks: number[] = [];
  private readonly positions = new Map<unknown, number>();
  /** Each choice met, in the order met. */
  readonly met: MetChoice[] = [];

  constructor(
    private readonly prefix: readonly number[] = [],
    readonly labels?: ReadonlyMap<unknown, number>,
    readonly labelsAt: (
      path: readonly (string | number)[],
      alternatives: readonly unknown[]
    ) => LabelChoice | undefined = axisLabelsAt
  ) {}

  /** A render's first straightline spec, which settles its choices of
   *  labels apart. */
  static first(): Straightline {
    return new Straightline([], new Map());
  }

  /** Whether `m` is settled apart, by `labels`. */
  private apart(m: MetChoice): boolean {
    return this.labels !== undefined && m.labels !== undefined;
  }

  /** The alternative the choice `key` takes. A key is met once per
   *  straightline: meeting it again gives the same alternative. `labels`
   *  says it is a choice of labels. */
  pick<T>(key: unknown, alternatives: readonly T[], labels?: LabelChoice): T {
    let i = this.positions.get(key);
    if (i === undefined) {
      i = this.counts.length;
      this.positions.set(key, i);
      this.counts.push(alternatives.length);
      const m: MetChoice = { key, alternatives, labels };
      this.met.push(m);
      const at = this.apart(m)
        ? (this.labels!.get(key) ?? 0)
        : (this.prefix[this.inOrder().length - 1] ?? 0);
      this.picks.push(Math.min(at, alternatives.length - 1));
    }
    return alternatives[this.picks[i]];
  }

  /** The positions of the choices in the list's order: all of them, or,
   *  with `labels`, those that are not choices of labels. */
  private inOrder(): number[] {
    return this.met.flatMap((m, i) => (this.apart(m) ? [] : [i]));
  }

  /** Whether the build met any choice. */
  get hasChoices(): boolean {
    return this.counts.length > 0;
  }

  /** The straightline after this one in the list: the last choice met that
   *  has an alternative left takes it, and every choice after it starts
   *  over. `undefined` after the last. Choices of labels settled apart
   *  start over too. */
  next(): Straightline | undefined {
    const order = this.inOrder();
    for (let j = order.length - 1; j >= 0; j--) {
      const i = order[j];
      if (this.picks[i] + 1 < this.counts[i])
        return new Straightline(
          [...order.slice(0, j).map((k) => this.picks[k]), this.picks[i] + 1],
          this.labels && new Map(),
          this.labelsAt
        );
    }
    return undefined;
  }

  /** This straightline with its choices of labels settled by `labels`. */
  withLabels(labels: ReadonlyMap<unknown, number>): Straightline {
    return new Straightline(
      this.inOrder().map((i) => this.picks[i]),
      labels,
      this.labelsAt
    );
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
 * choice is an error. `path` is where `value` sits in the spec's options,
 * which says whether a choice is one of labels (`Straightline.labelsAt`).
 */
export function straightline<T>(
  value: Choosable<T>,
  line: Straightline | undefined,
  path: readonly (string | number)[] = []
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
    const alternatives = value.alternatives;
    return straightline(
      line.pick(value.key, alternatives, line.labelsAt(path, alternatives)),
      line,
      path
    ) as T;
  }
  if (Array.isArray(value)) {
    let out: unknown[] | undefined;
    value.forEach((v, i) => {
      const s = straightline(v, line, [...path, i]);
      if (s !== v) (out ??= value.slice())[i] = s;
    });
    return (out ?? value) as T;
  }
  if (Frontend.isPlainObject(value)) {
    let out: Record<string, unknown> | undefined;
    for (const [k, v] of Object.entries(value)) {
      const s = straightline(v, line, [...path, k]);
      if (s !== v) (out ??= { ...value })[k] = s;
    }
    return (out ?? value) as T;
  }
  return value as T;
}

/** A choice of labels, ready to test on the labels of one layout
 *  (`choice/labelRows.ts`). */
export type LabelTest<R> = {
  /** The first alternative whose labels pass the check in the layout the
   *  test was made from, else the last. */
  solve: () => number;
  /** Whether the choice's labels fail the check in `result`. */
  failsIn: (result: R) => boolean;
};

/** Thrown by a `run` that cannot build its spec again as another
 *  straightline spec. */
export class NotRebuildable extends Error {}

/** How many times one straightline spec is laid out again after its
 *  choices of labels are solved, at most. */
export const MAX_RELAYOUTS = 8;

/**
 * Lay out the straightline specs of a spec in order and keep the first that
 * passes: `run` builds and lays out one straightline spec, `score` scores
 * its result, and `passes` is the check. When none passes, the result with
 * the least score, the earlier on a tie. A spec with no choice is laid out
 * once and not scored.
 *
 * `first` is the first straightline. When it settles its choices of labels
 * apart (`Straightline.labels`), the list holds only the other choices, and
 * each straightline of it is laid out with every choice of labels at its
 * first alternative. If that fails, `tests` reads the choices of labels off
 * the layout, each is solved on its own labels, and the spec is laid out
 * again. A choice whose labels still fail there (its pick changed the room
 * of another row, or another pick changed its own) moves to its next
 * alternative, and the spec is laid out again, at most
 * {@link MAX_RELAYOUTS} times.
 */
export async function firstPassing<R>(
  run: (line: Straightline) => Promise<{ result: R; line: Straightline }>,
  score: (result: R) => Score,
  passes: (score: Score) => boolean,
  first: Straightline = new Straightline(),
  tests: (result: R, line: Straightline) => Map<unknown, LabelTest<R>> = () =>
    new Map()
): Promise<{ result: R; line: Straightline; tries: number }> {
  let best: { result: R; line: Straightline; score: Score } | undefined;
  let last: R | undefined;
  let tries = 0;
  const lay = async (line: Straightline) => {
    const out = await run(line);
    tries++;
    last = out.result;
    if (!out.line.hasChoices) return { ...out, passed: true };
    const s = score(out.result);
    if (best === undefined || compareScores(s, best.score) < 0)
      best = { ...out, score: s };
    return { ...out, passed: passes(s) };
  };
  let next: Straightline | undefined = first;
  while (next !== undefined) {
    let laid = await lay(next);
    if (laid.passed) return { result: laid.result, line: laid.line, tries };
    const labels =
      laid.line.labels === undefined
        ? new Map<unknown, LabelTest<R>>()
        : tests(laid.result, laid.line);
    if (labels.size > 0) {
      const picks = new Map<unknown, number>();
      for (const [key, t] of labels) picks.set(key, t.solve());
      const counts = new Map(
        laid.line.met.map((m) => [m.key, m.alternatives.length])
      );
      // When every choice of labels keeps its first alternative, the
      // layout in hand is the solved one.
      let again = [...picks.values()].some((i) => i > 0);
      let relayouts = 0;
      for (;;) {
        if (again) {
          relayouts++;
          const inHand = laid;
          try {
            laid = await lay(laid.line.withLabels(picks));
          } catch (e) {
            if (!(e instanceof NotRebuildable)) throw e;
            // The labels keep the layout in hand: it is whole, since a
            // spec that cannot be built again was not laid out again.
            console.warn(
              `[gofish:layout] ${e.message.replace(/^\[gofish\] /, "")} ` +
                `The axis labels keep their first setting.`
            );
            return { result: inHand.result, line: inHand.line, tries };
          }
          if (laid.passed)
            return { result: laid.result, line: laid.line, tries };
        }
        let moved = false;
        for (const [key, t] of labels)
          if (
            t.failsIn(laid.result) &&
            picks.get(key)! + 1 < counts.get(key)!
          ) {
            picks.set(key, picks.get(key)! + 1);
            moved = true;
          }
        if (!moved) break;
        if (relayouts === MAX_RELAYOUTS) {
          console.warn(
            `[gofish:layout] firstFit: the axis labels still fail the check ` +
              `after ${MAX_RELAYOUTS} more layouts; moving on to the next ` +
              `straightline spec.`
          );
          break;
        }
        again = true;
      }
    }
    next = laid.line.next();
  }
  // Straightline specs can share nodes (a subtree built once, outside the
  // rebuild), so a result is whole only until the next is laid out: the
  // best is laid out again unless it was the last.
  if (best!.result === last)
    return { result: best!.result, line: best!.line, tries };
  const again = await run(best!.line);
  return { result: again.result, line: again.line, tries: tries + 1 };
}
