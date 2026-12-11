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
 * and `TextStyle` (`ast/roles.ts`); a theme sets only the roles' ranges.
 */
import { palette } from "../families/color";
import type { Scales } from "./scaleScopes";

/** The light theme, the default: black ink, gray guides, the first color
 *  of the default categorical palette for a mark with no fill, and a white
 *  page. */
export const light = {
  tone: {
    color: palette({
      ink: "black",
      muted: "gray",
      accent: "#4190c5",
      paper: "white",
    }),
  },
} satisfies Scales;

/** The dark theme: light ink and guides on a near-black page. */
export const dark = {
  tone: {
    color: palette({
      ink: "#c9c9d3",
      muted: "#8a8a99",
      accent: "#ffac8a",
      paper: "#16161d",
    }),
  },
} satisfies Scales;
