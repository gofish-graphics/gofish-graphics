// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Underlying Space — /internals/core/underlying-space
// </gofish-wiki>

/**
 * What the checks that read a table's merges say (`ast/merge.ts`): one
 * record per finding, with a code, a severity, the site it is about, and
 * the whole text. An error is thrown, as a {@link DiagnosticError}; a note
 * is recorded on the render's one list ({@link Diagnostics}, held by the
 * `RenderSession`), which the value `render` returns exposes as
 * `View.diagnostics`. Notes are never printed. The `strict` render option
 * turns a note into a thrown error.
 *
 * A note found while a chart is built, before its render has a session
 * (a channel that combines rows, a tiling), is collected while the
 * channels are inferred ({@link collectNotes}) and kept on the node built
 * from them (`GoFishNode.notes`). The render reads every node's notes into
 * its list when it starts to lay the tree out. A note found while the tree
 * is laid out (a stack) goes on the list directly, through the type walk's
 * `Units`.
 */

/** The kinds of finding: a sum the data's merges refuse
 *  (`cannot-sum`), a mark that combines along a key its value does not
 *  combine along (`cannot-combine`), a mark that combines along two keys
 *  in an order the merges leave open (`merge-order`), and a sum of a
 *  number whose merge is not declared (`assumed-sum`, a note). */
export type DiagnosticCode =
  | "cannot-sum"
  | "cannot-combine"
  | "merge-order"
  | "assumed-sum";

/** One finding. `message` is the whole text, its first line
 *  `severity[code] at site`. */
export type Diagnostic = {
  code: DiagnosticCode;
  severity: "note" | "error";
  /** What the finding is about, as it is written: `stack({ by: "month" })`,
   *  `rect({ h: "stock" })`. */
  site: string;
  message: string;
};

/** The finding `severity[code] at site`, followed by `lines`, each
 *  indented by two spaces. */
export function diagnostic(
  code: DiagnosticCode,
  severity: Diagnostic["severity"],
  site: string,
  lines: readonly string[]
): Diagnostic {
  return {
    code,
    severity,
    site,
    message: [
      `${severity}[${code}] at ${site}`,
      ...lines.map((l) => `  ${l}`),
    ].join("\n"),
  };
}

/** The error a finding throws: its message is the finding's text, and
 *  `diagnostic` the record. */
export class DiagnosticError extends Error {
  constructor(readonly diagnostic: Diagnostic) {
    super(diagnostic.message);
  }
}

/** The thrown error for an error finding. */
export const fail = (
  code: DiagnosticCode,
  site: string,
  lines: readonly string[]
): DiagnosticError =>
  new DiagnosticError(diagnostic(code, "error", site, lines));

/** A render's list of findings. A note is kept once (two marks that sum
 *  one column the same way make one note); under `strict`, a note throws
 *  as an error instead. An error is kept, then thrown. */
export class Diagnostics {
  readonly list: Diagnostic[] = [];
  private readonly seen = new Set<string>();

  constructor(readonly strict = false) {}

  add(d: Diagnostic): void {
    if (d.severity === "note" && this.strict)
      throw new DiagnosticError({
        ...d,
        severity: "error",
        message:
          d.message.replace(/^note\[/, "error[") +
          "\n  (an error under the strict render option)",
      });
    const id = `${d.code}\u001f${d.message}`;
    if (!this.seen.has(id)) {
      this.seen.add(id);
      this.list.push(d);
    }
    if (d.severity === "error") throw new DiagnosticError(d);
  }
}

/** The notes of the synchronous call in progress ({@link collectNotes}). */
let collecting: Diagnostic[] | undefined;

/**
 * Call `fn`, collecting the notes it reports ({@link report}), and return its
 * result with them. Synchronous: the scope ends when `fn` returns. The mark
 * and operator factories call their channel inference in it and keep the
 * notes on the node they build.
 */
export function collectNotes<T>(fn: () => T): [T, Diagnostic[]] {
  const prev = collecting;
  const notes: Diagnostic[] = [];
  collecting = notes;
  try {
    return [fn(), notes];
  } finally {
    collecting = prev;
  }
}

/** Report a finding made while a chart is built: an error is thrown, and a
 *  note joins the collection in progress ({@link collectNotes}). With none
 *  (a value read outside a chart's build, such as a tooltip's), the note
 *  is dropped. */
export function report(d: Diagnostic): void {
  if (d.severity === "error") throw new DiagnosticError(d);
  collecting?.push(d);
}

/** Keep `notes` on `node`, for the render to read ({@link collectNotes}). */
export function keepNotes(
  node: { notes?: Diagnostic[] },
  notes: readonly Diagnostic[]
): void {
  if (notes.length > 0) node.notes = [...(node.notes ?? []), ...notes];
}
