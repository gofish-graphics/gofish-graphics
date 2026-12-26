import _ from "lodash";
import { spreadX } from "../ast/graphicalOperators/spreadX";
import { spreadY } from "../ast/graphicalOperators/spreadY";
import { rect } from "../ast/shapes/rect";
import { spreadXTemplate } from "./spreadXTemplate";

// Shared waffle mark function
export const waffleTemplate = (
  data: any[],
  options: {
    x: { field: string; sort: string[]; spacing: number };
    chunkSize: number;
    spacing: number;
    rectSize: number;
    fillFn: (d: any) => string;
    orderBy?: { field: string; sort: string[] };
  }
) =>
  spreadXTemplate(
    data,
    {
      spacing: options.x.spacing,
      groupBy: { field: options.x.field, sort: options.x.sort },
    },
    (d) =>
      spreadY(
        { spacing: options.spacing, alignment: "start" },
        _(d)
          .sortBy(
            (d) =>
              options.orderBy?.sort?.indexOf(d[options.orderBy?.field]) ?? 0
          )
          .chunk(options.chunkSize)
          .map((row) =>
            spreadX(
              { spacing: options.spacing },
              row.map((d) =>
                rect({
                  w: options.rectSize,
                  h: options.rectSize,
                  fill: options.fillFn(d),
                })
              )
            )
          )
          .value()
      )
  );
