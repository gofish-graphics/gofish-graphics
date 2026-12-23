// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Color Scale Resolution — /internals/layout/color-scales
// </gofish-wiki>

/**
 * The built-in themes (#1324, #1396). A theme is a plain record of scale
 * definitions, written with the public API only, which a user spreads into
 * a chart's `scales`: `chart(d, { scales: { ...Theme.dark, species: {...} } })`.
 * There is no `theme` option and no registry. `lib.ts` binds this module as
 * `Theme`.
 *
 * A render behaves as if `light` were the outermost definition around it
 * (`GoFishNode.resolveColorScale`), so a chart with no `scales` draws in
 * it. The default options of marks and guides refer to the roles of `Tone`
 * and `TextStyle` (`ast/roles.ts`); a theme sets the roles' ranges, the
 * palette of every field that is not numbers (`discrete`), and the
 * gradient of every field of numbers (`continuous`).
 */
import { color6 } from "../color";
import { gradient, palette } from "../families/color";
import { schemeColors } from "./colorSchemes";
import { styles } from "../families/font";
import { em } from "./length";
import { FALLBACK_FONT_FAMILY } from "./shapes/fontUtils";
import type { Scales } from "./scaleScopes";

/** The text styles of the built-in themes: a hand-tuned table in `em`
 *  from a 12 pixel base, small steps below the body size and larger ones
 *  above it. The sizes are the ones GoFish drew before text styles: tick
 *  and legend labels 10 pixels, axis titles and data labels 11, a text
 *  mark 12. A data label keeps its own family. */
const textStyle = {
  font: styles({
    base: { size: 12, family: FALLBACK_FONT_FAMILY },
    caption: { size: em(10 / 12) }, // 10 px
    label: { size: em(11 / 12) }, // 11 px
    dataLabel: { size: em(11 / 12), family: "source-sans-pro, sans-serif" },
    fieldTitle: { size: em(11 / 12), weight: 600 }, // 11 px
    body: { size: em(1) }, // 12 px
    legendTitle: { size: em(14 / 12), weight: 600 }, // 14 px
    subtitle: { size: em(14 / 12) }, // 14 px
    title: { size: em(1.5), weight: 600 }, // 18 px
  }),
};

/** The categorical colors of the built-in themes, which color every field
 *  that is not numbers and states no color of its own. */
const discrete = {
  color: palette(color6),
};

/** The light theme, the default: black ink, gray guides, the first
 *  categorical color for a mark with no fill, a white page, and numbers in
 *  the `blues` scheme, light to dark, so a high value stands out from the
 *  page. */
export const light = {
  discrete,
  continuous: { color: gradient("blues") },
  tone: {
    color: palette({
      ink: "black",
      muted: "gray",
      accent: "#4190c5",
      background: "white",
    }),
  },
  textStyle,
} satisfies Scales;

/** The dark theme: light ink and guides on a near-black page, and numbers
 *  in the stops of the `blues` scheme run the other way, dark to light, so
 *  a high value stands out from the dark page. */
export const dark = {
  discrete,
  continuous: {
    color: gradient(schemeColors("blues")!.reverse()),
  },
  tone: {
    color: palette({
      ink: "#c9c9d3",
      muted: "#8a8a99",
      accent: "#ffac8a",
      background: "#16161d",
    }),
  },
  textStyle,
} satisfies Scales;
