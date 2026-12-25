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
  /** How many decisions, and how many solves, each alternative has met, by its
   *  path. */
  private readonly counts = new Map<string, number>();
  /** Each solve, with the one it is in. */
  readonly solves = new Map<string, string | undefined>([[WHOLE, undefined]]);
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
   *  the decisions met in it are settled by that cost. A solve is known across
   *  builds by its place, as a decision is. */
  solving<R>(build: () => R): R {
    const at = `${this.path}$`;
    const n = this.counts.get(at) ?? 0;
    this.counts.set(at, n + 1);
    const solve = `${at}${n}`;
    this.solves.set(solve, this.solve);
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
    if (this.sorted.length < this.met.size) {
      const depth = new Map(
        [...this.solves.keys()].map((s) => [
          s,
          [...around(s, this.solves)].length,
        ])
      );
      this.sorted = [...this.met.values()].sort(
        (a, b) => depth.get(a.solve)! - depth.get(b.solve)!
      );
    }
    return this.sorted;
  }
  private sorted: readonly Decision[] = [];

  /** Whether which decision is which is not known, since the first build of a
   *  spec meets its choices in the order its async parts finish. */
  get outOfOrder(): boolean {
    return !this.again && (this.unordered > 1 || this.solves.size > 1);
  }

  /** The straightline that takes `answers`, and the first alternative of every
   *  other decision. */
  with(answers: Iterable<readonly [string, number]>): Straightline {
    return new Straightline(answers, this.authored, true);
  }

  /** The straightline after this one in the list: the last decision that has
   *  an alternative left takes it, and every one after it starts over. After one
   *  met out of order it is the first, in the written order. `undefined` after
   *  the last. */
  next(): Straightline | undefined {
    if (this.outOfOrder) return this.with([]);
    const { decisions } = this;
    for (let i = decisions.length - 1; i >= 0; i--)
      if (decisions[i].taken + 1 < decisions[i].count)
        return this.with(advanced(decisions, i));
    return undefined;
  }
}

/** `solve` and the solves it is in, from the inside out. */
function* around(
  solve: string,
  solves: ReadonlyMap<string, string | undefined>
): Generator<string> {
  for (let s: string | undefined = solve; s !== undefined; s = solves.get(s))
    yield s;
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

/** How many layouts the decisions of one solve are tried in, at most. A count,
 *  not a time, so a spec draws the same on every machine. */
export const MAX_TRIES = 64;

/** Which alternative each decision takes, by its id. */
type Answers = Iterable<readonly [string, number]>;

/** How {@link search} reads a laid-out result. */
export type Reading<R> = {
  /** The score `firstFit` reads: lower is better. */
  score: (result: R, line: Straightline) => Score;
  /** Whether a score is a fit. */
  passes: (score: Score) => boolean;
  /** What a result costs in the solve named `solve`, which `bestFit` reads. */
  charge?: (result: R, line: Straightline, solve: string) => Charge;
  /** The sizes the solve named `solve` was given. */
  room?: (result: R, solve: string) => readonly (number | undefined)[];
  /**
   * What settles some of the `decisions` of a laid-out straightline spec at
   * once, given the others (`settle.ts`). `lay` lays the spec out with other
   * answers, which counts as a try. Gives the straightline it settled on, laid
   * out, with the ids of the decisions it settled, or undefined when they are
   * to be listed. It is made anew each time a solve is settled.
   */
  settling?: () => (
    laid: Laid<R>,
    lay: (answers: Answers) => Promise<Laid<R> | undefined>,
    decisions: readonly Decision[]
  ) => Promise<Settled<R> | undefined>;
};

/** A straightline spec, laid out. */
export type Laid<R> = { result: R; line: Straightline };

/** A straightline spec, laid out, and the decisions that are settled in it. */
export type Settled<R> = { laid: Laid<R>; settled: ReadonlySet<string> };

/** Lays the spec out with these answers for the decisions of one solve and of
 *  the solves in it. */
type Ask<R> = (answers: Answers) => Promise<Laid<R> | undefined>;

/** Thrown when a layout meets the first `firstFit` of a solve. */
const READS_THE_WHOLE = Symbol("a firstFit reads the whole graphic");

/**
 * Settle the decisions of a spec: `run` builds and lays out one straightline
 * spec, from `start`, and the best is returned. A spec with no choice is laid
 * out once and not scored, and no straightline spec is laid out twice. `run`
 * gives `undefined` when it cannot lay out another, and the best so far is taken.
 *
 * **One solve** (`settleSolve`). Its straightline specs are laid out in order,
 * and each decision keeps the best of its alternatives, given the decisions
 * before it. A `firstFit` stops at the first that passes, and otherwise takes
 * the least score, the earlier on a tie. A `bestFit` takes the least cost, the
 * earlier on a tie. So a list of only `firstFit`s stops at the first
 * straightline spec that passes. At most {@link MAX_TRIES} are laid out for the
 * decisions of a solve.
 *
 * **Solves side by side** (`together`). A solve that states its own cost is
 * settled by itself, inside each layout of the solve around it. Two solves that
 * are not inside each other do not see each other, so one layout is a try of
 * each of them. However many there are, they take as many layouts as the one
 * that needs the most, plus one with all of their picks. Where the choices of one
 * change the room of another, they do see each other, and that one is settled
 * after them, given their picks.
 *
 * A `firstFit` reads the whole graphic, so the decisions of a solve that has one
 * are listed with those of the solve around it.
 */
export async function search<R>(
  start: Straightline,
  run: (line: Straightline) => Promise<R | undefined>,
  { score, passes, charge, room, settling }: Reading<R>
): Promise<R> {
  let runs = 0;
  /** The layouts, by the alternatives past the first they take. */
  const known = new Map<string, Laid<R>>();
  /** Which solve each decision is of, and which solve each solve is in. */
  const solveOf = new Map<string, string>();
  const solves = new Map<string, string | undefined>();
  /** The solves with a `firstFit` in them, which are part of the whole one. */
  const joined = new Set<string>([WHOLE]);

  const nameOf = (answers: Answers): string =>
    [...answers]
      .filter(([, taken]) => taken > 0)
      .map(([id, taken]) => `${id}=${taken}`)
      .sort()
      .join();
  const lay = async (line: Straightline): Promise<Laid<R> | undefined> => {
    const before = line.again ? known.get(nameOf(line.answers)) : undefined;
    if (before !== undefined) return before;
    runs++;
    const result = await run(line);
    if (result === undefined) return undefined;
    const laid = { result, line };
    if (line.outOfOrder) return laid;
    const { decisions } = line;
    known.set(nameOf(takenBy(decisions)), laid);
    line.solves.forEach((within, solve) => solves.set(solve, within));
    let found = false;
    for (const d of decisions) {
      solveOf.set(d.id, d.solve);
      if (d.kind === "bestFit") continue;
      for (const s of around(d.solve, solves))
        if (!joined.has(s)) {
          joined.add(s);
          found = true;
        }
    }
    if (found) throw READS_THE_WHOLE;
    return laid;
  };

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

  /** Whether a decision is of `solve`, or of a solve in it. */
  const isIn = (id: string, solve: string): boolean => {
    for (const s of around(solveOf.get(id)!, solves))
      if (s === solve) return true;
    return false;
  };
  /** The part of `answers` that is of `solve` and of the solves in it. */
  const ofSolve = (answers: Answers, solve: string) =>
    [...answers].filter(([id]) => isIn(id, solve));

  /** How many layouts each solve has asked for. */
  const tries = new Map<string, number>();
  const mayTry = (solve: string) => (tries.get(solve) ?? 0) < MAX_TRIES;
  const warned = new Set<string>();
  /** Say, once, that the tries of `solve` are used up. */
  const tooMany = (solve: string, line: Straightline) => {
    if (warned.has(solve)) return;
    warned.add(solve);
    warnTooMany(line.decisions.filter((d) => isIn(d.id, solve)));
  };
  /** The layout each solve was settled in last. */
  const settledIn = new Map<string, Laid<R>>();
  const roomIn = (laid: Laid<R>, solve: string) =>
    room?.(laid.result, solve) ?? [];
  /** Whether `solve` is as it was when it was settled: the same picks, in the
   *  same room, for the same cost. */
  const stands = (solve: string, laid: Laid<R>): boolean => {
    const was = settledIn.get(solve);
    const taken = (l: Laid<R>) =>
      nameOf(ofSolve(takenBy(l.line.decisions), solve));
    return (
      was !== undefined &&
      taken(was) === taken(laid) &&
      alike(roomIn(was, solve), roomIn(laid, solve)) &&
      alike(chargeOf(was, solve), chargeOf(laid, solve))
    );
  };

  /** `laid` with the decisions of `solve` settled, and those of the solves in
   *  it. */
  const settleSolve = async (
    solve: string,
    laid: Laid<R>,
    ask: Ask<R>
  ): Promise<Laid<R>> => {
    if (!mayTry(solve)) {
      tooMany(solve, laid.line);
      return laid;
    }
    /** What of it is settled here, and not in a solve inside it. */
    const isHere = (s: string) =>
      s === solve || (solve === WHOLE && joined.has(s));
    const here = (line: Straightline) =>
      line.decisions.filter((d) => isHere(d.solve));

    /** `at` with the solves inside this one settled. */
    const inside = async (at: Laid<R>): Promise<Laid<R>> => {
      const decided = new Set(
        at.line.decisions.flatMap((d) => [...around(d.solve, solves)])
      );
      const those = [...decided].filter(
        (s) => !isHere(s) && isHere(solves.get(s)!) && !stands(s, at)
      );
      return those.length === 0 ? at : together(those, at, ask);
    };
    /** The layouts, by what the decisions here take. */
    const tried = new Map<string, Laid<R>>();
    const keep = (at: Laid<R>) => {
      tried.set(nameOf(takenBy(here(at.line))), at);
      return at;
    };
    const lay = async (answers: Answers): Promise<Laid<R> | undefined> => {
      const before = tried.get(
        nameOf([...answers].filter(([id]) => isHere(solveOf.get(id)!)))
      );
      if (before !== undefined) return before;
      if (!mayTry(solve)) return undefined;
      const ran = runs;
      const at = await ask(answers);
      if (runs > ran) tries.set(solve, (tries.get(solve) ?? 0) + 1);
      if (at === undefined) return undefined;
      return keep(await inside(at));
    };

    const settle = settling?.();
    const given = keep(await inside(laid));
    // The list starts at the first alternatives.
    let next = (await lay([])) ?? given;
    /** The best so far among the alternatives of the decision `i`, given the
     *  ones before it. */
    let best: (Laid<R> | undefined)[] = [];
    for (;;) {
      const solved = await settle?.(next, lay, here(next.line));
      let candidate: Laid<R> = solved?.laid ?? next;
      const decisions = here(candidate.line).filter(
        (d) => !solved?.settled.has(d.id)
      );
      let answers: Answers | undefined;
      for (let i = decisions.length - 1; i >= 0; i--) {
        const d = decisions[i];
        const sofar = best[i];
        if (sofar !== undefined && compare(candidate, sofar, d) >= 0)
          candidate = sofar;
        best = best.slice(0, i);
        if (d.kind !== "bestFit" && fits(candidate)) continue;
        if (d.taken + 1 < d.count) {
          best[i] = candidate;
          answers = [
            // What was settled inside is likely to stand.
            ...takenBy(
              candidate.line.decisions.filter((d) => !isHere(d.solve))
            ),
            ...advanced(decisions, i),
          ];
          break;
        }
      }
      if (answers === undefined) return candidate;
      const laidNext = await lay(answers);
      if (laidNext !== undefined) {
        next = laidNext;
        continue;
      }
      if (!mayTry(solve)) tooMany(solve, candidate.line);
      // The best of all that were laid out, by the first decision two of them
      // take differently, the earlier alternative of it on a tie.
      for (const other of tried.values()) {
        const taken = new Map(takenBy(here(other.line)));
        const d = here(candidate.line).find(
          ({ id, taken: t }) => (taken.get(id) ?? t) !== t
        );
        if (d === undefined) continue;
        const by = compare(other, candidate, d) || taken.get(d.id)! - d.taken;
        if (by < 0) candidate = other;
      }
      return candidate;
    }
  };

  /** `laid` with each of `those` settled, which are not in each other. */
  const together = async (
    those: readonly string[],
    laid: Laid<R>,
    ask: Ask<R>
  ): Promise<Laid<R>> => {
    /** `answers` with those of `solve` changed to its part of `own`. */
    const change = (answers: Answers, solve: string, own: Answers) => [
      ...[...answers].filter(([id]) => !isIn(id, solve)),
      ...ofSolve(own, solve),
    ];
    const moved = (solve: string, at: Laid<R>) =>
      !alike(roomIn(laid, solve), roomIn(at, solve));
    /** Thrown to one of those whose room another one changes. */
    const seesAnother = Symbol("solves that see each other");
    let answers: Answers = takenBy(laid.line.decisions);
    /** The solves that wait for a layout. It is made once all of them do. */
    let waiting: {
      solve: string;
      done: (at: Laid<R> | undefined) => void;
      fail: (e: unknown) => void;
    }[] = [];
    let open = those.length;
    const layWhenAllWait = () => {
      if (waiting.length === 0 || waiting.length < open) return;
      const now = waiting;
      waiting = [];
      ask(answers).then(
        (at) => {
          for (const { solve, done, fail } of now)
            if (those.length > 1 && at !== undefined && moved(solve, at))
              fail(seesAnother);
            else done(at);
        },
        (e) => now.forEach((w) => w.fail(e))
      );
    };
    /** The solves whose room another one of them changes. */
    const alone = new Set<string>();
    const ended = await Promise.allSettled(
      those.map(async (solve) => {
        try {
          const found = await settleSolve(
            solve,
            laid,
            (own) =>
              new Promise((done, fail) => {
                answers = change(answers, solve, own);
                waiting.push({ solve, done, fail });
                layWhenAllWait();
              })
          );
          answers = change(answers, solve, takenBy(found.line.decisions));
        } catch (e) {
          if (e !== seesAnother) throw e;
          answers = change(answers, solve, takenBy(laid.line.decisions));
          alone.add(solve);
        } finally {
          open--;
          layWhenAllWait();
        }
      })
    );
    for (const e of ended) if (e.status === "rejected") throw e.reason;
    let at = (await ask(answers)) ?? laid;
    // Each of those is settled by itself, given the others.
    for (const solve of those) {
      if (those.length === 1 || !(alone.has(solve) || moved(solve, at)))
        continue;
      const given = takenBy(at.line.decisions);
      const askAlone: Ask<R> = (own) => ask(change(given, solve, own));
      const found = await settleSolve(solve, at, askAlone);
      at = (await askAlone(takenBy(found.line.decisions))) ?? at;
    }
    for (const solve of those) settledIn.set(solve, at);
    return at;
  };

  const first = (await lay(start))!;
  if (!start.hasChoices) return first.result;
  // Every firstFit takes its first alternative here, whichever it is.
  const { outOfOrder, decisions } = start;
  if (outOfOrder && decisions.every((d) => d.kind !== "bestFit") && fits(first))
    return first.result;
  const whole: Ask<R> = (answers) => lay(start.with(answers));
  for (;;)
    try {
      const laid = outOfOrder ? await whole([]) : first;
      if (laid === undefined) return first.result;
      if (!tries.has(WHOLE)) tries.set(WHOLE, runs);
      return (await settleSolve(WHOLE, laid, whole)).result;
    } catch (e) {
      // What is laid out is known, so starting over lays out nothing twice.
      if (e !== READS_THE_WHOLE) throw e;
    }
}

/** Whether two lists of numbers are the same but for rounding. */
const alike = (
  a: readonly (number | undefined)[],
  b: readonly (number | undefined)[]
): boolean =>
  a.length === b.length &&
  a.every((n, i) => {
    const m = b[i];
    return n === undefined || m === undefined
      ? n === m
      : n === m || Math.abs(n - m) <= 1e-6 * (1 + Math.abs(n));
  });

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
