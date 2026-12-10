// Prototype story for the coordinate transforms proposal: Du Bois's
// furniture spiral as bars in an `along` coord. Throwaway; ported from the
// folded-bars proposal. The helpers are in ./duboisCoords.ts.
import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../../helper";
import { chart, spread, rect, blank, Color } from "../../../src/lib";
import { furniture, along, duboisSpiral, PARCHMENT } from "./duboisCoords";

const meta: Meta = {
  title: "Proposals/Coords/Du Bois",
};
export default meta;

const YEARS = Color.palette({
  1875: "#e8a0a8",
  1880: "#9fa8cf",
  1885: "#b8a58f",
  1890: "#e8b830",
  1895: "#cfc8b8",
  1899: "#dc143c",
});
const yearValue = (rows: { year: string; value: number }[]) =>
  `${rows[0].year} — $${rows[0].value.toLocaleString("en-US")}`;

/**
 * The labels as a chart of their own, one blank row per year with the same
 * rows as the bars. WALL: a `.label()` inside a fitted coord is culled, and
 * a label inside any coord is lowered unwarped, so the labels sit beside
 * the coord, pulled over its box (negative spacing) to end where the lanes
 * start.
 */
const labelColumn = (data: any[], rows: any, h: number, text: any) =>
  chart(data, { axes: false })
    .flow(rows)
    .mark(blank({ h }).label(text, { position: "outset-left", fontSize: 10 }));

// Each year is a lane of one path, 12 px apart. The path runs right for a
// short straight stretch, then spirals in clockwise from 12 o'clock, 72 px
// (six lanes) per turn; one outer turn is $1,800,000. Every bar is measured
// along its own lane.
export const FurnitureSpiral: StoryObj = {
  render: () => {
    const container = initializeContainer();
    container.style.background = PARCHMENT;
    container.style.display = "inline-block";
    container.style.padding = "12px";
    const rows = spread({ by: "year", dir: "y", spacing: 4 });
    spread({ dir: "x", spacing: -216, alignment: "start" }, [
      spread({ dir: "y", spacing: 0 }, [blank({ h: 36 }), labelColumn(furniture, rows, 8, yearValue)]),
      chart(furniture, {
        w: 500,
        h: 500,
        padding: 0,
        color: YEARS,
        legend: false,
        coord: along({
          path: duboisSpiral({ margin: 20, pitch: 72, turns: 3, leadIn: 20 }),
          at: 1800000,
        }),
      })
        .flow(rows)
        .mark(rect({ w: "value", h: 8, fill: "year" })),
    ]).render(container, { w: 560, h: 520, legend: false });
    return container;
  },
};
