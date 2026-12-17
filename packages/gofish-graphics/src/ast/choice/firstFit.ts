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
 * [prototype] Whether a choice is settled by the row-local engine: an
 * `"auto"` label row (`label.angle auto ...`), a numeric axis's tick step
 * (`ticks ...`), or a `firstFit` given as an axis's `label.angle`. Off
 * when `globalThis.__FF_LITERAL` is set, which runs the literal engine as
 * the oracle.
 */
export function isLocalChoice(
  key: unknown,
  path?: readonly (string | number)[]
): boolean {
  if ((globalThis as any).__FF_LITERAL) return false;
  if (typeof key === "string")
    return key.startsWith("label.angle auto ") || key.startsWith("ticks ");
  return axisOfAnglePath(path) !== undefined;
}

/** [prototype] The axis (0 for x, 1 for y) whose `label.angle` a choice met
 *  at `path` is, if it is one. */
export function axisOfAnglePath(
  path?: readonly (string | number)[]
): 0 | 1 | undefined {
  if (!path || path.length < 4) return undefined;
  const [a, x, l, g] = path.slice(-4);
  if (a !== "axes" || l !== "label" || g !== "angle") return undefined;
  return x === "x" ? 0 : x === "y" ? 1 : undefined;
}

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
  /** [prototype] Each choice met: its key, its alternatives, where in the
   *  options it was met (`straightline`'s path), and whether it is local. */
  readonly met: {
    key: unknown;
    alternatives: readonly unknown[];
    path?: readonly (string | number)[];
    local: boolean;
  }[] = [];

  /** `prefix` gives the alternatives of the first choices met that are not
   *  local. [prototype] A local choice (`isLocal`) is settled by the
   *  row-local engine instead: it takes its alternative in `fixed`, else
   *  its first. */
  constructor(
    private readonly prefix: readonly number[] = [],
    readonly fixed: ReadonlyMap<unknown, number> = new Map(),
    readonly isLocal: (
      key: unknown,
      path?: readonly (string | number)[]
    ) => boolean = isLocalChoice
  ) {}

  /** The alternative the choice `key` takes. A key is met once per
   *  straightline: meeting it again gives the same alternative. */
  pick<T>(
    key: unknown,
    alternatives: readonly T[],
    path?: readonly (string | number)[]
  ): T {
    let i = this.positions.get(key);
    if (i === undefined) {
      i = this.counts.length;
      this.positions.set(key, i);
      this.counts.push(alternatives.length);
      const local = this.isLocal(key, path);
      this.met.push({ key, alternatives, path, local });
      const free = this.met.filter((m) => !m.local).length - 1;
      this.picks.push(
        Math.min(
          local ? (this.fixed.get(key) ?? 0) : (this.prefix[free] ?? 0),
          alternatives.length - 1
        )
      );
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
    // Only the choices that are not local are in the list's order; the
    // local ones start over at their first alternative.
    const free = this.met.map((_, i) => i).filter((i) => !this.met[i].local);
    for (let j = free.length - 1; j >= 0; j--) {
      const i = free[j];
      if (this.picks[i] + 1 < this.counts[i])
        return new Straightline(
          [...free.slice(0, j).map((k) => this.picks[k]), this.picks[i] + 1],
          new Map(),
          this.isLocal
        );
    }
    return undefined;
  }

  /** [prototype] The same straightline with the local choices set by key. */
  withFixed(fixed: ReadonlyMap<unknown, number>): Straightline {
    const free = this.met.map((_, i) => i).filter((i) => !this.met[i].local);
    return new Straightline(
      free.map((i) => this.picks[i]),
      new Map(fixed),
      this.isLocal
    );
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
    return straightline(
      line.pick(value.key, value.alternatives, path),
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
    // Every choice is literal here, local or not.
    let next: Straightline | undefined = new Straightline(
      [],
      new Map(),
      () => false
    );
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

/**
 * [prototype] A choice the render can settle from one layout, on its own
 * labels: an axis label row's angle, or a numeric axis's tick step. `solve`
 * reads the layout the choice was laid out in at its first alternative and
 * gives the first alternative whose own labels pass the check there, or the
 * last when none does. `failsIn` says whether the choice's own labels fail
 * the check in a layout.
 */
export type LocalChoice<R> = {
  solve: () => number;
  failsIn: (result: R) => boolean;
};

/**
 * [prototype] The row-local engine. The choices that are not local (a
 * user's `firstFit` over marks or options) keep the literal order. For each
 * straightline of those, the first layout has every local choice at its
 * first alternative; if it fails, each local choice is solved on its own
 * labels from that layout, and the result is laid out once more. A local
 * choice whose own labels still fail there (its pick changed its own room,
 * or another row's pick changed it) moves to its next alternative, and the
 * result is laid out again, up to `maxRepeats` times. When nothing passes,
 * the least score among the layouts tried is drawn.
 */
export async function firstPassingLocal<R>(
  run: (line: Straightline) => Promise<{ result: R; line: Straightline }>,
  score: (result: R) => Score,
  passes: (score: Score) => boolean,
  locals: (result: R, line: Straightline) => Map<unknown, LocalChoice<R>>,
  maxRepeats = 8
): Promise<{ result: R; line: Straightline; tries: number }> {
  const g = globalThis as any;
  const story = g.__ffStory ?? null;
  g.__ffActive = (g.__ffActive ?? 0) + 1;
  const log: any[] = [];
  let tries = 0;
  let repeats = 0;
  let best: { result: R; line: Straightline; score: Score } | undefined;
  const t0 = performance.now();
  const lay = async (line: Straightline, phase: string) => {
    g.__ffTry = {};
    const out = await run(line);
    tries++;
    const s = out.line.hasChoices ? score(out.result) : [];
    const ok = !out.line.hasChoices || passes(s);
    log.push({ phase, taken: [...out.line.taken], score: [...s], passes: ok });
    if (
      out.line.hasChoices &&
      (best === undefined || compareScores(s, best.score) < 0)
    )
      best = { ...out, score: s };
    return { ...out, ok };
  };
  const done = (r: { result: R; line: Straightline }, passed: boolean) => {
    console.log(
      "[ff-stats] " +
        JSON.stringify({
          story,
          engine: "local",
          taken: [...r.line.taken],
          keys: r.line.met.map((m) =>
            String(typeof m.key === "string" ? m.key : (m.path ?? []).join("."))
          ),
          tries,
          repeats,
          passed,
          totalMs: performance.now() - t0,
          log,
        })
    );
    return { result: r.result, line: r.line, tries };
  };
  g.__ffScoreInfo = undefined;
  try {
    let next: Straightline | undefined = new Straightline();
    while (next !== undefined) {
      let cur = await lay(next, "first");
      if (!cur.line.hasChoices || cur.ok) return done(cur, true);
      const local = locals(cur.result, cur.line);
      if (local.size > 0) {
        const fixed = new Map<unknown, number>();
        for (const [key, c] of local) fixed.set(key, c.solve());
        const counts = new Map(
          cur.line.met.map((m) => [m.key, m.alternatives.length])
        );
        let line = cur.line.withFixed(fixed);
        // When every local choice keeps its first alternative, the layout
        // in hand is already the solved one.
        let laid = [...fixed.values()].every((i) => i === 0);
        for (let k = 0; k <= maxRepeats; k++) {
          if (!laid) cur = await lay(line, k === 0 ? "solved" : "repeat");
          laid = false;
          // Which rows the row test said would pass but fail when drawn.
          if (k === 0)
            log[log.length - 1].missed = [...local]
              .filter(([, c]) => c.failsIn(cur.result))
              .map(([key]) => String(key));
          if (cur.ok) return done(cur, true);
          let moved = false;
          for (const [key, c] of local)
            if (
              c.failsIn(cur.result) &&
              fixed.get(key)! + 1 < counts.get(key)!
            ) {
              fixed.set(key, fixed.get(key)! + 1);
              moved = true;
            }
          if (!moved) break;
          repeats++;
          line = cur.line.withFixed(fixed);
        }
      }
      next = cur.line.next();
    }
    return done(best!, false);
  } finally {
    g.__ffActive--;
  }
}
