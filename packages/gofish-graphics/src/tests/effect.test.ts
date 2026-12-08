/**
 * The `effect` option (#1267): a mark's or a layer's whole drawing is drawn
 * in one group under its filter: an `Effect` strategy or a list of them,
 * drawn as one SVG `<filter>` def.
 *
 * Both backends are checked: the string backend (`displayListToSVG`) and the
 * DOM backend (`.render`, under happy-dom) draw the filter as an SVG `filter`
 * attribute. An effect never moves a box.
 *
 * Run: `pnpm build && node --conditions browser --import tsx
 * src/tests/effect.test.ts` (wired as `pnpm test:effect`).
 */
// The headless DOM goes first, so its globals exist before the built library
// and solid-js/web evaluate.
import { settle } from "./interactionDomSetup";
// @ts-ignore -- dist may not exist at typecheck time; the test script builds first.
import * as GoFish from "../../dist/index.js";
import { DisplayList } from "gofish-ir";
import { check, report } from "./testHelpers";

const {
  chart,
  layer,
  rect,
  circle,
  spread,
  createMark,
  intersect,
  Coord,
  Effect,
  Serialize,
} = GoFish as any;

const groups = (dl: any) =>
  dl.items.filter((i: any) => i.kind === "group" && i.filter !== undefined);

/** The element names of a filter's primitives, in order. */
const tags = (f: any): string[] => f.primitives.map((p: any) => p.tag);

/** Every item of a display list, groups' children and composites' operands
 *  included. */
const all = (items: any[]): any[] =>
  items.flatMap((i: any) => [
    i,
    ...all(i.children ?? []),
    ...all((i.operands ?? []).flatMap((o: any) => [...(o.paint ?? []), ...(o.shape ?? [])])),
  ]);

console.log("# a mark's filter wraps its drawing");
{
  const dl = await layer([
    rect({ w: 10, h: 10, fill: "red", effect: Effect.grayscale }),
    circle({ r: 5, fill: "blue" }),
  ]).toDisplayList({ w: 100, h: 100 });
  const g = groups(dl);
  check(
    "one filtered group, grayscale as one feColorMatrix",
    g.length === 1 &&
      tags(g[0].filter).join() === "feColorMatrix" &&
      g[0].filter.primitives[0].attrs.values.startsWith("0.2126 0.7152 0.0722 0 0") &&
      g[0].children[0].kind === "rect",
    dl.items
  );
}

console.log("# an amount, and a string is no effect");
{
  const dl = await layer([
    rect({ w: 10, h: 10, fill: "red", effect: Effect.grayscale({ amount: 0.5 }) }),
  ]).toDisplayList({ w: 100, h: 100 });
  const [half] = groups(dl).map((g: any) => g.filter);
  check(
    "grayscale(0.5) is the spec's matrix",
    half.primitives[0].attrs.values.startsWith("0.6063 0.3576 0.0361 0 0"),
    half
  );
  const errorOf = async (f: () => unknown) => {
    try {
      await f();
      return "";
    } catch (e) {
      return String(e);
    }
  };
  const mark = await errorOf(() => rect({ w: 10, h: 10, effect: "blur(2px)" }));
  check("a string as a mark's effect is an error naming Effect", /Effect/.test(mark), mark);
  const group = await errorOf(() =>
    layer({ effect: "blur(2px)" }, [rect({ w: 10, h: 10 })]).toDisplayList({
      w: 100,
      h: 100,
    })
  );
  check("and as a layer's", /Effect/.test(group), group);
  const whole = await errorOf(() =>
    chart([{ v: 1 }], { effect: "blur(2px)" })
      .mark(rect({ w: 10, h: 10 }))
      .toDisplayList({ w: 100, h: 100 })
  );
  check(
    "and as a chart's, named as the chart's",
    /chart\(\{ effect \}\)/.test(whole) && /Effect/.test(whole),
    whole
  );
  // Python sends a string as it is (`rect(effect="blur(2px)")`); its IR
  // fails where JS builds the document back into marks.
  const ir = {
    irVersion: 0,
    ir: "gofish-frontend",
    root: { type: "rect", w: 10, h: 10, effect: "blur(2px)" },
    tables: {},
  };
  const wire = await errorOf(() =>
    Serialize.buildIR(ir).toDisplayList({ w: 100, h: 100 })
  );
  check("and in an IR document, as Python sends it", /Effect/.test(wire), wire);
}

console.log("# a layer's filter wraps its whole subtree");
{
  const dl = await layer([
    layer({ effect: Effect.luminanceToAlpha }, [
      rect({ w: 10, h: 10, fill: "white" }),
      rect({ x: 20, w: 10, h: 10, fill: "black" }),
    ]),
  ]).toDisplayList({ w: 100, h: 100 });
  const g = groups(dl);
  check(
    "one luminanceToAlpha group holding both rects",
    g.length === 1 &&
      g[0].filter.primitives[0].attrs.type === "luminanceToAlpha" &&
      g[0].children.length === 2,
    dl.items
  );
  const svg = DisplayList.displayListToSVG(dl);
  check(
    "the string backend draws the feColorMatrix def",
    /<feColorMatrix in="SourceGraphic" type="luminanceToAlpha" result="e0"\/>/.test(
      svg
    ) && svg.includes('color-interpolation-filters="sRGB"'),
    svg
  );
  const id = /<filter id="([^"]+)"/.exec(svg)?.[1];
  check(
    "the group's filter names the def",
    id !== undefined && svg.includes(`filter="url(#${id})"`),
    svg
  );
  check(
    "the string backend writes no effect attribute",
    !svg.includes("effect="),
    svg
  );
}

console.log("# the DOM backend draws the same filter attribute");
{
  const container = document.createElement("div");
  document.body.appendChild(container);
  await layer([
    layer({ effect: Effect.luminanceToAlpha }, [
      rect({ w: 10, h: 10, fill: "white" }),
    ]),
    rect({ x: 20, w: 10, h: 10, fill: "red", effect: Effect.blur(2) }),
  ]).render(container, { w: 100, h: 100 });
  await settle();
  const id = container.querySelector("filter")?.getAttribute("id");
  const filters = [...container.querySelectorAll("g[filter]")].map((g) =>
    g.getAttribute("filter")
  );
  check(
    "the luminanceToAlpha group's filter names the def",
    id !== undefined && id !== null && filters.includes(`url(#${id})`),
    container.innerHTML
  );
  check(
    "each filtered group names a def",
    filters.length === 2 && filters.every((f) => /^url\(#.+\)$/.test(f ?? "")),
    filters
  );
  check(
    "the DOM backend writes no effect attribute",
    container.querySelectorAll("[effect]").length === 0,
    container.innerHTML
  );
  container.remove();
}

console.log("# a mark built from an operator takes a filter");
{
  // An operator that only places its children has no lowering of its own;
  // filtered, it draws its children where it put them, in one group.
  const pair = createMark(() =>
    spread({ dir: "x", spacing: 0 }, [
      rect({ w: 10, h: 10, fill: "red" }),
      rect({ w: 10, h: 10, fill: "blue" }),
    ])
  );
  const dl = await layer([pair({ effect: Effect.blur(2) })]).toDisplayList({
    w: 100,
    h: 100,
  });
  const g = groups(dl);
  const xs = g[0]?.children.map((c: any) => c.x);
  check(
    "one blur group holding both rects, side by side",
    g.length === 1 &&
      tags(g[0].filter).join() === "feGaussianBlur" &&
      g[0].children.length === 2 &&
      xs[1] - xs[0] === 10,
    dl.items
  );
}

console.log("# a filter inside a coordinate space");
{
  // A coord bakes its children the way the root does, so it stops at a
  // filtered node, which filters its subtree as one picture.
  const dl = await chart([{ v: 1 }], { coord: Coord.polar() })
    .mark(() =>
      layer({ effect: Effect.blur(2) }, [
        rect({ w: 10, h: 10, fill: "red" }),
        rect({ x: 20, w: 10, h: 10, fill: "blue" }),
      ])
    )
    .toDisplayList({ w: 100, h: 100 });
  const g = all(dl.items).filter((i: any) => i.filter !== undefined);
  check(
    "one blur group holding both shapes, under polar",
    g.length === 1 &&
      tags(g[0].filter).join() === "feGaussianBlur" &&
      g[0].children.length === 2,
    dl.items
  );
}

console.log("# a filter region inside a coordinate space holds what it filters");
{
  const dl = await chart(
    [
      { k: "a", v: 3 },
      { k: "b", v: 5 },
    ],
    { coord: Coord.polar(), w: 200, h: 200 }
  )
    .flow(spread({ by: "k", dir: "x" }))
    .mark(rect({ h: "v", fill: "steelblue", effect: Effect.grayscale }))
    .toDisplayList({ w: 300, h: 300 });
  const filtered = all(dl.items).filter((i: any) => i.filter !== undefined);
  // Each wedge's path points, all inside its group's region.
  const inside = filtered.every((g: any) => {
    const { x, y, w, h } = g.filter.region;
    const pts = all(g.children)
      .filter((i: any) => i.kind === "path")
      .flatMap((p: any) =>
        [...p.d.matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)].map((m) => [+m[1], +m[2]])
      );
    return (
      pts.length > 0 &&
      pts.every(
        ([px, py]: number[]) =>
          px >= x - 0.5 && px <= x + w + 0.5 && py >= y - 0.5 && py <= y + h + 0.5
      )
    );
  });
  check(
    "each wedge's points lie inside its filter region",
    filtered.length === 2 && inside,
    filtered.map((g: any) => g.filter.region)
  );
}

console.log("# a compositor inside a coordinate space");
{
  // The coord bake stops at a compositor too: it composites its operands
  // rather than drawing each one on its own.
  const dl = await chart([{ v: 1 }], { coord: Coord.polar() })
    .mark(() =>
      intersect([
        rect({ w: 10, h: 10, fill: "red" }),
        rect({ x: 5, w: 10, h: 10, fill: "blue" }),
      ])
    )
    .toDisplayList({ w: 100, h: 100 });
  const kinds = all(dl.items).map((i: any) => i.kind);
  check(
    "the operands draw as one composite, not two shapes",
    kinds.includes("composite") || kinds.filter((k: string) => k === "path" || k === "rect").length === 1,
    kinds
  );
}

console.log("# each member's chain of SVG primitives");
{
  const dl = await layer([
    rect({ w: 10, h: 10, effect: Effect.shadow }),
    rect({ w: 10, h: 10, effect: Effect.blur(2) }),
    rect({ w: 10, h: 10, effect: Effect.roughen }),
    rect({ w: 10, h: 10, effect: Effect.grain }),
    rect({ w: 10, h: 10, effect: Effect.threshold }),
  ]).toDisplayList({ w: 100, h: 100 });
  const [shadow, blur, roughen, grain, threshold] = groups(dl).map(
    (g: any) => g.filter
  );
  check(
    "shadow: blur, offset, flood, composite, merge under the drawing",
    tags(shadow).join() ===
      "feGaussianBlur,feOffset,feFlood,feComposite,feMerge" &&
      shadow.primitives[1].attrs.dy === 2 &&
      shadow.primitives[0].attrs.stdDeviation === 4 &&
      shadow.primitives[4].children.at(-1).attrs.in === "SourceGraphic",
    shadow
  );
  check(
    "blur: one feGaussianBlur of the radius",
    tags(blur).join() === "feGaussianBlur" &&
      blur.primitives[0].attrs.stdDeviation === 2,
    blur
  );
  check(
    "roughen: seeded turbulence displacing the drawing",
    tags(roughen).join() === "feTurbulence,feDisplacementMap" &&
      roughen.primitives[0].attrs.seed === 1 &&
      roughen.primitives[1].attrs.scale === 4,
    roughen
  );
  check(
    "grain: noise kept inside the drawing",
    tags(grain).join() === "feTurbulence,feColorMatrix,feComposite,feMerge" &&
      grain.primitives[2].attrs.in2 === "SourceGraphic",
    grain
  );
  check(
    "threshold: coverage over white paper, cut to two levels",
    tags(threshold)[0] === "feFlood" &&
      threshold.primitives.some(
        (p: any) =>
          p.tag === "feComponentTransfer" &&
          p.children[0].attrs.tableValues === "0 1"
      ) &&
      tags(threshold).at(-1) === "feMerge",
    threshold
  );
}

console.log("# a list is one chain in one filter, in order");
{
  const dl = await layer([
    rect({ w: 10, h: 10, effect: [Effect.roughen(), Effect.shadow()] }),
    rect({ x: 20, w: 10, h: 10, effect: [Effect.shadow] }),
    rect({ x: 40, w: 10, h: 10, effect: Effect.shadow }),
  ]).toDisplayList({ w: 100, h: 100 });
  const [chain, listOfOne, one] = groups(dl).map((g: any) => g.filter);
  check(
    "roughen's result is what the shadow reads",
    tags(chain).join() ===
      "feTurbulence,feDisplacementMap,feGaussianBlur,feOffset,feFlood,feComposite,feMerge" &&
      chain.primitives[1].attrs.result === "e0" &&
      chain.primitives[2].attrs.in === "e0",
    chain
  );
  check(
    "a list of one is the effect alone",
    JSON.stringify(listOfOne.primitives) === JSON.stringify(one.primitives),
    [listOfOne, one]
  );
}

console.log("# the filter region covers the box and what the effect reaches");
{
  const dl = await layer([
    rect({ x: 10, y: 10, w: 30, h: 20, effect: Effect.shadow({ y: 6, blur: 2 }) }),
    rect({ x: 50, y: 10, w: 30, h: 0, effect: Effect.roughen }),
  ]).toDisplayList({ w: 100, h: 100 });
  const [shadow, flat] = groups(dl).map((g: any) => g.filter.region);
  const bar = groups(dl)[0].children[0];
  check(
    "a shadow's region holds its offset and blur around the box",
    shadow.x <= bar.x - 12 &&
      shadow.y <= bar.y - 12 &&
      shadow.x + shadow.w >= bar.x + bar.w + 12 &&
      shadow.y + shadow.h >= bar.y + bar.h + 12,
    { shadow, bar }
  );
  check(
    "a flat shape keeps a region with height, so it does not vanish",
    flat.h > 0,
    flat
  );
}

console.log("# the filter region holds the outline drawn past the box");
{
  const wide = (effect: any) =>
    layer([
      rect({
        x: 50,
        y: 50,
        w: 40,
        h: 40,
        stroke: "blue",
        strokeWidth: 20,
        effect,
      }),
    ]).toDisplayList({ w: 200, h: 200 });
  const holds = (dl: any) => {
    const g = groups(dl)[0];
    const r = g.filter.region;
    const box = g.children[0];
    return (
      r.x <= box.x - 10 &&
      r.y <= box.y - 10 &&
      r.x + r.w >= box.x + box.w + 10 &&
      r.y + r.h >= box.y + box.h + 10
    );
  };
  check(
    "a 20 px stroke under grayscale keeps its outer 10 px",
    holds(await wide(Effect.grayscale)),
    groups(await wide(Effect.grayscale))[0].filter.region
  );
  const outlined = await layer({ effect: Effect.grayscale }, [
    rect({ x: 50, y: 50, w: 40, h: 40, stroke: "blue", strokeWidth: 20 }),
  ]).toDisplayList({ w: 200, h: 200 });
  const g = groups(outlined)[0];
  check(
    "a layer's region holds the outline of a node under it",
    g.filter.region.w >= 40 + 20,
    g.filter.region
  );
}

console.log("# an effect never moves a box, an axis or a label");
{
  const rows = [
    { k: "a", v: 28 },
    { k: "b", v: 55 },
    { k: "c", v: 43 },
  ];
  const drawn = async (effect?: any) =>
    layer(effect === undefined ? {} : { effect }, [
      chart(rows, { w: 200, h: 120 })
        .flow(spread({ by: "k", dir: "x", spacing: 10 }))
        .mark(
          rect({ h: "v", ...(effect === undefined ? {} : { effect }) }).label(
            "v"
          )
        ),
    ]).toDisplayList({ w: 300, h: 200 });
  /** The geometry of every leaf item, with filters set aside. */
  const geometry = (dl: any) =>
    JSON.stringify(
      all(dl.items)
        .filter((i: any) => i.kind !== "group")
        .map(({ id: _id, ...i }: any) => i)
    );
  const plain = geometry(await drawn());
  for (const [name, effect] of [
    ["shadow", Effect.shadow()],
    ["blur", Effect.blur(3)],
    ["roughen and threshold", [Effect.roughen(), Effect.threshold()]],
    ["grain", Effect.grain()],
  ] as const)
    check(`${name}: every item is where it is with no effect`, geometry(await drawn(effect)) === plain);
}

console.log("# a mark's effect leaves its label unfiltered");
{
  const rows = [
    { k: "a", v: 28 },
    { k: "b", v: 55 },
  ];
  const labelFiltered = (dl: any) =>
    all(dl.items)
      .filter((i: any) => i.filter !== undefined)
      .some((g: any) => all(g.children).some((i: any) => i.kind === "text"));
  const mark = () => rect({ h: "v", effect: Effect.blur(2) }).label("v");
  const split = await chart(rows, { w: 200, h: 120, axes: false })
    .flow(spread({ by: "k", dir: "x", spacing: 10 }))
    .mark(mark())
    .toDisplayList();
  check("under a spread, the label is outside the filter", !labelFiltered(split));
  const whole = await chart(rows.slice(0, 1), { w: 200, h: 120, axes: false })
    .mark(mark())
    .toDisplayList();
  check(
    "on the mark itself, the label is outside the filter",
    !labelFiltered(whole) &&
      all(whole.items).some((i: any) => i.filter !== undefined),
    whole.items
  );
}

console.log("# labels and tooltips are drawn in a tier of their own");
{
  const rows = [
    { k: "a", v: 28 },
    { k: "b", v: 55 },
    { k: "c", v: 43 },
  ];
  const filteredText = (dl: any) =>
    all(dl.items)
      .filter((i: any) => i.filter !== undefined)
      .flatMap((g: any) => all(g.children))
      .filter((i: any) => i.kind === "text");
  // A layer with an effect around a labeled mark, inside a chart's mark: the
  // label is in the chart's label tier, outside the layer's effect, and the
  // marks stay where they are with no effect.
  const warnings: string[] = [];
  const warn = console.warn;
  console.warn = (...a: any[]) => warnings.push(a.join(" "));
  const bars = async (effect: boolean) =>
    chart(rows, { w: 200, h: 120, axes: false })
      .flow(spread({ by: "k", dir: "y", spacing: 10 }))
      .mark(
        layer(effect ? { effect: Effect.grayscale } : {}, [
          rect({ w: "v", h: 20 }).label("k"),
        ])
      )
      .toDisplayList();
  const plain = await bars(false);
  const grey = await bars(true);
  console.warn = warn;
  const ys = (dl: any) =>
    all(dl.items)
      .filter((i: any) => i.kind === "rect")
      .map((r: any) => r.y)
      .join();
  check(
    "a layer's effect moves no mark",
    ys(grey) === ys(plain) && warnings.length === 0,
    { plain: ys(plain), grey: ys(grey), warnings }
  );
  check(
    "and leaves the label of a mark inside it unfiltered",
    filteredText(grey).length === 0 &&
      all(grey.items).filter((i: any) => i.filter !== undefined).length === 3,
    grey.items
  );
  // A layer around a whole chart filters that chart's labels: the chart's
  // label tier is inside the chart.
  const nested = await layer({ effect: Effect.grayscale }, [
    chart(rows, { w: 200, h: 120, axes: false })
      .flow(spread({ by: "k", dir: "x", spacing: 10 }))
      .mark(rect({ h: "v" }).label("v")),
  ]).toDisplayList({ w: 200, h: 120 });
  check(
    "a layer around a chart filters the chart's labels",
    filteredText(nested).length === 3,
    nested.items
  );
  // A tooltip is an overlay over the chart, never filtered.
  const container = document.createElement("div");
  document.body.appendChild(container);
  await chart(rows, { w: 200, h: 120, effect: Effect.blur(2) })
    .flow(spread({ by: "k", dir: "x", spacing: 10 }))
    .mark(rect({ h: "v" }).tooltip())
    .render(container, {});
  await settle();
  const svg = container.querySelector("svg")!;
  const bar = [...container.querySelectorAll("rect")].find(
    (r) => Number(r.getAttribute("height")) > 0
  )!;
  const box = (bar as any).getBoundingClientRect?.();
  for (const type of ["pointermove"])
    svg.dispatchEvent(
      new (globalThis as any).PointerEvent(type, {
        clientX: (box?.x ?? 0) + Number(bar.getAttribute("x") ?? 0) + 5,
        clientY: (box?.y ?? 0) + Number(bar.getAttribute("y") ?? 0) + 5,
        bubbles: true,
        pointerType: "mouse",
      })
    );
  await settle();
  const tip = [...container.querySelectorAll("rect")].find(
    (r) => r.getAttribute("stroke") === "#c9ced6"
  );
  check(
    "a chart's effect leaves its tooltip unfiltered",
    tip !== undefined && tip.closest("g[filter]") === null,
    container.innerHTML.slice(0, 2000)
  );
  container.remove();
}

console.log("# a chart's effect filters the whole figure, chrome included");
{
  const dl = await chart(
    [
      { k: "a", v: 2 },
      { k: "b", v: 5 },
    ],
    { w: 100, h: 80, effect: [Effect.roughen(), Effect.threshold()] }
  )
    .flow(spread({ by: "k", dir: "x" }))
    .mark(rect({ h: "v" }))
    .toDisplayList({ w: 200, h: 200 });
  const g = all(dl.items).filter((i: any) => i.filter !== undefined);
  const inside = g.length === 1 ? all(g[0].children) : [];
  check(
    "one filtered group, holding the bars and the axis labels",
    g.length === 1 &&
      inside.filter((i: any) => i.kind === "rect").length >= 2 &&
      inside.some((i: any) => i.kind === "text"),
    dl.items
  );
  const ink = all(dl.items).filter(
    (i: any) => i.kind !== "group" && !inside.includes(i)
  );
  check("nothing is drawn outside it", ink.length === 0, ink);
  const labeled = await chart(
    [
      { k: "a", v: 2 },
      { k: "b", v: 5 },
    ],
    { w: 100, h: 80, effect: Effect.blur(2) }
  )
    .flow(spread({ by: "k", dir: "x" }))
    .mark(rect({ h: "v" }).label("v"))
    .toDisplayList({ w: 200, h: 200 });
  const lg = all(labeled.items).filter((i: any) => i.filter !== undefined);
  const texts = (items: any[]) =>
    all(items)
      .filter((i: any) => i.kind === "text")
      .map((t: any) => t.text);
  check(
    "its labels and axes are inside it with the bars",
    lg.length === 1 &&
      ["2", "5"].every((v) => texts(lg[0].children).includes(v)) &&
      texts(labeled.items).length === texts(lg[0].children).length,
    labeled.items
  );
  const one = await chart({ w: 100, h: 80, effect: Effect.blur(2) })
    .mark(rect({ w: 10, h: 10 }))
    .toDisplayList({ w: 200, h: 200 });
  check(
    "chart({ effect }) alone is read as options, not data",
    all(one.items).some((i: any) => i.filter !== undefined),
    one.items
  );
}

console.log("# filter ids are unique across the page");
{
  const a = document.createElement("div");
  const b = document.createElement("div");
  document.body.append(a, b);
  for (const c of [a, b])
    await layer([rect({ w: 10, h: 10, effect: Effect.shadow })]).render(c, {
      w: 50,
      h: 50,
    });
  await settle();
  const ida = a.querySelector("filter")?.id;
  const idb = b.querySelector("filter")?.id;
  check(
    "two charts' identical filters have their own ids",
    !!ida && !!idb && ida !== idb,
    [ida, idb]
  );
  check(
    "the DOM def holds the primitives",
    a.querySelector("filter feOffset")?.getAttribute("dy") === "2",
    a.innerHTML
  );
  a.remove();
  b.remove();
}

console.log("# a bad strategy is an error");
{
  let threw = false;
  try {
    await layer([
      rect({ w: 10, h: 10, effect: { kind: "sepia" } }),
    ]).toDisplayList({ w: 100, h: 100 });
  } catch {
    threw = true;
  }
  check("unknown kind throws", threw);
  let blurThrew = false;
  try {
    await layer([
      rect({ w: 10, h: 10, effect: { kind: "blur" } }),
    ]).toDisplayList({ w: 100, h: 100 });
  } catch {
    blurThrew = true;
  }
  check("blur without a radius throws", blurThrew);
}

console.log("# the wire");
{
  const built = layer([rect({ w: 10, h: 10, effect: Effect.grayscale })]);
  const ir = await Serialize.toJSON(built);
  const json = JSON.stringify(ir);
  check(
    "effect crosses as its strategy object",
    json.includes('"effect":{"kind":"grayscale"}'),
    json
  );
  const list = layer([
    rect({ w: 10, h: 10, effect: [Effect.roughen({ amount: 3 }), Effect.blur(2)] }),
  ]);
  const listIr = await Serialize.toJSON(list);
  const listJson = JSON.stringify(listIr);
  check(
    "a list crosses as a list of strategy objects",
    listJson.includes(
      '"effect":[{"kind":"roughen","amount":3},{"kind":"blur","radius":2}]'
    ),
    listJson
  );
  const back = await Serialize.buildIR(listIr).toDisplayList({ w: 100, h: 100 });
  check(
    "and renders back to the same chain",
    tags(groups(back)[0].filter).join() ===
      "feTurbulence,feDisplacementMap,feGaussianBlur",
    groups(back)
  );
  const chartIr = await Serialize.toJSON(
    chart([{ v: 1 }], { effect: [Effect.roughen(), Effect.blur(2)] }).mark(
      rect({ w: 10, h: "v" })
    )
  );
  let chartBack: any;
  try {
    chartBack = await Serialize.buildIR(chartIr).toDisplayList({
      w: 100,
      h: 100,
    });
  } catch (e) {
    chartBack = e;
  }
  check(
    "a chart's list renders back to the same chain",
    !(chartBack instanceof Error) &&
      tags(groups(chartBack)[0].filter).join() ===
        "feTurbulence,feDisplacementMap,feGaussianBlur",
    chartBack instanceof Error ? chartBack.message : JSON.stringify(chartIr)
  );
}

report();
