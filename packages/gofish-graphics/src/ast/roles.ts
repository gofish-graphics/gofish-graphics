// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Color Scale Resolution — /internals/layout/color-scales
// </gofish-wiki>

/**
 * The built-in role units (#1324, #1396): `Tone` and `TextStyle`, whose
 * values name a job instead of a look (`Tone("muted")`,
 * `TextStyle("title")`). They are ordinary units, declared with `Unit`; a
 * user who wants another role declares a unit the same way. Their names
 * and levels are the convention the built-in themes (`ast/theme.ts`) state
 * ranges for, and the default options of marks and guides are fixed
 * references to them (`DEFAULT_TONE`).
 */
import { Unit } from "./schema";
import { discrete } from "../families/domain";
import { ordered } from "../families/trait";

/** The tones of a figure: `ink` (text and lines), `muted` (guides and
 *  secondary text), `accent` (a mark with no fill of its own), `background`
 *  (the page). `scales: { tone: { color } }` states their colors. */
export const Tone = Unit("tone", {
  domain: discrete(["ink", "muted", "accent", "background"]),
});

/** The text styles of a figure, smallest to largest: `caption` (tick and
 *  legend labels), `label` (axis titles), `dataLabel` (a mark's
 *  `.label()`), `heading` (the heading of a part of a figure, e.g. a
 *  legend's title), `body` (a `text` mark), `subtitle` (the heading of a
 *  group of parts, e.g. a legend block's title), `title`.
 *  `scales: { textStyle: { font } }` states their fonts. */
export const TextStyle = Unit("textStyle", {
  domain: discrete([
    "caption",
    "label",
    "dataLabel",
    "heading",
    "body",
    "subtitle",
    "title",
  ]),
  traits: [ordered()],
});

/** The names of the built-in role units: keys every render reads, since
 *  the defaults of its marks and guides refer to them (`checkScaleKeys`). */
export const ROLE_UNIT_NAMES: readonly string[] = [Tone.name!, TextStyle.name!];

/** The fixed text styles the default fonts of marks and guides refer to. */
export const DEFAULT_STYLE = {
  /** Axis tick labels and legend labels. */
  caption: TextStyle("caption"),
  /** Axis titles. */
  label: TextStyle("label"),
  /** A mark's `.label()`. */
  dataLabel: TextStyle("dataLabel"),
  /** A `text` mark. */
  body: TextStyle("body"),
  /** The title of one field's legend. */
  heading: TextStyle("heading"),
  /** The title of a legend block. */
  subtitle: TextStyle("subtitle"),
} as const;

/** The fixed references the default options of marks and guides make. */
export const DEFAULT_TONE = {
  /** A text's fill, and a mark's outline where it has none. */
  ink: Tone("ink"),
  /** Axis and legend lines, ticks and text. */
  muted: Tone("muted"),
  /** The fill of a mark with none of its own. */
  accent: Tone("accent"),
} as const;
