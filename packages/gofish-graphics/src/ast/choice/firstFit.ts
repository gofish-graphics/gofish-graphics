// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * Choices in a spec: `firstFit([a, b, c])`, the first alternative that fits,
 * and `bestFit([a, b, c])`, the one whose layout costs the least (`cost.ts`).
 *
 * A spec with choices in it stands for a list of straightline specs: the
 * specs with each choice replaced by one of its alternatives. The list is in
 * order: the first alternative of every choice first, and the choice met later
 * gives way first, so `[a, b]` and then `[x, y]` are tried as ax, ay, bx,
 * by.
 *
 * A {@link Straightline} is one entry of that list: which alternative each
 * decision takes. A build reads a choice through the straightline it is
 * built under, where the choice enters the spec (`straightline()`), so the
 * tree a build makes is the tree of a straightline spec. The straightline
 * also records the decisions in the order the build meets them, which is the
 * order the list is in: a choice inside an alternative is met only in the
 * straightline specs that draw that alternative.
 *
 * One call of `firstFit` or `bestFit` is one decision. A choice written into
 * the spec is called once, so a choice used as the mark of a chart draws the
 * same alternative for every item. `{ by }` makes one decision per group, and a
 * choice a function of the row returns is one decision per mark the function
 * is called for. A decision is known across builds by its place among the
 * decisions met in the same alternative ({@link Straightline.pick}).
 *
 * `search` settles the decisions: a `firstFit` takes the first alternative
 * whose laid-out result passes the check (`choice/finishedCost.ts`), or the least
 * bad, and a `bestFit` the least cost.
 */

import { Frontend } from "gofish-ir";
import { compareCharges, compareScores, type Charge, type Score } from "./cost";
import { projectByValues, rowsReached, type SplitBy } from "../datumProjection";
import { kindValue } from "../strategyKind";
import { Choice, type ChoiceKind, type Choosable } from "./choice";

export * from "./choice";

/** How a decision is settled: as its choice is, or `"auto"`, a `firstFit` the
 *  render makes for itself (`label.angle: "auto"`). */
export type DecisionKind = ChoiceKind | "auto";

/** One decision a straightline spec met: which alternative it takes, of how
 *  many. */
export type Decision = {
  readonly id: string;
  readonly kind: DecisionKind;
  readonly count: number;
  readonly taken: number;
  /** The solve it is part of ({@link Straightline.solving}). */
  readonly solve: string;
  /** Of one place of a wrap (`wrap.ts`): how many parts are after it. Of rows
   *  that cost the same, the ones that fill the first rows are taken. */
  readonly wrap?: number;
};

/** The solve of a whole render. */
export const WHOLE = "";

/**
 * Which alternative each decision takes in one straightline spec. A decision
 * `answers` does not name takes its first alternative.
 */
export class Straightline {
  readonly answers: ReadonlyMap<string, number>;
  private readonly met = new Map<string, Decision>();
  /** The decisions of a choice met already, by its key and its group. */
  private readonly ids = new Map<unknown, Map<unknown, string>>();
  /** Where the build is: inside which alternatives, and in which solve. */
  private path = "";
  private solve = WHOLE;
  /** How many decisions each alternative has met, by its path. */
  private readonly counts = new Map<string, number>();
  /** How deep each solve is in others. */
  private readonly solves = new Map<string, number>([[WHOLE, 0]]);
  /** The first build met its choices as its async parts finished, and more
   *  than one of them, so which is which is not known. */
  private unordered = 0;

  constructor(
    answers: Iterable<readonly [string, number]> = [],
    authored = false,
    /** Whether the spec was built before, as another straightline or as this
     *  one. The first build reads the parts of a spec at the same time. A later
     *  one reads them in the order they are written, and takes no node that was
     *  laid out before (`resolveMarkResult`). */
    readonly again = false
  ) {
    this.answers = new Map(answers);
    this.authored = authored;
  }

  /**
   * The alternative the choice `key` takes. A key is met once per
   * straightline, or once per `group` of it: meeting it again gives the same
   * alternative.
   *
   * A decision is known across straightline specs by an id. A string key is
   * its own. Any other key is a value the next build may make afresh, so the
   * id is its place: how many were met before it in the same alternative of
   * the same choice. A build in the written order meets them the same way
   * each time, whatever the decisions outside the alternative take.
   */
  pick<T>(
    key: unknown,
    alternatives: readonly T[],
    {
      kind = "auto",
      group,
      wrap,
    }: { kind?: DecisionKind; group?: unknown; wrap?: number } = {}
  ): T {
    return alternatives[
      this.decide(key, alternatives.length, kind, group, wrap).taken
    ];
  }

  private decide(
    key: unknown,
    count: number,
    kind: DecisionKind,
    group: unknown,
    wrap?: number
  ): Decision {
    let groups = this.ids.get(key);
    if (groups === undefined) this.ids.set(key, (groups = new Map()));
    let id = groups.get(group);
    if (id === undefined) {
      if (typeof key === "string") id = key;
      else {
        const n = this.counts.get(this.path) ?? 0;
        this.counts.set(this.path, n + 1);
        id = `${this.path}#${n}`;
        this.unordered++;
      }
      groups.set(group, id);
    }
    let decision = this.met.get(id);
    if (decision === undefined) {
      decision = {
        id,
        kind,
        count,
        taken: Math.min(this.answers.get(id) ?? 0, count - 1),
        solve: this.solve,
        wrap,
      };
      this.met.set(id, decision);
      if (kind !== "auto") this.authored = true;
    }
    return decision;
  }

  /** The alternative `choice` takes for `group`, and the decision that says
   *  so. `perCall`: a function of the row returned it, so this call is a
   *  decision of its own, though the function may return one choice twice. */
  take<T>(
    choice: Choice<T>,
    group?: unknown,
    perCall = false
  ): { value: T; decision: Decision } {
    const decision = this.decide(
      perCall ? {} : choice.key,
      choice.alternatives.length,
      choice.kind,
      group
    );
    return { value: choice.alternatives[decision.taken], decision };
  }

  /** Run `build`, which builds the alternative `decision` takes: the
   *  decisions met in it are known by their place in it. */
  inside<R>(decision: Decision, build: () => R): R {
    return this.during({ path: `${decision.id}:${decision.taken}/` }, build);
  }

  /** Run `build`, which builds a chart or a layer that states its own cost:
   *  the decisions met in it are settled by that cost. */
  solving<R>(build: () => R): R {
    const n = this.solves.size;
    const solve = `$${n}`;
    this.solves.set(solve, this.solves.get(this.solve)! + 1);
    return this.during({ solve }, build);
  }

  /** Run `build`, which decides something of the solve named `solve`. */
  inSolve<R>(solve: string, build: () => R): R {
    return this.during({ solve }, build);
  }

  /** The solve the build is in. */
  get solvingFor(): string {
    return this.solve;
  }

  private during<R>(at: { path?: string; solve?: string }, build: () => R): R {
    const { path, solve } = this;
    this.path = at.path ?? path;
    this.solve = at.solve ?? solve;
    const back = () => {
      this.path = path;
      this.solve = solve;
    };
    let result: R;
    try {
      result = build();
    } catch (e) {
      back();
      throw e;
    }
    if (result instanceof Promise) return result.finally(back) as unknown as R;
    back();
    return result;
  }

  /** Whether one of the choices is written in the spec, rather than one the
   *  render makes for itself (`label.angle: "auto"`). A `Straightline` made
   *  from another keeps its answer. */
  authored: boolean;

  /** Whether the build met any choice. */
  get hasChoices(): boolean {
    return this.met.size > 0;
  }

  /** The decisions met, the ones of an outer solve before those of the solves
   *  in it, and each in the order they were met. */
  get decisions(): readonly Decision[] {
    const depth = (d: Decision) => this.solves.get(d.solve) ?? 0;
    return [...this.met.values()].sort((a, b) => depth(a) - depth(b));
  }

  /** Whether which decision is which is not known, since the first build of a
   *  spec meets its choices in the order its async parts finish. */
  get outOfOrder(): boolean {
    return !this.again && (this.unordered > 1 || this.solves.size > 1);
  }

  /** This straightline, built again in the written order. */
  inOrder(): Straightline {
    return this.with([]);
  }

  /** The straightline that takes `answers`, and the first alternative of every
   *  other decision. */
  with(answers: Iterable<readonly [string, number]>): Straightline {
    return new Straightline(answers, this.authored, true);
  }

  /** The straightline after this one in the list: the last of `decisions`
   *  that has an alternative left takes it, and every one after it starts
   *  over. `undefined` after the last. */
  next(decisions = this.decisions): Straightline | undefined {
    if (this.outOfOrder) return this.inOrder();
    for (let i = decisions.length - 1; i >= 0; i--)
      if (decisions[i].taken + 1 < decisions[i].count)
        return this.with(advanced(decisions, i));
    return undefined;
  }
}

/** The answers up to decision `i`, which takes its next alternative. */
const advanced = (
  decisions: readonly Decision[],
  i: number
): [string, number][] => [
  ...takenBy(decisions.slice(0, i)),
  [decisions[i].id, decisions[i].taken + 1],
];

/** What a choice is resolved for: the rows of its mark, which `by` reads its
 *  group from, and whether a function of the row returned it. */
export type ChosenFor = { rows?: unknown; perCall?: boolean };

/** The group `by` puts the rows of a mark in. Rows with no value for it are a
 *  group of their own, as in a split. */
function groupOf(by: SplitBy, rows: unknown, kind: ChoiceKind): unknown {
  const values = projectByValues(rows, by);
  if (values.length > 1 || rowsReached(rows).length === 0)
    throw new Error(
      `[gofish] ${kind}: by makes one decision per group of rows, and ` +
        (values.length === 0
          ? "there are no rows here to read it from. It goes on a choice of " +
            "a mark, or of a label's placement."
          : `a mark here has rows of ${values.length} groups.`)
    );
  const [value] = values;
  // A cell of a binned key stands for its id.
  return typeof value === "object" && value !== null ? String(value) : value;
}

/** The alternative of `choice` in `line`, with the decision that takes it.
 *  Without a straightline (a node built outside a render), a choice is an
 *  error. */
export function chosen<T>(
  choice: Choice<T>,
  line: Straightline | undefined,
  { rows, perCall = false }: ChosenFor = {}
): { value: T; decision: Decision; line: Straightline } {
  const { kind, by } = choice;
  if (line === undefined)
    throw new Error(
      `[gofish] ${kind}: met outside a render. A ${kind} is resolved ` +
        "when its chart is rendered: render it with chart(...).render(...), " +
        "a mark's .render(...), or a component thunk passed to gofish()."
    );
  const group = by === undefined ? undefined : groupOf(by, rows, kind);
  return { ...line.take(choice, group, perCall), line };
}

/**
 * `value` with every choice in it replaced by the alternative `line` gives
 * it: a choice, or a choice inside a plain object or an array, at any depth
 * (an alternative can hold choices of its own). What has no choice in it is
 * returned as is.
 */
export function straightline<T>(
  value: Choosable<T>,
  line: Straightline | undefined,
  at: ChosenFor = {}
): T {
  // Not `Frontend.walk`: its swap reads `undefined` as "no swap", and an
  // alternative may be `undefined`.
  if (value instanceof Choice) {
    const c = chosen(value, line, at);
    return c.line.inside(c.decision, () =>
      straightline(c.value as Choosable<T>, line, { rows: at.rows })
    );
  }
  if (Array.isArray(value)) {
    let out: unknown[] | undefined;
    value.forEach((v, i) => {
      const s = straightline(v, line, at);
      if (s !== v) (out ??= value.slice())[i] = s;
    });
    return (out ?? value) as T;
  }
  if (Frontend.isPlainObject(value)) {
    let out: Record<string, unknown> | undefined;
    for (const [k, v] of Object.entries(value)) {
      const s = straightline(v, line, at);
      if (s !== v) (out ??= { ...value })[k] = s;
    }
    return (out ?? value) as T;
  }
  return value as T;
}

/** The value of an option of one mark, which may be a choice, a function of
 *  the mark's rows, or either inside the other: its value for `rows` in `line`,
 *  with the decisions that chose it, the outermost first. */
export function valueForRows<T>(
  value: ByRows<T>,
  rows: unknown,
  line: Straightline | undefined,
  perCall = false
): { value: T; decisions: Decision[] } {
  // A strategy kind used bare (`Placement.end`) is no function of the rows.
  value = kindValue(value);
  if (typeof value === "function")
    return valueForRows(
      (value as (rows: any) => ByRows<T>)(rows),
      rows,
      line,
      true
    );
  if (!(value instanceof Choice)) return { value: value as T, decisions: [] };
  const c = chosen(value as Choice<ByRows<T>>, line, { rows, perCall });
  const inner = c.line.inside(c.decision, () =>
    valueForRows(c.value, rows, line)
  );
  return { ...inner, decisions: [c.decision, ...inner.decisions] };
}

/** A value, a choice among them, or a function of a mark's rows that gives
 *  either. */
export type ByRows<T> = T | Choice<ByRows<T>> | ((rows: any) => ByRows<T>);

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

/** How {@link search} reads a laid-out result. */
export type Reading<R> = {
  /** The score `firstFit` reads: lower is better. */
  score: (result: R, line: Straightline) => Score;
  /** Whether a score is a fit. */
  passes: (score: Score) => boolean;
  /** What a result costs in the solve named `solve`, which `bestFit` reads. */
  charge?: (result: R, line: Straightline, solve: string) => Charge;
  /**
   * Settle some of the decisions of `line`, laid out as `result`, at once,
   * given the others (`settle.ts`). `lay` lays out more straightline specs,
   * which count as tries. Gives the straightline it settled on, laid out, with the ids
   * of the decisions it settled, or undefined when they are to be listed.
   */
  settle?: (
    laid: Laid<R>,
    lay: (line: Straightline) => Promise<Laid<R> | undefined>
  ) => Promise<Settled<R> | undefined>;
};

/** A straightline spec, laid out. */
export type Laid<R> = { result: R; line: Straightline };

/** A straightline spec, laid out, and the decisions that are settled in it. */
export type Settled<R> = { laid: Laid<R>; settled: ReadonlySet<string> };

/**
 * Settle the decisions of a spec: `run` builds and lays out one straightline
 * spec, from `start`, and the best is returned. The straightline specs are laid
 * out in order, and each decision keeps the best of its alternatives, given the
 * decisions before it. A `firstFit` stops at the first that passes, and
 * otherwise takes the least score, the earlier on a tie. A `bestFit` takes the
 * least cost, the earlier on a tie. So a list of only `firstFit`s stops at the
 * first straightline spec that passes.
 *
 * `run` gives `undefined` when it cannot lay out another, and the best so far
 * is taken. A spec with no choice is laid out once and not scored. At most
 * {@link MAX_TRIES} are laid out, none of them twice.
 */
export async function search<R>(
  start: Straightline,
  run: (line: Straightline) => Promise<R | undefined>,
  { score, passes, charge, settle }: Reading<R>
): Promise<R> {
  let tries = 0;
  /** The layouts, by the alternatives past the first they take. */
  const known = new Map<string, Laid<R>>();
  const nameOf = (answers: Iterable<readonly [string, number]>): string =>
    [...answers]
      .filter(([, taken]) => taken > 0)
      .map(([id, taken]) => `${id}=${taken}`)
      .sort()
      .join();
  const lay = async (line: Straightline): Promise<Laid<R> | undefined> => {
    const before = line.again ? known.get(nameOf(line.answers)) : undefined;
    if (before !== undefined) return before;
    if (tries >= MAX_TRIES) return undefined;
    tries++;
    const result = await run(line);
    if (result === undefined) return undefined;
    const laid = { result, line };
    if (!line.outOfOrder) known.set(nameOf(takenBy(line.decisions)), laid);
    return laid;
  };
  const first = (await lay(start))!;
  if (!start.hasChoices) return first.result;

  // A layout is read once, however often it is compared.
  const scores = new Map<Laid<R>, Score>();
  const scoreOf = (laid: Laid<R>): Score => {
    let s = scores.get(laid);
    if (s === undefined) scores.set(laid, (s = score(laid.result, laid.line)));
    return s;
  };
  const charges = new Map<string, Map<Laid<R>, Charge>>();
  const chargeOf = (laid: Laid<R>, solve: string): Charge => {
    let of = charges.get(solve);
    if (of === undefined) charges.set(solve, (of = new Map()));
    let c = of.get(laid);
    if (c === undefined)
      of.set(laid, (c = charge?.(laid.result, laid.line, solve) ?? []));
    return c;
  };
  const fits = (laid: Laid<R>) => passes(scoreOf(laid));
  /** Negative when `a` is better than `b`, for a decision that chooses between
   *  them, and 0 on a tie. */
  const compare = (
    a: Laid<R>,
    b: Laid<R>,
    { kind, solve }: Decision
  ): number =>
    kind === "bestFit"
      ? compareCharges(chargeOf(a, solve), chargeOf(b, solve))
      : compareScores(scoreOf(a), scoreOf(b));

  let laid: Laid<R> | undefined = first;
  if (start.outOfOrder) {
    // Every firstFit takes its first alternative here, whichever it is.
    if (start.decisions.every((d) => d.kind !== "bestFit") && fits(first))
      return first.result;
    laid = await lay(start.inOrder());
    if (laid === undefined) return first.result;
  }

  /** The best so far among the alternatives of the decision `i`, given the
   *  ones before it. */
  let best: (Laid<R> | undefined)[] = [];
  for (;;) {
    const solved = await settle?.(laid, lay);
    let candidate: Laid<R> = solved?.laid ?? laid;
    const decisions = candidate.line.decisions.filter(
      (d) => !solved?.settled.has(d.id)
    );
    let next: Straightline | undefined;
    for (let i = decisions.length - 1; i >= 0; i--) {
      const d = decisions[i];
      const sofar = best[i];
      if (sofar !== undefined && compare(candidate, sofar, d) >= 0)
        candidate = sofar;
      best = best.slice(0, i);
      if (d.kind !== "bestFit" && fits(candidate)) continue;
      if (d.taken + 1 < d.count) {
        best[i] = candidate;
        next = candidate.line.with(advanced(decisions, i));
        break;
      }
    }
    if (next === undefined) return candidate.result;
    laid = await lay(next);
    if (laid !== undefined) continue;
    if (tries >= MAX_TRIES) warnTooMany(decisions);
    // The best of all that were laid out, by the first decision two of them
    // take differently, the earlier alternative of it on a tie.
    for (const other of known.values()) {
      const taken = new Map(takenBy(other.line.decisions));
      const d = candidate.line.decisions.find(
        ({ id, taken: t }) => (taken.get(id) ?? t) !== t
      );
      if (d === undefined) continue;
      const by = compare(other, candidate, d) || taken.get(d.id)! - d.taken;
      if (by < 0) candidate = other;
    }
    return candidate.result;
  }
}

/** The alternative each of `decisions` takes, by its id. */
export const takenBy = (decisions: readonly Decision[]): [string, number][] =>
  decisions.map((d) => [d.id, d.taken]);

export function warnTooMany(decisions: readonly Decision[]): void {
  const best = decisions.some((d) => d.kind === "bestFit");
  console.warn(
    `[gofish:layout] ${best ? "bestFit" : "firstFit"}: ` +
      (best
        ? `only the first ${MAX_TRIES} straightline specs are compared`
        : `none of the first ${MAX_TRIES} straightline specs fits, and the ` +
          `rest are not tried`) +
      `; the best of them is drawn. A choice written once and used for every ` +
      `item is one choice, not one per item.`
  );
}
