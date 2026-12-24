// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Reactivity — /internals/frontend/reactivity
// </gofish-wiki>

/**
 * What the steps of a chart's last run gave, for its next run.
 *
 * A re-run is the whole pipeline over fresh nodes. Most steps are cheap. The
 * few that visit every row of the data are not, and most of them are given
 * just what they were given in the last run, so they are asked for through
 * {@link Steps.run}, which gives the last result instead of doing the work
 * again. A step is told by what it is a step of (`of`, an object that is the
 * same in every run: an operator or a mark of the spec, or a result kept
 * before), its name, and what it is given. So the result is the one the work
 * would give, provided that `given` lists everything the step reads, that
 * nothing changes a result afterwards, and that the rows of the data are not
 * changed in place.
 *
 * A step that read an input (a spec function that calls `pointer().datum()`)
 * is done in every run, since the input may have changed. When what it gives
 * equals what it gave last time, the last one is given, so that the steps
 * after it are given what they were given then.
 *
 * Only what the last run used is kept, and it goes with the chart. A mark
 * that is met twice in a run has a result for each time.
 */

/** A step of the last run. `given` is undefined when the step read an
 *  input. */
type Done = { name: string; given?: readonly unknown[]; result: unknown };

/** How many runs of charts there were. */
let runs = 0;

/** The run going on, for a value that holds for that run alone. */
export const currentRun = (): number => runs;

export class Steps {
  /** The steps of the last run that this one has not met yet, and those of
   *  this run. */
  private last = new Map<object, Done[]>();
  private now = new Map<object, Done[]>();
  /** How many reads of an input there were ({@link read}). */
  reads = 0;

  /** A run begins. */
  begin(): void {
    runs++;
    this.last = this.now;
    this.now = new Map();
  }

  /** The run ended: what it did not use goes. */
  end(): void {
    this.last = new Map();
  }

  /** The chart is gone. */
  clear(): void {
    this.last = new Map();
    this.now = new Map();
  }

  /** The spec read an input. */
  read(): void {
    this.reads++;
  }

  /** What `work` gives: the last run's result when the step was `given` the
   *  same then and read no input. */
  run<T>(
    of: object,
    name: string,
    given: readonly unknown[],
    work: () => T
  ): T {
    const before = this.last.get(of) ?? [];
    const take = (is: (d: Done) => boolean): Done | undefined => {
      const i = before.findIndex((d) => d.name === name && is(d));
      if (i < 0) return undefined;
      const [found] = before.splice(i, 1);
      this.keep(of, found);
      return found;
    };
    const kept = take(
      (d) => d.given?.every((v, i) => same(v, given[i])) === true
    );
    if (kept !== undefined) return kept.result as T;
    const { reads } = this;
    const result = work();
    const now = reads === this.reads ? given : undefined;
    const equal = take((d) => same(d.result, result));
    if (equal !== undefined) {
      equal.given = now;
      return equal.result as T;
    }
    const done: Done = { name, given: now, result };
    this.keep(of, done);
    // A failure is no result: the next run tries again.
    if (result instanceof Promise) result.catch(() => (done.given = undefined));
    return result;
  }

  private keep(of: object, done: Done): void {
    const steps = this.now.get(of);
    if (steps === undefined) this.now.set(of, [done]);
    else steps.push(done);
  }
}

/** Do a step through `steps`, or, in a render that keeps nothing, do it. */
export const step = <T>(
  steps: Steps | undefined,
  of: object,
  name: string,
  given: readonly unknown[],
  work: () => T
): T => (steps === undefined ? work() : steps.run(of, name, given, work));

/** Whether a step's value `a` is `b`. A plain record or a typed array is the
 *  same as one that holds the same. Anything else is the same only as itself,
 *  a list too: a list of rows has its column types beside it, which its items
 *  do not show. So no list of rows goes in a record. */
const same = (a: unknown, b: unknown): boolean =>
  Object.is(a, b) || (!Array.isArray(a) && alike(a, b, 5));

/** Whether `a` and `b` hold the same, lists included, to a depth of `depth`.
 *  Two values this tells apart may be alike, never the other way round. */
function alike(a: unknown, b: unknown, depth: number): boolean {
  if (Object.is(a, b)) return true;
  if (depth === 0 || typeof a !== "object" || typeof b !== "object")
    return false;
  if (a === null || b === null) return false;
  const proto = Object.getPrototypeOf(a);
  if (proto !== Object.getPrototypeOf(b)) return false;
  if (Array.isArray(a) || ArrayBuffer.isView(a)) {
    const [x, y] = [a, b] as unknown as ArrayLike<unknown>[];
    if (x.length !== y.length) return false;
    for (let i = 0; i < x.length; i++)
      if (!alike(x[i], y[i], depth - 1)) return false;
    return true;
  }
  if (proto !== Object.prototype && proto !== null) return false;
  const [x, y] = [a, b] as Record<string, unknown>[];
  const keys = Object.keys(x);
  return (
    keys.length === Object.keys(y).length &&
    keys.every((k) => k in y && alike(x[k], y[k], depth - 1))
  );
}
