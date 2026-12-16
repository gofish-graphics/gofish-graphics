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

  constructor(private readonly prefix: readonly number[] = []) {}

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

  /** Whether the build met any choice. */
  get hasChoices(): boolean {
    return this.counts.length > 0;
  }

  /** The straightline after this one in the list: the last choice met that
   *  has an alternative left takes it, and every choice after it starts
   *  over. `undefined` after the last. */
  next(): Straightline | undefined {
    for (let i = this.counts.length - 1; i >= 0; i--)
      if (this.picks[i] + 1 < this.counts[i])
        return new Straightline([...this.picks.slice(0, i), this.picks[i] + 1]);
    return undefined;
  }

  /** [ff-stats] How many alternatives each choice met has. */
  get countsMet(): readonly number[] {
    return this.counts;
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

/**
 * Lay out the straightline specs of a spec in order and keep the first that
 * passes: `run` builds and lays out one straightline spec, `score` scores
 * its result, and `passes` is the check. When none passes, the result with
 * the least score, the earlier on a tie. A spec with no choice is laid out
 * once and not scored.
 */
export async function firstPassing<R>(
  run: (line: Straightline) => Promise<{ result: R; line: Straightline }>,
  score: (result: R) => Score,
  passes: (score: Score) => boolean
): Promise<{ result: R; line: Straightline; tries: number }> {
  // [ff-stats] measurement for the engine design note (not for the PR):
  // with `globalThis.__FF_EXHAUSTIVE`, every straightline spec is laid out
  // and recorded, and the literal pick is still returned.
  const g = globalThis as any;
  const exhaustive = !!g.__FF_EXHAUSTIVE;
  const story = g.__ffStory ?? null;
  g.__ffActive = (g.__ffActive ?? 0) + 1;
  try {
    const log: any[] = [];
    let literal: { result: R; line: Straightline; tries: number } | undefined;
    let next: Straightline | undefined = new Straightline();
    let best: { result: R; line: Straightline; score: Score } | undefined;
    let tries = 0;
    const t0 = performance.now();
    while (next !== undefined) {
      g.__ffTry = {};
      const ta = performance.now();
      const { result, line } = await run(next);
      const tb = performance.now();
      tries++;
      if (!line.hasChoices) return { result, line, tries };
      g.__ffScoreInfo = { labels: {}, pairs: [] };
      const s = score(result);
      const tc = performance.now();
      const ok = passes(s);
      log.push({
        taken: [...line.taken],
        counts: [...line.countsMet],
        runMs: tb - ta,
        buildMs: g.__ffTry.buildMs ?? null,
        layoutMs: g.__ffTry.layoutMs ?? null,
        scoreMs: tc - tb,
        score: [...s],
        passes: ok,
        overflow: g.__ffTry.overflow ?? [],
        perf: g.__ffTry.perf ?? {},
        ...g.__ffScoreInfo,
      });
      if (ok && literal === undefined) {
        literal = { result, line, tries };
        if (!exhaustive) break;
      }
      if (best === undefined || compareScores(s, best.score) < 0)
        best = { result, line, score: s };
      next = line.next();
    }
    const out = literal ?? { result: best!.result, line: best!.line, tries };
    console.log(
      "[ff-stats] " +
        JSON.stringify({
          story,
          literalTaken: [...out.line.taken],
          literalTries: literal ? literal.tries : tries,
          literalPassed: literal !== undefined,
          exhaustive,
          totalMs: performance.now() - t0,
          tries: log,
        })
    );
    return out;
  } finally {
    g.__ffActive--;
  }
}
