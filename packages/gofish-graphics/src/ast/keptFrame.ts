// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * What a live chart keeps of its last full render while it is on screen:
 * the laid-out tree, its display items and the painted `<svg>`. A part of the
 * chart can then be done again without the rest (`FramePart` in
 * `interaction/types.ts`). None of what is kept is changed: a part reads the
 * tree, and gives another list of items to show.
 *
 * The one part today is the tooltip's box. It is not in the chart's tree or
 * in its items: it is drawn over the kept frame, by {@link drawTooltip}
 * alone, when the pointer opens or moves it and at the end of each full
 * render, which may have a box open.
 */
import { onCleanup } from "solid-js";
import type { DisplayList } from "gofish-ir";
import type { TooltipFocus } from "../interaction/tooltipFocus";
import type { GoFishNode } from "./_node";
import { patchSVG } from "./displayList/patchSVG";
import { tooltipItems } from "./tooltip/tooltip";

export class KeptFrame {
  private readonly show: (items: readonly DisplayList.DisplayItem[]) => void;
  /** Counts the drawings of the box, so that only the last one asked for is
   *  shown: a drawing waits for the box's layout. */
  private drawing = 0;
  /** The chart was unmounted, or a full render replaced this frame. */
  private gone = false;

  /** `svg` is `items` painted, and `focus` the chart's tooltip focus, when it
   *  has one. The frame is gone with the owner it is made under. */
  constructor(
    private readonly root: GoFishNode,
    private readonly items: readonly DisplayList.DisplayItem[],
    readonly svg: SVGSVGElement,
    private readonly focus: TooltipFocus | undefined
  ) {
    this.show = patchSVG(svg, items, true);
    onCleanup(() => (this.gone = true));
  }

  /** Draw the box of the focus as it is now, in place of the one there is, or
   *  none with no focus. */
  async drawTooltip(): Promise<void> {
    if (this.gone || this.focus === undefined) return;
    const drawing = ++this.drawing;
    const box = await tooltipItems(this.focus.focused(), this.root);
    if (this.gone || drawing !== this.drawing) return;
    this.show([...this.items, ...box]);
  }
}
