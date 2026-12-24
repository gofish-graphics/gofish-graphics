// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki The Mark Factory — /internals/frontend/mark-factory
// </gofish-wiki>

/**
 * `.tooltip()` (#1395): a box that describes the mark under the pointer.
 *
 * Written out, a mark's `.tooltip()` is a layer over its selection:
 *
 *     .layer(
 *       chart(selectAll(<the mark>))
 *         .flow(filter(<the focused one>))
 *         .mark((it) => <a box beside it>)
 *     )
 *
 * where the focused mark is the one the pointer picks (`tooltipFocus.ts`)
 * and the box is ordinary marks: a rounded rect around a column of names
 * and a column of values. On a mark drawn through rows (a line), the focus
 * is one row, and the box shows that row, beside its point, with a marker
 * on the point.
 *
 * It takes no room and nothing in the chart reads it, so it is not laid out
 * with the chart, as a label's layer is. It is a drawing of its own, laid out
 * alone and drawn over the chart that is on screen (`keptFrame.ts`), so
 * opening it moves nothing and costs what the box does. It paints over the
 * marks, their labels and the chrome, and stays inside the graphic. Nothing
 * it draws is a pointer target.
 */
import { DisplayList } from "gofish-ir";
import type { GoFishNode, Placeable } from "../_node";
import { lowerToDisplayList } from "../displayList/lower";
import { plainItems } from "../displayList/plainItems";
import { runLayout } from "../gofish";
import { text } from "../shapes/text";
import { spread } from "../graphicalOperators/spread";
import { circle, enclose } from "../marks/chart";
import { LayerContext, resolveMarkResult } from "../marks/markResult";
import { selectMark } from "../marks/resolveRefData";
import { walkItems } from "../../interaction/runtime";
import { rowAt, type TooltipFocus } from "../../interaction/tooltipFocus";
import type { TooltipRow } from "./content";
import { MARKER_RADIUS, seatBeside } from "./place";
import { tooltipContent } from "./request";

/** The box: a column of muted, right-aligned names beside a column of
 *  left-aligned values, in a white rounded rect. */
const FONT = 12;
const NAME_FILL = "#6b7280";
const VALUE_FILL = "#111827";
const STROKE = "#c9ced6";

function box(rows: readonly TooltipRow[]) {
  const rowGap = Math.round(FONT * 0.35);
  return enclose(
    { padding: 8, fill: "white", stroke: STROKE, strokeWidth: 1, rx: 4 } as any,
    [
      spread({ dir: "x", spacing: 10, alignment: "start" }, [
        spread(
          { dir: "y", spacing: rowGap, alignment: "end" },
          rows.map(([name]) => text({ text: name, fill: NAME_FILL }))
        ),
        spread(
          { dir: "y", spacing: rowGap, alignment: "start" },
          rows.map(([, value]) =>
            text({
              text: value,
              fill: VALUE_FILL,
              font: { weight: 600 },
            })
          )
        ),
      ]) as any,
    ]
  );
}

/** `mark`, a mark that takes no data, as a drawing of its own: laid out by
 *  the pipeline every chart goes through. */
const layOutAlone = async (mark: unknown): Promise<GoFishNode> => {
  const node = await resolveMarkResult(mark as any, new LayerContext());
  return (await runLayout({ axes: false, legend: false }, node)).child;
};

/** The items of `node`, a drawing of its own, with its box's start at
 *  `at`, none of them a pointer target. */
const drawnAt = (
  node: GoFishNode,
  at: [number, number]
): DisplayList.DisplayItem[] => {
  node.pinAnchor("x", at[0], "min");
  node.pinAnchor("y", at[1], "min");
  const items = plainItems(lowerToDisplayList(node));
  walkItems(items, (item) => {
    if (!DisplayList.hasInstances(item))
      item.style = { ...item.style, pointerEvents: "none" };
  });
  return items;
};

/**
 * What the tooltip of `focused` draws over the chart laid out as `root`, in
 * the canvas's pixels: the marker on the focused row of a line, then the box,
 * beside the mark (`seatBeside`) and inside the root's box. Nothing with no
 * focus, and nothing for a mark with no field to show (a histogram's bar,
 * whose rows agree on none). The mark is read through a ref that is in no tree, whose box is
 * where the chart draws the mark (`GoFishRef.lca`), so the chart's tree is
 * read and not changed.
 */
export async function tooltipItems(
  focused: ReturnType<TooltipFocus["focused"]>,
  root: GoFishNode
): Promise<DisplayList.DisplayItem[]> {
  if (focused === undefined) return [];
  const { mark, point } = focused;
  const row = point && { row: rowAt(mark.rows, point) };
  const content = tooltipContent(mark, row);
  if (content.length === 0) return [];
  const shown = await layOutAlone(box(content));
  const target = selectMark(mark);
  target.layout([NaN, NaN]);
  const seat = seatBeside(
    target as Placeable,
    root,
    [shown.dims[0].size ?? 0, shown.dims[1].size ?? 0],
    row
  );
  const items = drawnAt(shown, seat.box);
  if (seat.marker === undefined) return items;
  const marker = await layOutAlone(
    circle({
      r: MARKER_RADIUS,
      fill: "white",
      // The line's own color: this point, on this line.
      stroke: point?.color ?? VALUE_FILL,
      strokeWidth: 2,
    })
  );
  const [x, y] = seat.marker;
  return [...drawnAt(marker, [x - MARKER_RADIUS, y - MARKER_RADIUS]), ...items];
}
