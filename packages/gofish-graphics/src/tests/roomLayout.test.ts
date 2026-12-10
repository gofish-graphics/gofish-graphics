/**
 * Room versus box (#1257, #1292): each child is laid out in a room its
 * parent gives it, and its box is the hull of what it draws. In an overlay
 * a child's room is its parent's room; along a chain a child with no size
 * of its own gets its need plus its share of the slack (CSS's
 * `flex: 1 1 auto`). A filler (a rect with no size) is its room, and a
 * percent is a part of the nearest room with a size, in the claim walk and
 * in layout alike (#1300). These cases mirror the layout prototype's
 * `flex.test.ts` and `ring.test.ts` through the real engine.
 * Run: `tsx src/tests/roomLayout.test.ts` (wired into `pnpm test` as
 * `test:room-layout`).
 */
// The library first, so its modules initialize in their usual order.
import {
  chart,
  spread,
  stack,
  scatter,
  rect,
  circle,
  layer,
  percent,
  fr,
  value,
} from "../lib";
import { runLayout } from "../ast/gofish";
import { GoFishNode } from "../ast/_node";
import { lowerToDisplayList } from "../ast/displayList/lower";
import { Rect } from "../ast/shapes/rect";
import { layer as Layer } from "../ast/graphicalOperators/layer";
import { Spread } from "../ast/graphicalOperators/spread";
import { Constraint } from "../ast/constraints";
import * as Pwl from "../ast/solver/pwl";
import { check, items, report } from "./testHelpers";

/** Every node of the tree under `n`, `n` included. */
const nodesOf = (n: GoFishNode): GoFishNode[] => [
  n,
  ...n.children.flatMap((c) => (c instanceof GoFishNode ? nodesOf(c) : [])),
];

const close = (a: number | undefined, b: number, eps = 1e-6) =>
  a !== undefined && Math.abs(a - b) <= eps;

const rectsOf = async (
  node: { toDisplayList: (o?: any) => Promise<unknown> },
  size?: { w: number; h: number }
) =>
  items((await node.toDisplayList(size)) as any).filter(
    (i) => i.kind === "rect"
  );

async function main() {
  console.log("\n# a filler in an overlay is its parent's room");
  {
    const rects = await rectsOf(
      layer({ w: 100, h: 100 }, [
        rect({ w: 10, h: 40, fill: "red" }),
        rect({ w: 10, fill: "blue" }),
      ])
    );
    check(
      "the sized rect keeps 40 px and the filler is 100 px tall",
      rects.length === 2 && close(rects[0].h, 40) && close(rects[1].h, 100),
      rects.map((r) => r.h)
    );
  }

  console.log("\n# a spread's filler takes what is left");
  {
    const rects = await rectsOf(
      layer({ w: 100, h: 100 }, [
        spread({ dir: "y", spacing: 0 }, [
          rect({ w: 10, h: 30 }),
          rect({ w: 10 }),
        ]),
      ])
    );
    check(
      "a 30 px rect and a 70 px filler fill the 100 px room",
      rects.length === 2 && close(rects[0].h, 30) && close(rects[1].h, 70),
      rects.map((r) => r.h)
    );
  }

  console.log("\n# two fillers split the slack");
  {
    const rects = await rectsOf(
      layer({ w: 100, h: 100 }, [
        spread({ dir: "y", spacing: 0 }, [
          rect({ w: 10, h: 20 }),
          rect({ w: 10 }),
          rect({ w: 10 }),
        ]),
      ])
    );
    check(
      "20 px, then two 40 px fillers",
      rects.length === 3 &&
        close(rects[0].h, 20) &&
        close(rects[1].h, 40) &&
        close(rects[2].h, 40),
      rects.map((r) => r.h)
    );
  }

  console.log("\n# a percent is a part of the room, and may overflow it");
  {
    const rects = await rectsOf(
      layer({ w: 100, h: 100 }, [
        spread({ dir: "y", spacing: 0 }, [
          rect({ w: 10, h: percent(100) }),
          rect({ w: 10, h: 40 }),
        ]),
      ])
    );
    check(
      "percent(100) is the 100 px room, and the 40 px rect sits past it",
      rects.length === 2 && close(rects[0].h, 100) && close(rects[1].h, 40),
      rects.map((r) => r.h)
    );
  }

  console.log("\n# fr weights split the slack");
  {
    const rects = await rectsOf(
      layer({ w: 100, h: 100 }, [
        spread({ dir: "y", spacing: 0 }, [
          rect({ w: 10, h: fr(1) }),
          rect({ w: 10, h: fr(3) }),
        ]),
      ])
    );
    check(
      "fr(1) and fr(3) of 100 px are 25 px and 75 px",
      rects.length === 2 && close(rects[0].h, 25) && close(rects[1].h, 75),
      rects.map((r) => r.h)
    );
  }

  console.log("\n# a backdrop behind a bar fills the band's room");
  {
    const rects = await rectsOf(
      chart(
        [
          { c: "a", v: 3 },
          { c: "b", v: 5 },
        ],
        { axes: false, w: 200, h: 150 }
      )
        .flow(spread({ by: "c", dir: "x" }))
        .mark(layer([rect({ fill: "#ddd" }), rect({ h: "v" })]))
    );
    const backdrops = rects.filter((r) => r.style?.fill === "#ddd");
    const bars = rects.filter((r) => r.style?.fill !== "#ddd");
    check(
      "each backdrop is the whole 150 px plot",
      backdrops.length === 2 && backdrops.every((r) => close(r.h, 150)),
      backdrops.map((r) => r.h)
    );
    check(
      "the tallest bar fills the plot, the other is 3/5 of it",
      bars.length === 2 &&
        close(Math.max(...bars.map((r) => r.h!)), 150) &&
        close(Math.min(...bars.map((r) => r.h!)), 90),
      bars.map((r) => r.h)
    );
  }

  console.log(
    "\n# a one-row scatter's labels have the whole plot as their room"
  );
  {
    const dl = items(
      (await chart(
        [
          { n: "alpha", x: 1, y: 1 },
          { n: "beta", x: 2, y: 1 },
          { n: "gamma", x: 3, y: 1 },
        ],
        { w: 300, h: 120 }
      )
        .flow(scatter({ by: "n", x: "x", y: "y" }))
        .mark(circle({ r: 5 }).label("n"))
        .toDisplayList()) as any
    );
    const labels = dl.filter(
      (i) => i.kind === "text" && ["alpha", "beta", "gamma"].includes(i.text)
    );
    check("every dot is labeled", labels.length === 3, labels.length);
  }

  console.log("\n# a chart's axes take their size, and the plot the rest");
  {
    const data = ["a", "b", "c"].map((k, i) => ({ k, v: i + 1 }));
    const rects = await rectsOf(
      chart(data, { w: 300, h: 300 })
        .flow(spread({ by: "k", dir: "x", spacing: 10 }))
        .mark(rect({ h: "v" }))
    );
    const bars = rects.filter((r) => (r.w ?? 0) > 2 && (r.h ?? 0) > 2);
    const left = Math.min(...bars.map((r) => r.x!));
    const right = Math.max(...bars.map((r) => r.x! + r.w!));
    const tall = Math.max(...bars.map((r) => r.h!));
    check(
      "the plot is most of the 300 px canvas, not an equal share with its axis",
      bars.length === 3 && right - left > 240 && tall > 240,
      { span: right - left, tall }
    );
  }

  console.log(
    "\n# a sized chart with axes is a sized chain member: its rings take its size"
  );
  {
    // The chain member is the chart's outermost ring, a layer with no size
    // of its own; the chart's `h` is on the plot inside it. The filler
    // takes what the chart leaves: 300 less the chart's box, with or
    // without axes (#1257 review).
    const data = [{ v: 1 }, { v: 5 }];
    for (const axes of [true, false]) {
      const rects = await rectsOf(
        layer({ w: 300, h: 300 }, [
          spread({ dir: "y", spacing: 0 }, [
            rect({ w: 10, h: fr(1), fill: "red" }),
            chart(data, { w: 100, h: 50, axes }).mark(
              rect({ x: "v", w: 5, h: 5 })
            ),
          ]),
        ])
      );
      // Without axes the chart's box is its 50 px plot; with them, its plot
      // and its x axis's need, well under the 100 px an equal share of the
      // slack would leave it.
      const filler = rects.find((r) => r.w === 10)?.h;
      check(
        `axes ${axes}: the filler takes the room the sized chart leaves`,
        axes ? (filler ?? 0) > 200 && filler! < 250 : close(filler, 250),
        filler
      );
    }
  }

  console.log(
    "\n# a sized chart whose content maps no domain on y: its plot is its size"
  );
  {
    // The scatter maps x only. Its `h` is still its plot, in its claim and
    // in its layout, so the x axis sits below the 50 px plot, and the
    // chart's box is the box it claimed.
    const node = await chart([{ v: 1 }, { v: 5 }], { w: 100, h: 50 })
      .flow(scatter({ x: "v" }))
      .mark(circle({ r: 3 }))
      .resolve();
    const data = await runLayout({ axes: true }, node);
    const nodes = nodesOf(data.child);
    const plot = nodes.find((n) => n._chartBox === true)!;
    const box = nodes.find((n) => n._chartRing === true)!;
    const claim = box.resolveExtent()[1]!;
    check(
      "the plot is 50 px tall",
      close(plot.dims[1].size, 50),
      plot.dims[1].size
    );
    check(
      "the chart lays out at the height it claims",
      close(box.dims[1].size, Pwl.at(claim.width, 0)),
      { box: box.dims[1].size, claim: Pwl.at(claim.width, 0) }
    );
  }

  console.log(
    "\n# equal measure: a sized box is its content's size on the axis that did not bind"
  );
  {
    // Circles sized by area keep one data unit as long on y as on x
    // (#1087), so x binds and on y they need only part of the 200 px. The
    // `h` is a size they fit inside: the plot is as tall as the tallest
    // circle, not 200 px, and the x axis sits directly beneath them.
    const lakes = ["A", "B", "C"].map((lake, i) => ({
      lake,
      count: [40, 90, 60][i],
    }));
    const node = await chart(lakes, {
      w: 300,
      h: 200,
      axes: { x: true, y: false },
    })
      .flow(spread({ by: "lake", dir: "x", spacing: 8 }))
      .mark(circle({ area: "count", fill: "lake" }))
      .resolve();
    const data = await runLayout({ axes: true, legend: false }, node);
    const plot = nodesOf(data.child).find((n) => n._chartBox === true)!;
    const drawn = items({ items: lowerToDisplayList(data.child) });
    const circles = drawn.filter((i) => i.kind === "ellipse");
    const bottoms = circles.map((c) => c.cy + c.rx);
    const labels = drawn.filter((i) => /^[ABC]$/.test(i.text ?? ""));
    const bottom = Math.max(...bottoms);
    // The plot is y's claim at x's σ: its domain, the tallest circle's
    // diameter in √count (2·√(90/π) ≈ 10.70), niced to [0, 11].
    const tallest = Math.max(...circles.map((c) => 2 * c.ry));
    const plotPx = (tallest / (2 * Math.sqrt(90 / Math.PI))) * 11;
    check(
      "the plot is its niced y domain at x's σ, less than 200 px",
      close(plot.dims[1].size, plotPx) && plotPx < 200,
      { plot: plot.dims[1].size, expected: plotPx }
    );
    check(
      "every circle stands on one bottom edge",
      circles.length === 3 && bottoms.every((b) => close(b, bottom)),
      bottoms
    );
    check(
      "the x axis labels sit directly beneath the circles",
      labels.length === 3 &&
        labels.every((l) => l.y > bottom && l.y - bottom < 24),
      { labels: labels.map((l) => l.y), bottom }
    );
  }
  {
    // Not equal measure: content that maps no data on y keeps its sized
    // box, and has no axis order there, so it reads in screen order. A
    // scatter that maps x only has its 50 px plot, and its points sit at
    // its top edge, with the leftover between them and the x axis below.
    const node = await chart([{ v: 1 }, { v: 5 }], { w: 100, h: 50 })
      .flow(scatter({ x: "v" }))
      .mark(circle({ r: 3 }))
      .resolve();
    const data = await runLayout({ axes: true }, node);
    const drawn = items({ items: lowerToDisplayList(data.child) });
    const tops = drawn
      .filter((i) => i.kind === "ellipse")
      .map((c) => c.cy - c.rx);
    // The x axis line: a 1 px rule across the plot.
    const line = drawn.find((i) => i.kind === "rect" && i.h === 1);
    const top = Math.min(...tops);
    check(
      "a scatter that maps x only: its points sit at the top of its 50 px plot",
      tops.length === 2 &&
        line !== undefined &&
        tops.every((t) => close(t, top)) &&
        line.y! - top >= 50,
      { tops, axis: line?.y }
    );
  }
  {
    // The same rule where the box inherits a y that points up: beside a bar
    // chart in a spread along x, a 200 px box holds a 12 px swatch that maps
    // no data. It has no axis order on y, so it reads from the top of the
    // box, not from the bottom where the bars start.
    const rects = await rectsOf(
      spread({ dir: "x", spacing: 16, alignment: "end" }, [
        chart([{ v: 3 }, { v: 7 }], { w: 100, h: 200, axes: false })
          .flow(spread({ dir: "x", spacing: 8 }))
          .mark(rect({ h: "v" })),
        layer({ w: 40, h: 200 }, [rect({ w: 12, h: 12 })]),
      ])
    );
    const swatch = rects.find((r) => r.w === 12 && r.h === 12);
    const bars = rects.filter((r) => r !== swatch);
    // Both boxes end at the same bottom edge, so the 200 px box's top is
    // 200 px above the bars' baseline.
    const base = Math.max(...bars.map((r) => r.y! + r.h!));
    check(
      "a swatch in a sized box beside bars sits at the box's top",
      bars.length === 2 &&
        swatch !== undefined &&
        close(swatch.y, base - 200),
      { swatch: swatch?.y, boxTop: base - 200 }
    );
  }

  console.log("\n# fr charts with axes split a chain's slack by their weights");
  {
    const data = [{ v: 1 }, { v: 5 }];
    const rects = await rectsOf(
      layer({ w: 600, h: 300 }, [
        spread({ dir: "y", spacing: 0 }, [
          chart(data, { w: 100, h: fr(2) }).mark(rect({ x: "v", w: 5 })),
          chart(data, { w: 100, h: fr(1) }).mark(rect({ x: "v", w: 5 })),
        ]),
      ])
    );
    const plots = rects.filter((r) => (r.h ?? 0) > 20).map((r) => r.h!);
    check(
      "the fr(2) chart's plot is twice the fr(1) chart's",
      plots.length === 2 && close(plots[0], 2 * plots[1], 1e-6),
      plots
    );
  }

  console.log("\n# a chart's legend takes its size, and the plot the rest");
  {
    const data = ["a", "b", "c"].map((k, i) => ({ k, v: i + 1 }));
    const rects = await rectsOf(
      chart(data, { axes: false, w: 300, h: 200 })
        .flow(spread({ by: "k", dir: "x", spacing: 10 }))
        .mark(rect({ h: "v", fill: "k" }))
    );
    const bars = rects.filter((r) => (r.h ?? 0) > 20);
    const left = Math.min(...bars.map((r) => r.x!));
    const right = Math.max(...bars.map((r) => r.x! + r.w!));
    check(
      "the plot keeps more than 200 px of the 300 px canvas",
      bars.length === 3 && right - left > 200 && right <= 300,
      { left, right }
    );
  }

  console.log(
    "\n# along a chain, only a member whose room reaches a filler takes slack"
  );
  {
    // A chain with no chrome: a layer that holds a 30 px rect over a filler,
    // beside a layer that holds only a 40 px rect. Neither has a size of its
    // own. The first reads its room (its filler fills it), the second does
    // not, so the second keeps its need and the filler gets the rest.
    const R = Rect as any;
    const parts = {
      f: (Layer as any)([
        R({ w: 30, h: 10, fill: "e" }),
        R({ h: 10, fill: "f" }),
      ]).name("f"),
      g: (Layer as any)([R({ w: 40, h: 10, fill: "g" })]).name("g"),
    };
    const node = (Layer as any)({ w: 300, h: 50 }, Object.values(parts)).relate(
      ({ f, g }: any) => [
        Constraint.distribute({ dir: "x", spacing: 0 }, [f, g]),
      ]
    );
    const data = await runLayout({}, node);
    const rects = items({ items: lowerToDisplayList(data.child) }).filter(
      (i) => i.kind === "rect"
    );
    const w = (fill: string) => rects.find((r) => r.style?.fill === fill)?.w;
    check(
      "the filler is the 260 px the fixed layer leaves",
      close(w("f"), 260) && close(w("g"), 40),
      ["f", "g"].map(w)
    );
  }

  console.log(
    "\n# a chain where no member reads its room leaves its slack over"
  );
  {
    // Two layers of fixed rects: neither reads its room, so each is laid
    // out at its need, and the second starts where the first ends.
    const R = Rect as any;
    const parts = {
      a: (Layer as any)([R({ w: 40, h: 10, fill: "a" })]).name("a"),
      b: (Layer as any)([R({ w: 60, h: 10, fill: "b" })]).name("b"),
    };
    const node = (Layer as any)({ w: 300, h: 50 }, Object.values(parts)).relate(
      ({ a, b }: any) => [
        Constraint.distribute({ dir: "x", spacing: 0 }, [a, b]),
      ]
    );
    const data = await runLayout({}, node);
    const rects = items({ items: lowerToDisplayList(data.child) }).filter(
      (i) => i.kind === "rect"
    );
    const at = (fill: string) => rects.find((r) => r.style?.fill === fill);
    check(
      "b starts 40 px after a, and both keep their widths",
      close(at("b")!.x! - at("a")!.x!, 40) &&
        close(at("a")!.w, 40) &&
        close(at("b")!.w, 60),
      [at("a"), at("b")]
    );
  }

  console.log(
    "\n# a plot that fills its room takes the slack its legend leaves"
  );
  {
    // The stack's bars have no width, so the plot fills the room on x. The
    // legend ring's chain has the plot and the legend. The legend's swatches
    // and text read no room, so it takes only its need: the plot gets all
    // the slack, not half of it.
    const data = ["a", "b", "c"].map((k, i) => ({ k, v: i + 1 }));
    const rects = await rectsOf(
      chart(data)
        .flow(stack({ by: "k", dir: "y" }))
        .mark(rect({ h: "v", fill: "k" })),
      { w: 600, h: 300 }
    );
    const bars = rects.filter((r) => (r.h ?? 0) > 20 && (r.w ?? 0) > 2);
    const wide = Math.min(...bars.map((r) => r.w!));
    check(
      "the bars are most of the 600 px canvas",
      bars.length === 3 && wide > 450,
      wide
    );
  }

  console.log(
    "\n# a percent inside an unsized chain member: claim and layout agree (#1300)"
  );
  {
    // The part has no size of its own, so a percent inside it is of the
    // nearest room with a size (`roomFor`): the 200 px layer. The claim
    // walk and layout read that one room, for a rect and a layer alike.
    const L = Layer as any;
    const R = Rect as any;
    const member = (inner: any) =>
      L({ w: 200, h: 100 }, [
        (Spread as any)({ dir: "x", spacing: 0 }, [
          L([inner]),
          R({ w: 20, h: 10, fill: "blue" }),
        ]),
      ]);
    for (const [name, inner] of [
      ["a rect", () => R({ w: percent(50), h: 10, fill: "red" })],
      ["a layer", () => L({ w: percent(50) }, [R({ h: 10, fill: "red" })])],
    ] as const) {
      const data = await runLayout({}, member(inner()));
      const chain = nodesOf(data.child).find((n) =>
        n.constraints.some((c) => c.type === "distribute")
      )!;
      const claim = chain.resolveExtent()[0]!;
      const claimed = Pwl.at(claim.ascent, 1) - Pwl.at(claim.descent, 1);
      const rects = items({ items: lowerToDisplayList(data.child) }).filter(
        (i) => i.kind === "rect"
      );
      const red = rects.find((r) => r.style?.fill === "red");
      const blue = rects.find((r) => r.style?.fill === "blue");
      check(
        `${name}: percent(50) is 100 px, the claim is 120 px, as laid out`,
        close(red?.w, 100) &&
          close(blue?.x, 100) &&
          close(claimed, 120) &&
          close(chain.dims[0].size, 120),
        { red: red?.w, blueX: blue?.x, claimed, laid: chain.dims[0].size }
      );
    }
  }

  console.log("\n# two parallel chains each split their own slack");
  {
    // [a, b] and [c, d] run along x in one 100 px layer: a and c are 20 px,
    // b and d are fillers. Each chain splits the slack among its own
    // members, so each fills the room: b and d are 80 px, not 40 px.
    const R = Rect as any;
    const parts = {
      a: R({ w: 20, h: 10, fill: "a" }).name("a"),
      b: R({ h: 10, fill: "b" }).name("b"),
      c: R({ w: 20, h: 10, fill: "c" }).name("c"),
      d: R({ h: 10, fill: "d" }).name("d"),
    };
    const node = (Layer as any)(
      { w: 100, h: 100 },
      Object.values(parts)
    ).relate(({ a, b, c, d }: any) => [
      Constraint.distribute({ dir: "x", spacing: 0 }, [a, b]),
      Constraint.distribute({ dir: "x", spacing: 0 }, [c, d]),
      Constraint.distribute({ dir: "y", spacing: 0 }, [a, c]),
    ]);
    const data = await runLayout({}, node);
    const rects = items({ items: lowerToDisplayList(data.child) }).filter(
      (i) => i.kind === "rect"
    );
    const w = (fill: string) => rects.find((r) => r.style?.fill === fill)?.w;
    check(
      "b and d are 80 px",
      close(w("a"), 20) &&
        close(w("b"), 80) &&
        close(w("c"), 20) &&
        close(w("d"), 80),
      ["a", "b", "c", "d"].map(w)
    );
  }

  console.log("\n# a percent of a band is laid out at its claim, ρσ");
  {
    const rects = await rectsOf(
      chart(
        [
          { c: "a", v: 3 },
          { c: "b", v: 5 },
        ],
        { axes: false, w: 200, h: 150 }
      )
        .flow(spread({ by: "c", dir: "x", spacing: 0 }))
        .mark(layer([rect({ fill: "#ddd" }), rect({ w: percent(50), h: "v" })]))
    );
    const bars = rects.filter((r) => r.style?.fill !== "#ddd");
    check(
      "each bar is half its 100 px band",
      bars.length === 2 && bars.every((r) => close(r.w, 50)),
      bars.map((r) => r.w)
    );
  }

  console.log("\n# a centered stack's plot covers its widths, with no y axis");
  {
    // A centered stack's y has no origin: it is a length scale, so it gets
    // a length entry in the legend and no axis. Its heights 20, 37 and 31
    // fill the whole 200 px, and the x axis seats below the plot, as it
    // does beside any plot.
    const node = await chart(
      [
        { k: "a", v: 3, u: 20 },
        { k: "b", v: 5, u: 37 },
        { k: "c", v: 2, u: 31 },
      ],
      { w: 300, h: 200 }
    )
      .flow(stack({ by: "k", dir: "x", alignment: "middle" }))
      .mark(rect({ w: "v", h: "u", fill: "k" }))
      .resolve();
    const data = await runLayout({ axes: true }, node);
    const plot = nodesOf(data.child).find((n) => n._axesBeside)!;
    const rects = items({ items: lowerToDisplayList(data.child) }).filter(
      (i) => i.kind === "rect" && i.style?.fill === "gray"
    );
    const yLine = rects.find((r) => r.w === 1 && (r.h ?? 0) > 100);
    const xLine = rects.find((r) => r.h === 1 && (r.w ?? 0) > 100);
    const bars = items({ items: lowerToDisplayList(data.child) }).filter(
      (i) => i.kind === "rect" && i.style?.fill !== "gray"
    );
    const bottom = Math.max(...bars.map((r) => r.y! + r.h!));
    check(
      "the plot is the whole 200 px, no y line, and the x line below the plot",
      close(plot.dims[1].size, 200) &&
        yLine === undefined &&
        xLine !== undefined &&
        xLine.y! >= bottom - 1e-6,
      { plot: plot.dims[1].size, yLine, xLine, bottom }
    );
  }

  console.log("\n# a y-up plot's span is its box's, in its stored pixels");
  {
    // The plot of a scatter with labels covers its niced domain. Its span
    // is in the pixels its box is stored in, so on a y-up plot the domain
    // is reflected, as the box is, and lies inside the box.
    const node = await chart([
      { n: "a", x: 1, y: 10 },
      { n: "b", x: 2, y: 30 },
      { n: "c", x: 3, y: 20 },
    ])
      .flow(scatter({ by: "n", x: "x", y: "y" }))
      .mark(circle({ r: 5 }).label("n"))
      .resolve();
    const data = await runLayout({ w: 300, h: 200, axes: true }, node);
    const plot = nodesOf(data.child).find((n) => n._axesBeside)!;
    for (const axis of [0, 1] as const) {
      const span = plot.localSpan("plot", axis);
      const { min, max } = plot.dims[axis];
      check(
        `the plot's span on ${axis === 0 ? "x" : "y"} lies inside its box`,
        span !== undefined &&
          min !== undefined &&
          max !== undefined &&
          span[0] >= min - 1e-6 &&
          span[1] <= max + 1e-6 &&
          span[1] - span[0] > 100,
        { span, box: [min, max] }
      );
    }
  }

  report();
}

main();
