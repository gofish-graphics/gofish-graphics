// Each example is one code string. The page formats it with prettier, shows
// it, and runs it with `gf` (the library), `root` (the element to draw in)
// and the datasets in `data.ts` in scope, so the code shown is the code that
// drew the picture.

export type Example = {
  id: string;
  title: string;
  code: string;
  /** Substrings that pick the poster excerpt's lines, in order: each picks
   *  the first formatted line after the previous pick that contains it. */
  excerpt: string[];
  /** The panel the picture sits on, when it is not the paper. */
  panel?: "neon" | "blueprint";
  /** A magnified detail shown beside the picture on its card: the point
   *  it centers on (`x`, `y`, as fractions of the picture's box), how much
   *  it magnifies, and where the loupe's center sits (`at`, also as
   *  fractions of the picture's box; past 0 or 1, just outside that
   *  edge). */
  loupe?: Loupe;
  /** Drawn only on poster-code.png, so it gets no card. */
  cardless?: boolean;
};

export type Loupe = {
  x: number;
  y: number;
  zoom: number;
  at: [number, number];
};

export const examples: Example[] = [
  {
    id: "paper-cutout",
    loupe: { x: 0.52, y: 0.66, zoom: 3.5, at: [2, 0.62] },
    title: "Paper Cutout Streamgraph",
    code: `
gf.chart(jobs, {
  w: 560,
  h: 360,
  schema: { date: gf.Unit.time() },
  axes: { x: { title: false } },
  legend: { y: { title: "unemployed (thousands)" } },
  color: gf.Color.palette(["#264653", "#2a9d8f", "#8ab17d", "#e9c46a", "#f4a261", "#e76f51"]),
})
  .flow(gf.stack({ by: "series", dir: "y", baseline: gf.Baseline.wiggle() }))
  .mark(
    gf.ribbon({
      x: "date",
      h: "count",
      fill: "series",
      effect: gf.Effect.shadow({ y: 4, blur: 4 }),
    })
  )
  .render(root);
`,
    excerpt: ["gf.ribbon({", "x:", "h:", "fill:", "effect: gf.Effect.shadow("],
  },
  {
    id: "vintage-rose",
    loupe: { x: 0.31, y: 0.45, zoom: 4, at: [1.2, 0.62] },
    title: "Vintage Nightingale Rose",
    code: `
gf.chart(nightingale, {
  coord: gf.Coord.clock(),
  axes: false,
  w: 400,
  h: 400,
  padding: 20,
  color: gf.Color.palette({ Disease: "#8fa9b8", Wounds: "#d9908a", Other: "#4a4a48" }),
})
  .flow(
    gf.spread({ by: "Month", dir: "x", spacing: 0 }),
    gf.stack({ by: "Type", dir: "y" }),
    gf.derive((d) => d.map((d) => ({ ...d, Death: Math.sqrt(d.Death) })))
  )
  .mark(
    gf.rect({
      h: "Death",
      fill: "Type",
      stroke: "#3b3026",
      strokeWidth: 0.8,
      effect: [gf.Effect.roughen(), gf.Effect.grain({ amount: 0.6 })],
    })
  )
  .render(root);
`,
    excerpt: ["effect: [", "gf.Effect.roughen()", "gf.Effect.grain(", "],"],
  },
  {
    id: "strata",
    loupe: { x: 0.25, y: 0.68, zoom: 3.5, at: [0.5, 2] },
    title: "Stratigraphic Column",
    code: `
const bar = (x, y, w, h) => gf.rect({ x, y, w, h, fill: "black" });
const ink = { fill: "white", stroke: "black", strokeWidth: 1 };
const stone = (cx, cy, r) => gf.circle({ cx, cy, r, ...ink });
const pebbles = gf.layer([stone(4, 4, 3.5), stone(12, 9, 2.5)]);
const dashes = gf.layer([bar(0, 0, 7, 1), bar(6, 4, 7, 1)]);
const bricks = gf.layer([bar(0, 0, 16, 0.8), bar(0, 0, 0.8, 5), bar(0, 5, 16, 0.8), bar(8, 5, 0.8, 5)]);

gf.chart(strata, {
  w: 150,
  h: 640,
  axes: { x: false, y: { title: "m" } },
  color: gf.Color.palette({
    conglomerate: gf.Pattern.repeat(pebbles, { spacing: 1 }),
    sandstone: gf.Pattern.dots({ gap: 5, r: 1 }),
    shale: gf.Pattern.repeat(dashes, { spacing: 2 }),
    coal: "black",
    limestone: gf.Pattern.repeat(bricks),
  }),
})
  .flow(gf.stack({ by: "bed", dir: "y", alignment: "start" }))
  .mark(gf.rect({ h: "thickness", w: "grain", fill: "rock", stroke: "black", strokeWidth: 1 }))
  .render(root);
`,
    excerpt: [
      "color: gf.Color.palette({",
      "conglomerate:",
      "sandstone:",
      "shale:",
      "limestone:",
    ],
  },
  {
    id: "fish-pictogram",
    title: "Fish Pictogram Bars",
    code: `
const fish = gf.layer([
  gf.ellipse({ x: 0, y: 0, w: 20, h: 13, fill: "#1d4e89" }),
  gf.polygon({ points: [[17, 6.5], [26, 0], [26, 13]], fill: "#1d4e89" }),
  gf.circle({ cx: 5.5, cy: 5, r: 1.5, fill: "white" }),
]);

gf.chart(seafood, { w: 420, h: 190 })
  .flow(gf.spread({ by: "lake", dir: "y", spacing: 22 }))
  .mark(
    gf.rect({
      w: "count",
      h: 13,
      fill: gf.Pattern.repeat(fish, { spacing: [4, 0], anchor: "box" }),
    })
  )
  .render(root);
`,
    excerpt: ["fill: gf.Pattern.repeat(fish, {", "spacing:", "anchor:", "}),"],
  },
  {
    id: "actual-projected",
    loupe: { x: 0.57, y: 0.27, zoom: 3.5, at: [2, 0.62] },
    title: "Actual Versus Projected",
    code: `
gf.chart(sales, {
  w: 440,
  h: 260,
  color: gf.Color.palette({
    actual: gf.Pattern.solid({ color: "#2f6690" }),
    projected: gf.Pattern.lines({ color: "#2f6690", gap: 5, width: 1.5 }),
  }),
})
  .flow(gf.spread({ by: "year", dir: "x", spacing: 6 }))
  .mark(gf.rect({ h: "value", fill: "status", stroke: "#2f6690", strokeWidth: 1.5 }))
  .render(root);
`,
    excerpt: ["actual:", "projected:", "color:", "gap:", "width:", "}),"],
  },
  {
    id: "neon",
    loupe: { x: 0.88, y: 0.37, zoom: 3, at: [0.5, 0.25] },
    title: "Neon Lines",
    panel: "neon",
    code: `
const neon = { Construction: "#ff2bd6", Manufacturing: "#00e5ff", Finance: "#ffe600" };
const glow = (color) => gf.Effect.shadow({ x: 0, y: 0, blur: 6, color });

gf.chart(jobs3, { w: 560, h: 300, axes: false, schema: { date: gf.Unit.time() } })
  .flow(gf.group({ by: "series" }))
  .mark((d, k, ctx) =>
    gf.line({
      x: "date",
      y: "count",
      stroke: neon[d[0].series],
      strokeWidth: 2.5,
      effect: glow(neon[d[0].series]),
    })(d, k, ctx)
  )
  .render(root);
`,
    excerpt: ["const glow = (color) =>", "gf.Effect.shadow(", "effect: glow("],
  },
  {
    id: "zine",
    loupe: { x: 0.3, y: 0.4, zoom: 3, at: [2, 0.72] },
    title: "Photocopied Streamgraph",
    code: `
gf.chart(jobs, {
  w: 560,
  h: 360,
  schema: { date: gf.Unit.time() },
  axes: { x: { title: false } },
  color: gf.Color.palette([
    "black",
    gf.Pattern.lines({ gap: 7, width: 1.5 }),
    gf.Pattern.lines({ angle: 0, gap: 6 }),
    gf.Pattern.dots({ gap: 7, r: 1.8 }),
    gf.Pattern.cross({ angle: 0, gap: 9 }),
    gf.Pattern.lines({ angle: -45, gap: 6 }),
  ]),
  effect: [gf.Effect.roughen({ amount: 2.5 }), gf.Effect.threshold({ level: 0.25 })],
})
  .flow(gf.stack({ by: "series", dir: "y", baseline: gf.Baseline.wiggle() }))
  .mark(gf.ribbon({ x: "date", h: "count", fill: "series", stroke: "black", strokeWidth: 1.5 }))
  .render(root);
`,
    excerpt: ["effect: [", "gf.Effect.roughen(", "gf.Effect.threshold(", "],"],
  },
  {
    id: "blueprint",
    loupe: { x: 0.39, y: 0.71, zoom: 4, at: [1.5, 0.5] },
    title: "Blueprint Treemap",
    panel: "blueprint",
    code: `
gf.chart(countries, {
  axes: false,
  legend: false,
  w: 480,
  h: 480,
  color: gf.Color.palette([
    gf.Pattern.lines({ color: "white", gap: 6 }),
    gf.Pattern.cross({ color: "white", gap: 9 }),
    gf.Pattern.dots({ color: "white", r: 1.4 }),
    gf.Pattern.lines({ color: "white", angle: 0 }),
  ]),
})
  .flow(
    gf.enclose({ shape: gf.Shape.oval, fill: "none", stroke: "white" }),
    gf.tile({ by: "continent", size: "pop", spacing: 6, tiling: gf.Tiling.voronoi }),
    gf.tile({ size: "pop", spacing: 2, tiling: gf.Tiling.voronoi })
  )
  .mark(gf.region({ fill: "continent", stroke: "white", strokeWidth: 1.2 }))
  .render(root);
`,
    excerpt: [
      "gf.Pattern.lines({ color",
      "gf.Pattern.cross(",
      "gf.Pattern.dots(",
      "gf.Pattern.lines({ color",
    ],
  },
  {
    id: "title",
    title: "Patterns and Effects",
    code: `
gf.spread({ dir: "x", spacing: 30, alignment: "end" }, [
  gf.text({
    text: "Patterns",
    fontSize: 130,
    fontWeight: 800,
    fill: gf.Pattern.lines({ color: "#c2410c", gap: 5, width: 2 }),
  }),
  gf.text({ text: "&", fontSize: 110, fontWeight: 400, fill: "#1b1a17" }),
  gf.text({
    text: "Effects",
    fontSize: 130,
    fontWeight: 800,
    fill: "#1b1a17",
    effect: [gf.Effect.roughen({ amount: 3 }), gf.Effect.shadow({ x: 6, y: 6, blur: 0, color: "#c2410c" })],
  }),
]).render(root, { w: 1250, h: 180 });
`,
    excerpt: ["fill: gf.Pattern.lines(", "effect: ["],
  },
  {
    id: "title-patterns",
    title: "Patterns",
    code: `
gf.text({
  text: "Patterns",
  fontSize: 130,
  fontWeight: 800,
  fill: gf.Pattern.lines({ color: "#c2410c", gap: 5, width: 2 }),
}).render(root, { w: 640, h: 180 });
`,
    excerpt: [],
  },
  {
    id: "title-effects",
    title: "Effects",
    code: `
gf.text({
  text: "Effects",
  fontSize: 130,
  fontWeight: 800,
  fill: "#1b1a17",
  effect: [gf.Effect.roughen({ amount: 3 }), gf.Effect.shadow({ x: 6, y: 6, blur: 0, color: "#c2410c" })],
}).render(root, { w: 560, h: 180 });
`,
    excerpt: [],
  },
  {
    id: "riso",
    loupe: { x: 0.2, y: 0.55, zoom: 3.5, at: [-0.5, 0.5] },
    title: "Risograph Pie",
    code: `
const pink = "#ff48b0";
const blue = "#0078bf";

gf.chart(seafood, {
  coord: gf.Coord.clock(),
  axes: false,
  w: 400,
  h: 400,
  color: gf.Color.palette([
    pink,
    gf.Pattern.dots({ color: blue, gap: 7, r: 2.4 }),
    blue,
    gf.Pattern.lines({ color: pink, gap: 6, width: 2.5 }),
    gf.Pattern.dots({ color: pink, gap: 5, r: 1.6 }),
  ]),
})
  .flow(gf.stack({ by: "species", dir: "x" }))
  .mark(
    gf.rect({
      w: "count",
      fill: "species",
      stroke: blue,
      strokeWidth: 2,
      effect: [gf.Effect.roughen({ amount: 2 }), gf.Effect.grain({ amount: 0.6 })],
    })
  )
  .render(root);
`,
    excerpt: [
      "gf.Pattern.dots({ color: blue",
      "gf.Pattern.lines(",
      "effect: [",
      "gf.Effect.roughen(",
      "gf.Effect.grain(",
    ],
  },
  // The poster-code examples are drawn at a size the page picks for each
  // picture, which it passes in as `size`, like the datasets.
  {
    id: "pc-fill",
    title: "A pattern as a fill",
    cardless: true,
    code: `
gf.chart(sales, {
  color: gf.Color.palette({
    actual: "teal",
    projected: gf.Pattern.lines({ color: "teal" }),
  }),
})
  .flow(gf.spread({ by: "year", dir: "x" }))
  .mark(gf.rect({ h: "value", fill: "status" }))
  .render(root, size);
`,
    excerpt: [],
  },
  {
    id: "pc-custom",
    title: "A pattern made from any mark",
    cardless: true,
    code: `
const drop = gf.ellipse({ w: 3, h: 7, fill: "#36c" });
const flake = gf.circle({ r: 1.5, fill: "white" });

gf.chart(weather, {
  color: gf.Color.palette({
    rain: gf.Pattern.repeat(drop, { spacing: 4 }),
    snow: gf.Pattern.repeat(flake, { spacing: 3, background: "#bcd" }),
  }),
})
  .flow(gf.spread({ by: "month", dir: "x" }), gf.stack({ by: "kind", dir: "y" }))
  .mark(gf.rect({ h: "mm", fill: "kind" }))
  .render(root, size);
`,
    excerpt: [],
  },
  {
    id: "pc-shadow",
    title: "An effect on a mark",
    cardless: true,
    code: `
gf.chart(jobs3, {
  schema: { date: gf.Unit.time() },
  color: gf.Color.palette(["#246", "#2a9", "#e75"]),
})
  .flow(gf.stack({ by: "series", dir: "y" }))
  .mark(
    gf.ribbon({
      x: "date",
      h: "count",
      fill: "series",
      effect: gf.Effect.shadow({ y: 6, blur: 6 }),
    }),
  )
  .render(root, size);
`,
    excerpt: [],
  },
  {
    id: "pc-shadow-og",
    title: "An effect on a mark",
    cardless: true,
    code: `
gf.chart(jobs, {
  schema: { date: gf.Unit.time() },
  axes: { x: { title: false } },
  color: gf.Color.palette(["#264653", "#2a9d8f", "#8ab17d", "#e9c46a", "#f4a261", "#e76f51"]),
})
  .flow(gf.stack({ by: "series", dir: "y", baseline: gf.Baseline.wiggle() }))
  .mark(
    gf.ribbon({
      x: "date",
      h: "count",
      fill: "series",
      effect: gf.Effect.shadow({ y: 4, blur: 4 }),
    })
  )
  .render(root, size);
`,
    excerpt: [],
  },
  {
    id: "pc-shadow-paper",
    title: "An effect on a mark",
    cardless: true,
    code: `
gf.chart(jobs, {
  schema: { date: gf.Unit.time() },
  legend: false,
  color: gf.Color.palette(paper),
})
  .flow(gf.stack({ by: "series", dir: "y", baseline: gf.Baseline.wiggle() }))
  .mark(
    gf.ribbon({
      x: "date",
      h: "count",
      fill: "series",
      effect: gf.Effect.shadow({ y: 5, blur: 5 }),
    }),
  )
  .render(root, size);
`,
    excerpt: [],
  },
  {
    id: "pp-paper",
    title: "An effect on a mark",
    cardless: true,
    code: `
gf.chart(jobs, {
  schema: { date: gf.Unit.time() },
  axes: { x: { title: false } },
  legend: { y: { title: "unemployed (thousands)" } },
  color: gf.Color.palette(["#264653", "#2a9d8f", "#8ab17d", "#e9c46a", "#f4a261", "#e76f51"]),
})
  .flow(gf.stack({ by: "series", dir: "y", baseline: gf.Baseline.wiggle() }))
  .mark(gf.ribbon({ x: "date", h: "count", fill: "series", effect: gf.Effect.shadow({ y: 5, blur: 5 }) }))
  .render(root, size);
`,
    excerpt: [],
  },
  {
    id: "pc-zine",
    title: "An effect on the whole visualization",
    cardless: true,
    code: `
gf.chart(jobs3, {
  schema: { date: gf.Unit.time() },
  color: gf.Color.palette([gf.Pattern.lines, gf.Pattern.dots, gf.Pattern.cross]),
  effect: [gf.Effect.roughen(), gf.Effect.threshold({ level: 0.25 })],
})
  .flow(gf.stack({ by: "series", dir: "y" }))
  .mark(gf.ribbon({ x: "date", h: "count", fill: "series", stroke: "black" }))
  .render(root, size);
`,
    excerpt: [],
  },
  {
    id: "custom-pattern",
    title: "Rain and Snow",
    loupe: { x: 0.8, y: 0.48, zoom: 3.5, at: [2, 0.6] },
    code: `
const drop = gf.ellipse({ w: 3, h: 7, fill: "#36c" });
const flake = gf.circle({ r: 1.5, fill: "white" });

gf.chart(weather, {
  w: 480,
  h: 200,
  color: gf.Color.palette({
    rain: gf.Pattern.repeat(drop, { spacing: 4 }),
    snow: gf.Pattern.repeat(flake, { spacing: 3, background: "#bcd" }),
  }),
})
  .flow(gf.spread({ by: "month", dir: "x" }), gf.stack({ by: "kind", dir: "y" }))
  .mark(gf.rect({ h: "mm", fill: "kind" }))
  .render(root);
`,
    excerpt: [],
  },
];
