/**
 * The `Slack` family: where the room a `spread` does not need goes, the value of
 * its `slack` option.
 *
 * `lib.ts` binds this module as `Slack` (`Slack.even()`), and
 * `gofish-graphics/slack` exports the same module. No kind has an option, so
 * each is a value as it is: `Slack.even` is `Slack.even()` (#1133,
 * `ast/strategyKind.ts`). A strategy is a plain object, `{ kind }`, and that
 * object is also its wire form. The kinds are declared once, in gofish-ir's
 * `STRATEGIES` table.
 */
import type { Frontend } from "gofish-ir";
import { bareKind } from "../ast/strategyKind";

/** Where leftover room goes. */
export type Slack = Frontend.SlackIR;

/** Leave the room after the last child, so the children are at the start. The
 *  default. */
export const start = bareKind("Slack.start", (): Slack => ({ kind: "start" }));

/** Put half of the room before the first child and half after the last. */
export const center = bareKind(
  "Slack.center",
  (): Slack => ({ kind: "center" })
);

/** Put the room before the first child, so the children are at the end. */
export const end = bareKind("Slack.end", (): Slack => ({ kind: "end" }));

/** Share the room among the loose gaps (`atLeast(n)`), the same amount in
 *  each. The last row of a wrap keeps its gaps at their least. */
export const even = bareKind("Slack.even", (): Slack => ({ kind: "even" }));
