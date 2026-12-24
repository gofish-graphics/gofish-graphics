/**
 * Type-level tests for `chart(...)` and `ChartBuilder.mark()`. Nothing here
 * runs: the package typecheck (`tsc --noEmit`) compiles this file, and a wrong
 * type is a compile error. Stories sit outside the tsc include, so the specs
 * they rely on are checked here.
 */
import { chart } from "./chartBuilder";
import type { ChartBuilder, LayerBuilder } from "./chartBuilder";
import { derive, filter, line, normalize } from "./chart";
import {
  stack,
  scatter,
  layer,
  rect,
  petal,
  Constraint,
  Coord,
  selectAll,
  ref,
} from "../../lib";
import type { GoFishRef } from "../_ref";

type Equal<A, B> =
  (<G>() => G extends A ? 1 : 2) extends <G>() => G extends B ? 1 : 2
    ? true
    : false;
function expectType<T extends true>(): void {}

type Row = { lake: string; species: string; count: number; x: number };

export function chartOverloads(rows: Row[]) {
  // An options-only call is an empty scope, not data.
  const emptyWithOptions = chart({ coord: Coord.polar(), axes: false });
  expectType<Equal<typeof emptyWithOptions, ChartBuilder<any, any>>>();
  const empty = chart();
  expectType<Equal<typeof empty, ChartBuilder<any, any>>>();
  // Data, with and without options, keeps its row type.
  const data = chart(rows);
  expectType<Equal<typeof data, ChartBuilder<Row[], Row[]>>>();
  const dataWithOptions = chart(rows, { axes: false });
  expectType<Equal<typeof dataWithOptions, ChartBuilder<Row[], Row[]>>>();
  // A plural ref flows downstream as an array of refs.
  const refs = chart(selectAll("bars"));
  expectType<Equal<typeof refs, ChartBuilder<GoFishRef[], GoFishRef[]>>>();
  // So does a list of them.
  const list = chart([selectAll("bars").in, selectAll("bars").out]);
  expectType<Equal<typeof list, ChartBuilder<GoFishRef[], GoFishRef[]>>>();
  // Rows typed `any[]` are rows, not a list of selections.
  const untyped: any[] = rows;
  const anyRows = chart(untyped);
  expectType<Equal<typeof anyRows, ChartBuilder<any[], any[]>>>();
  // A single ref is data too, though it shares the `color` key with options,
  // and like all data it flows downstream as a list (of one ref).
  const one = chart(ref("bars"));
  expectType<Equal<typeof one, ChartBuilder<GoFishRef[], GoFishRef[]>>>();
}

export function markReturnTypes(rows: Row[]) {
  // A non-relational mark never fuses, so `.mark()` stays a ChartBuilder and
  // keeps `.name(...)`.
  const bars = chart(rows)
    .flow(scatter({ by: "lake", x: "x" }))
    .mark(rect({ w: 4, h: "count" }));
  expectType<Equal<typeof bars, ChartBuilder<Row[], any[]>>>();
  bars.name("bars");
  // A relational mark may fuse into a two-tier layer.
  const path = chart(rows)
    .flow(scatter({ by: "lake", x: "x" }))
    .mark(line({ along: "lake" }).name("path"));
  expectType<Equal<typeof path, ChartBuilder<Row[], any[]> | LayerBuilder>>();
}

/** Rows are read-only in a function that is given them. */
export function readonlyRows(rows: Row[]) {
  const bar = rect({ w: 4, h: "count" });
  chart(rows).flow(
    // @ts-expect-error -- sorting changes the list.
    derive((d) => d.sort((a, b) => a.count - b.count))
  );
  chart(rows).flow(
    derive((d) => {
      // @ts-expect-error -- writing a field changes the row.
      for (const r of d) r.count = 0;
      return d;
    })
  );
  // @ts-expect-error -- as in a derive.
  chart(rows).flow(filter((r) => (r.count = 1) > 0));
  chart(rows).mark((d) => {
    // @ts-expect-error -- as in a derive.
    d.sort((a, b) => a.count - b.count);
    // @ts-expect-error -- as in a derive.
    d[0].count = 0;
    return bar(d);
  });

  // A copy may be changed, and its rows have the input's type.
  const sorted = chart(rows).flow(
    derive((d) => [...d].sort((a, b) => a.count - b.count))
  );
  expectType<Equal<typeof sorted, ChartBuilder<Row[], Readonly<Row>[]>>>();
  const copied = chart(rows).flow(
    derive((d) => d.map((r) => ({ ...r, count: r.count + 1 })))
  );
  expectType<Equal<typeof copied, ChartBuilder<Row[], Row[]>>>();
  const later = chart(rows).flow(derive(async (d) => d.map((r) => ({ ...r }))));
  expectType<Equal<typeof later, ChartBuilder<Row[], Row[]>>>();
  const kept = chart(rows).flow(filter((r) => r.count > 0));
  expectType<Equal<typeof kept, ChartBuilder<Row[], Row[]>>>();
  const drawn = chart(rows).mark((d) => bar([...d]));
  expectType<Equal<typeof drawn, ChartBuilder<Row[], Row[]>>>();

  // Read-only rows are data for a nested chart and for a helper.
  chart(rows).mark((d) =>
    chart(d)
      .flow(
        derive((inner) => normalize(inner, "count")),
        filter((r) => r.count > 0)
      )
      .mark(bar)
  );

  // A function that writes its parameter as plain rows still fits.
  chart(rows)
    .flow(
      derive((d: Row[]) => d.slice(1)),
      filter((r: Row) => r.count > 0)
    )
    .mark((d: Row[]) => bar(d));
  // Rows typed `any` stay `any`.
  const untyped: any[] = rows;
  chart(untyped)
    .flow(derive((d) => d.map((r) => r.count.anything)))
    .mark((d) => bar(d));
}

// The Flower Chart story's spec (stories/forwardsyntax/FlowerChart.stories.tsx),
// with no casts.
export function flowerChart(stemData: Row[], container: HTMLElement) {
  const flower = chart({ coord: Coord.polar(), axes: false })
    .flow(stack({ by: "species", dir: "x", h: 40 }))
    .mark(petal({ w: "count", fill: "species" }));

  return chart(stemData, { axes: false })
    .flow(scatter({ by: "lake", x: "x" }))
    .mark(
      layer([
        rect({ w: 4, h: "count", fill: "green" }).name("stem"),
        flower.name("flower"),
      ]).relate(({ stem, flower }) => [
        Constraint.align({ x: "middle", y: ["end", "middle"] }, [stem, flower]),
      ])
    )
    .render(container, { w: 400, h: 400 });
}
