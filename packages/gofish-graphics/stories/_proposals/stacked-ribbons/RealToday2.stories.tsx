// Experiment, round 2: the node's link ends as ORDINARY nested charts in the
// node's mark, composed by GoFish's existing rules (spread, layer, align),
// and the ends reached through their node. Not shipped; findings feed the
// stacked-ribbons proposal.
import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../../helper";
import {
  chart,
  spread,
  stack,
  rect,
  blank,
  ribbon,
  selectAll,
  group,
  layer,
  join,
  field,
  enclose,
  Constraint,
  createMark,
  createName,
  ref,
  resolve,
  line,
  circle,
  text,
  Curve,
  fr,
  Shape,
  Coord,
} from "../../../src/lib";
import { energy } from "../../../src/data/energy";

const meta: Meta = { title: "Proposals/Stacked Ribbons/Real Today 2" };
export default meta;

const gray = "#888";
const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

type Node = { name: string; depth: number; value?: number };
type Link = { id: string; source: string; target: string; value: number };

// The small lossy graph: D takes in 7 and sends out 5.
const links: Link[] = [
  { id: "a-c", source: "A", target: "C", value: 5 },
  { id: "a-d", source: "A", target: "D", value: 3 },
  { id: "b-c", source: "B", target: "C", value: 2 },
  { id: "b-d", source: "B", target: "D", value: 4 },
  { id: "c-e", source: "C", target: "E", value: 4 },
  { id: "c-f", source: "C", target: "F", value: 3 },
  { id: "d-e", source: "D", target: "E", value: 2 },
  { id: "d-f", source: "D", target: "F", value: 3 },
];
const depthOf: Record<string, number> = { A: 0, B: 0, C: 1, D: 1, E: 2, F: 2 };
const nodeValue = (name: string, ls: Link[]) =>
  Math.max(
    sum(ls.filter((l) => l.source === name).map((l) => l.value)),
    sum(ls.filter((l) => l.target === name).map((l) => l.value))
  );
const nodes: Node[] = Object.keys(depthOf).map((name) => ({
  name,
  depth: depthOf[name],
  value: nodeValue(name, links),
}));

// The far node's row within its column, as a fraction (0 top, 1 bottom).
const rankIn = (ns: Node[]) => {
  const cols: Record<number, string[]> = {};
  for (const n of ns) (cols[n.depth] ??= []).push(n.name);
  const r: Record<string, number> = {};
  for (const col of Object.values(cols))
    col.forEach((n, i) => (r[n] = col.length > 1 ? i / (col.length - 1) : 0.5));
  return r;
};

// The two end tables, keyed by the node the end sits on.
const endTables = (ns: Node[], ls: Link[]) => {
  const rank = rankIn(ns);
  return {
    outs: ls.map((l) => ({ ...l, name: l.source, far: rank[l.target] })),
    ins: ls.map((l) => ({ ...l, name: l.target, far: rank[l.source] })),
  };
};
// Stack runs bottom-up, the node spread top-down: far row 0 goes last.
const by = field("id").sort("far", "desc");

type GlyphOpts = {
  alignment?: "start" | "middle" | "end";
  nodeH?: boolean;
  endW?: number;
};

// E1/E2: the node glyph as a spread along x: in ends | rect | out ends.
const spreadGlyph = (
  ns: Node[],
  ls: Link[],
  { alignment, nodeH = true, endW = 0 }: GlyphOpts = {}
) => {
  const { outs, ins } = endTables(ns, ls);
  const ends = (table: object[]) =>
    chart()
      .flow(join(table, { on: "name" }), stack({ by, dir: "y" }))
      .mark(blank({ w: endW, h: "value" }).name("end"));
  return spread(
    { dir: "x", spacing: 0, ...(alignment ? { alignment } : {}) },
    [
      ends(ins),
      rect(nodeH ? { w: 12, h: "value", fill: gray } : { w: 12, fill: gray }),
      ends(outs),
    ]
  );
};

const sankey = (
  glyph: any,
  ns: Node[],
  { w = 500, h = 300, spacing = 100 } = {}
) => {
  const container = initializeContainer();
  layer([
    chart(ns)
      .flow(
        spread({ by: "depth", dir: "x", spacing }),
        spread({
          by: field("name").sort(ns.map((n) => n.name)),
          dir: "y",
          spacing: 10,
        })
      )
      .mark(glyph),
    chart(selectAll("end"))
      .flow(group({ by: "id" }))
      .mark(ribbon({ fill: "source", opacity: 0.45 })),
  ]).render(container, { w, h, axes: false, legend: false } as any);
  return container;
};

// ── E1: slack follows the spread's alignment ────────────────────────────────
export const E1SlackDefault: StoryObj = {
  render: () => sankey(spreadGlyph(nodes, links), nodes),
};
export const E1SlackStart: StoryObj = {
  render: () => sankey(spreadGlyph(nodes, links, { alignment: "start" }), nodes),
};
export const E1SlackMiddle: StoryObj = {
  render: () =>
    sankey(spreadGlyph(nodes, links, { alignment: "middle" }), nodes),
};
export const E1SlackEnd: StoryObj = {
  render: () => sankey(spreadGlyph(nodes, links, { alignment: "end" }), nodes),
};

// ── E2: the rect with no h, no node value column ────────────────────────────
const bareNodes: Node[] = nodes.map(({ name, depth }) => ({ name, depth }));
export const E2NoHeight: StoryObj = {
  render: () =>
    sankey(spreadGlyph(bareNodes, links, { nodeH: false }), bareNodes),
};

// E2 alternatives: does ANY existing composition make the node as tall as
// its longer side?
const endsOf = (table: object[], name = "end", endW = 0) =>
  chart()
    .flow(join(table, { on: "name" }), stack({ by, dir: "y" }))
    .mark(blank({ w: endW, h: "value" }).name(name));

// (i) enclose: a gray box around the two stacks.
const encloseGlyph = (
  ns: Node[],
  ls: Link[],
  alignment?: "start" | "middle" | "end"
) => {
  const { outs, ins } = endTables(ns, ls);
  return enclose({ padding: 0, fill: gray, stroke: "none" }, [
    spread(
      { dir: "x", spacing: 12, ...(alignment ? { alignment } : {}) },
      [endsOf(ins), endsOf(outs)]
    ),
  ]);
};
export const E2Enclose: StoryObj = {
  render: () => sankey(encloseGlyph(bareNodes, links), bareNodes),
};
export const E2EncloseMiddle: StoryObj = {
  render: () => sankey(encloseGlyph(bareNodes, links, "middle"), bareNodes),
};

// (ii) a layer of a rect with no h and the spread of stacks, the rect
// taking the stacks' span with Constraint.align({ y: "span" }).
const spanGlyph = (
  ns: Node[],
  ls: Link[],
  alignment?: "start" | "middle" | "end"
) => {
  const { outs, ins } = endTables(ns, ls);
  return layer([
    rect({ w: 12, fill: gray }).name("box"),
    spread(
      { dir: "x", spacing: 12, ...(alignment ? { alignment } : {}) },
      [endsOf(ins), endsOf(outs)]
    ).name("ends"),
  ]).relate(({ box, ends }: any) => [
    Constraint.align({ y: "span" }, [ends, box]),
    Constraint.align({ x: "middle" }, [ends, box]),
  ]);
};
export const E2Span: StoryObj = {
  render: () => sankey(spanGlyph(bareNodes, links), bareNodes),
};

// ── E3: the spread glyph on the energy data ─────────────────────────────────
type ELink = { source: string; target: string; value: number };
function sankeyDepths(names: string[], ls: ELink[]) {
  const depth = new Map(names.map((n) => [n, 0]));
  for (let pass = 0; pass < names.length; pass++) {
    let changed = false;
    for (const l of ls) {
      const d = depth.get(l.source)! + 1;
      if (d > depth.get(l.target)!) {
        depth.set(l.target, d);
        changed = true;
      }
    }
    if (!changed) break;
  }
  const max = Math.max(...depth.values());
  const hasOut = new Set(ls.map((l) => l.source));
  for (const n of names) if (!hasOut.has(n)) depth.set(n, max);
  return depth;
}
function orderColumns(
  names: string[],
  ls: ELink[],
  depth: Map<string, number>,
  sweeps = 4
) {
  const max = Math.max(...depth.values());
  const cols: string[][] = Array.from({ length: max + 1 }, () => []);
  for (const n of names) cols[depth.get(n)!].push(n);
  const rank = new Map<string, number>();
  const setRanks = () =>
    cols.forEach((c) =>
      c.forEach((n, i) => rank.set(n, c.length > 1 ? i / (c.length - 1) : 0.5))
    );
  setRanks();
  const bary = (n: string, dir: "in" | "out") => {
    const es = ls.filter((l) => (dir === "in" ? l.target : l.source) === n);
    if (es.length === 0) return rank.get(n)!;
    const wt = es.reduce((s, l) => s + l.value, 0);
    return (
      es.reduce(
        (s, l) => s + l.value * rank.get(dir === "in" ? l.source : l.target)!,
        0
      ) / wt
    );
  };
  for (let s = 0; s < sweeps; s++) {
    for (let d = 1; d <= max; d++) {
      const b = new Map(cols[d].map((n) => [n, bary(n, "in")]));
      cols[d].sort((a, z) => b.get(a)! - b.get(z)!);
      setRanks();
    }
    for (let d = max - 1; d >= 0; d--) {
      const b = new Map(cols[d].map((n) => [n, bary(n, "out")]));
      cols[d].sort((a, z) => b.get(a)! - b.get(z)!);
      setRanks();
    }
  }
  return cols.flat();
}
const eNames = energy.nodes.map((n) => n.name);
const eLinks: Link[] = energy.links.map((l, i) => ({
  id: `l${i}`,
  source: eNames[l.source],
  target: eNames[l.target],
  value: l.value,
}));
const eDepth = sankeyDepths(eNames, eLinks);
const eNodes: Node[] = orderColumns(eNames, eLinks, eDepth).map((name) => ({
  name,
  depth: eDepth.get(name)!,
  value: nodeValue(name, eLinks),
}));
const eBare: Node[] = eNodes.map(({ name, depth }) => ({ name, depth }));
const big = { w: 1240, h: 600, spacing: 60 };
export const E3EnergyDefault: StoryObj = {
  render: () => sankey(spreadGlyph(eNodes, eLinks), eNodes, big),
};
export const E3EnergyMiddle: StoryObj = {
  render: () =>
    sankey(spreadGlyph(eNodes, eLinks, { alignment: "middle" }), eNodes, big),
};
export const E3EnergyEnclose: StoryObj = {
  render: () => sankey(encloseGlyph(eBare, eLinks), eBare, big),
};
export const E3EnergyEncloseMiddle: StoryObj = {
  render: () => sankey(encloseGlyph(eBare, eLinks, "middle"), eBare, big),
};

// ── E4: align a child inside a layer ────────────────────────────────────────
const layerGlyph = (
  ns: Node[],
  ls: Link[],
  y: "start" | "middle" | "end"
) => {
  const { outs, ins } = endTables(ns, ls);
  return layer([
    rect({ w: 12, h: "value", fill: gray }).name("box"),
    endsOf(ins).name("ins"),
    endsOf(outs).name("outs"),
  ]).relate(({ box, ins, outs }: any) => [
    Constraint.align({ x: ["end", "start"], y }, [box, outs]),
    Constraint.align({ x: ["start", "end"], y }, [box, ins]),
  ]);
};
export const E4LayerStart: StoryObj = {
  render: () => sankey(layerGlyph(nodes, links, "start"), nodes),
};
export const E4LayerMiddle: StoryObj = {
  render: () => sankey(layerGlyph(nodes, links, "middle"), nodes),
};
export const E4LayerEnd: StoryObj = {
  render: () => sankey(layerGlyph(nodes, links, "end"), nodes),
};

// E2 (iii): enclose as a drawing clause of .relate() over the spread of ends.
const encloseRelateGlyph = (
  ns: Node[],
  ls: Link[],
  alignment?: "start" | "middle" | "end"
) => {
  const { outs, ins } = endTables(ns, ls);
  return layer([
    spread(
      { dir: "x", spacing: 12, ...(alignment ? { alignment } : {}) },
      [endsOf(ins), endsOf(outs)]
    ).name("ends"),
  ]).relate(({ ends }: any) => [
    enclose({ padding: 0, fill: gray, stroke: "none" }, [ends]),
  ]);
};
export const E2EncloseRelate: StoryObj = {
  render: () => sankey(encloseRelateGlyph(bareNodes, links), bareNodes),
};
export const E2SpanMiddle: StoryObj = {
  render: () => sankey(spanGlyph(bareNodes, links, "middle"), bareNodes),
};
export const E3EnergySpan: StoryObj = {
  render: () => sankey(spanGlyph(eBare, eLinks), eBare, big),
};
export const E3EnergySpanMiddle: StoryObj = {
  render: () => sankey(spanGlyph(eBare, eLinks, "middle"), eBare, big),
};
export const E2EncloseRelateMiddle: StoryObj = {
  render: () =>
    sankey(encloseRelateGlyph(bareNodes, links, "middle"), bareNodes),
};
export const E3EnergyEncloseRelateMiddle: StoryObj = {
  render: () => sankey(encloseRelateGlyph(eBare, eLinks, "middle"), eBare, big),
};

// ── E5: reaching the ends through their node ────────────────────────────────
// The glyph used below: E1's spread glyph, alignment middle.
const nodesChart = (ns: Node[], glyph: any) =>
  chart(ns).flow(
    spread({ by: "depth", dir: "x", spacing: 100 }),
    spread({
      by: field("name").sort(ns.map((n) => n.name)),
      dir: "y",
      spacing: 10,
    })
  ).mark(glyph);

// (a) What does an empty chart() tier chained with .layer() receive?
export const E5aLayerTierProbe: StoryObj = {
  render: () => {
    const container = initializeContainer();
    nodesChart(nodes, spreadGlyph(nodes, links, { alignment: "middle" }))
      .layer(
        chart().mark(((d: any[]) => {
          throw new Error(
            `E5a probe: the tier got ${d.length} items; item 0 is a ` +
              `${d[0]?.constructor?.name} with keys ` +
              `[${Object.keys(d[0] ?? {}).join(", ")}]; its datum is ` +
              JSON.stringify(d[0]?.datum)
          );
        }) as any)
      )
      .render(container, { w: 500, h: 300, axes: false } as any);
    return container;
  },
};

// (c) selectAll("end") from a .layer() tier chained on the nodes chart: two
// sankeys side by side, each tier selecting "end". If the name is scoped to
// its chart, each draws only its own ribbons.
const scopedSankey = (ls: Link[]) =>
  nodesChart(nodes, spreadGlyph(nodes, ls, { alignment: "middle" })).layer(
    chart(selectAll("end"))
      .flow(group({ by: "id" }))
      .mark(ribbon({ fill: "source", opacity: 0.45 }))
  );
export const E5cScoped: StoryObj = {
  render: () => {
    const container = initializeContainer();
    spread({ dir: "x", spacing: 40 }, [
      scopedSankey(links),
      scopedSankey(links.filter((l) => l.source !== "B")),
    ]).render(container, { w: 700, h: 300, axes: false, legend: false } as any);
    return container;
  },
};

// (b) A ref path through the node: each node glyph is a createMark scope
// root named with a per-node token, and each end inside it carries a token
// tagged "out:<id>" / "in:<id>". The ribbons step from the node's token to
// the end's tag: ref([nodeToken, "out:a-c"]).
const pathSankey = (
  ns: Node[],
  ls: Link[],
  probeBox = false,
  viaChart = false,
  byIndex = false
) => {
  const { outs, ins } = endTables(ns, ls);
  // byIndex: the position of each end among its node's ends, in the
  // stack's order (far, descending), for a positional path segment.
  const indexIn = (table: { id: string; name: string; far: number }[]) => {
    const r: Record<string, number> = {};
    for (const n of ns)
      table
        .filter((e) => e.name === n.name)
        .sort((a, z) => z.far - a.far)
        .forEach((e, i) => (r[e.id] = i));
    return r;
  };
  const outIx = indexIn(outs);
  const inIx = indexIn(ins);
  const nodeTok = Object.fromEntries(ns.map((n) => [n.name, createName(n.name)]));
  const ends = (rows: any[], table: object[], side: string) =>
    chart(rows)
      .flow(join(table, { on: "name" }), stack({ by, dir: "y" }))
      .mark(((rows: any[], key: any, ctx: any) =>
        blank({ w: 0, h: "value" }).name(
          createName(`${side}:${rows[0].id}`)
        )(rows, key, ctx)) as any)
      .name(createName(`${side}s`));
  // A createMark body gets its props, not the partition's rows, so the
  // node's rows are passed in and each tier takes them as its data.
  const Glyph = createMark(({ rows }: { rows: any[] }) =>
    spread({ dir: "x", spacing: 0, alignment: "middle" }, [
      ends(rows, ins, "in"),
      chart(rows)
        .mark(rect({ w: 12, h: "value", fill: gray }))
        .name(createName("box")),
      ends(rows, outs, "out"),
    ])
  );
  const container = initializeContainer();
  layer([
    nodesChart(
      ns,
      ((rows: any[], key: any, ctx: any) =>
        (Glyph({ rows }) as any).name(nodeTok[rows[0].name])(rows, key, ctx)) as any
    ),
    ...ls.map((l) =>
      ribbon({ fill: "#4190c5", opacity: 0.45 }, [
        ref(
          probeBox
            ? [nodeTok[l.source], "box"]
            : byIndex
              ? [nodeTok[l.source], "outs", 0, 0, outIx[l.id]]
              : viaChart
              ? [nodeTok[l.source], "outs", `out:${l.id}`]
              : [nodeTok[l.source], `out:${l.id}`]
        ),
        ref(
          probeBox
            ? [nodeTok[l.target], "box"]
            : byIndex
              ? [nodeTok[l.target], "ins", 0, 0, inIx[l.id]]
              : viaChart
              ? [nodeTok[l.target], "ins", `in:${l.id}`]
              : [nodeTok[l.target], `in:${l.id}`]
        ),
      ])
    ),
  ]).render(container, { w: 500, h: 300, axes: false, legend: false } as any);
  return container;
};
export const E5bPath: StoryObj = { render: () => pathSankey(nodes, links) };
export const E5bPathBox: StoryObj = {
  render: () => pathSankey(nodes, links, true),
};
export const E5bPathViaChart: StoryObj = {
  render: () => pathSankey(nodes, links, false, true),
};
export const E5bPathIndex: StoryObj = {
  render: () => pathSankey(nodes, links, false, false, true),
};
export const E5cSingle: StoryObj = {
  render: () => {
    const container = initializeContainer();
    scopedSankey(links).render(container, {
      w: 500,
      h: 300,
      axes: false,
      legend: false,
    } as any);
    return container;
  },
};
// Two charts in one layer, the second's nodes shifted by depth + 4 so they
// sit to the right; each .layer() tier selects "end".
export const E5cTwoInLayer: StoryObj = {
  render: () => {
    const container = initializeContainer();
    const shifted = nodes.map((n) => ({ ...n, depth: n.depth + 4 }));
    const second = nodesChart(
      shifted,
      spreadGlyph(shifted, links.filter((l) => l.source !== "B"), {
        alignment: "middle",
      })
    ).layer(
      chart(selectAll("end"))
        .flow(group({ by: "id" }))
        .mark(ribbon({ fill: "source", opacity: 0.45 }))
    );
    layer([scopedSankey(links), second]).render(container, {
      w: 900,
      h: 300,
      axes: false,
      legend: false,
    } as any);
    return container;
  },
};

// ── E6: named ports ─────────────────────────────────────────────────────────
const boxes = [
  { id: "seed", col: 0 },
  { id: "read", col: 0 },
  { id: "mix", col: 1 },
  { id: "scale", col: 1 },
  { id: "sum", col: 2 },
];
const port = (id: string, p: string) => ({ id, port: p, key: `${id}.${p}` });
const inPorts = [
  port("mix", "a"),
  port("mix", "b"),
  port("scale", "x"),
  port("scale", "k"),
  port("sum", "a"),
  port("sum", "b"),
];
const outPorts = [
  port("seed", "out"),
  port("read", "out"),
  port("mix", "out"),
  port("mix", "carry"),
  port("scale", "out"),
  port("sum", "out"),
];
const edges = [
  { from: "seed.out", to: "mix.a" },
  { from: "read.out", to: "mix.b" },
  { from: "mix.out", to: "scale.x" },
  { from: "mix.carry", to: "sum.b" },
  { from: "scale.out", to: "sum.b" },
  { from: "read.out", to: "sum.a" },
];

type PortMode = "default" | "between" | "around";
const portsChart = (
  table: object[],
  name: string,
  mode: PortMode,
  dot?: string
) =>
  chart({ axes: false } as any)
    .flow(
      join(table, { on: "id" }),
      spread(
        mode === "between"
          ? { by: "port", dir: "y", h: 90, spacing: fr(1), axes: false }
          : mode === "around"
            ? { by: "port", dir: "y", h: 90, spacing: 0, axes: false }
            : { by: "port", dir: "y", axes: false }
      )
    )
    .mark(
      dot === undefined
        ? blank(
            mode === "around" ? { w: 0, h: fr(1) as any } : { w: 0, h: 0 }
          ).name(name)
        : // The dot drawn in the port's own mark, centered on the port.
          layer([
            blank(
              mode === "around" ? { w: 0, h: fr(1) as any } : { w: 0, h: 0 }
            ).name(name),
            circle({ r: 3, fill: dot }).name("dot"),
          ]).relate((c: any) => [
            Constraint.align({ x: "middle", y: "middle" }, [c[name], c.dot]),
          ])
    );

// A dot on each port: a circle mark over the refs, or (dotsBy: "enclose")
// an oval enclosure around each ref.
const portsDiagram = (
  mode: PortMode,
  dotsBy: "circle" | "enclose" | "inMark" = "circle"
) => {
  const inDot = dotsBy === "inMark" ? "#e63946" : undefined;
  const outDot = dotsBy === "inMark" ? "#2a9d8f" : undefined;
  const container = initializeContainer();
  layer([
    chart(boxes)
      .flow(
        spread({ by: "col", dir: "x", spacing: 80 }),
        spread({ by: "id", dir: "y", spacing: 30 })
      )
      .mark(
        spread({ dir: "x", spacing: 0, alignment: "middle" }, [
          portsChart(inPorts, "in", mode, inDot),
          rect({ w: 100, h: 90, fill: "#e2ebf6", stroke: "#457b9d" }),
          portsChart(outPorts, "out", mode, outDot),
        ])
      ),
    chart(edges)
      .flow(
        resolve(["from"], { from: selectAll("out"), key: "key" }),
        resolve(["to"], { from: selectAll("in"), key: "key" })
      )
      .mark(
        line({ from: "from", to: "to", curve: Curve.bezier(), stroke: "#333" })
      ),
    ...(dotsBy === "inMark"
      ? []
      : dotsBy === "circle"
      ? [
          chart(selectAll("in")).mark(circle({ r: 3, fill: "#e63946" })),
          chart(selectAll("out")).mark(circle({ r: 3, fill: "#2a9d8f" })),
        ]
      : [
          chart(selectAll("in"))
            .flow(group({ by: "key" }))
            .mark(
              enclose({
                shape: Shape.oval(),
                padding: 3,
                fill: "#e63946",
                stroke: "none",
              })
            ),
          chart(selectAll("out"))
            .flow(group({ by: "key" }))
            .mark(
              enclose({
                shape: Shape.oval(),
                padding: 3,
                fill: "#2a9d8f",
                stroke: "none",
              })
            ),
        ]),
  ]).render(container, { w: 800, h: 400, axes: false, legend: false } as any);
  return container;
};
export const E6PortsDefault: StoryObj = { render: () => portsDiagram("default") };
export const E6PortsBetween: StoryObj = { render: () => portsDiagram("between") };
export const E6PortsAround: StoryObj = { render: () => portsDiagram("around") };
export const E6PortsAroundDots: StoryObj = {
  render: () => portsDiagram("around", "enclose"),
};
export const E6PortsAroundInMark: StoryObj = {
  render: () => portsDiagram("around", "inMark"),
};
export const E6PortsBetweenDots: StoryObj = {
  render: () => portsDiagram("between", "enclose"),
};

// ── E7: school days: own rows, no join ──────────────────────────────────────
const days = ["Mon", "Tue", "Wed", "Thu", "Fri"];
const emotions = ["happy", "calm", "bored", "anxious"];
const counts = [
  [5, 3, 2, 4],
  [6, 4, 3, 2],
  [3, 5, 4, 3],
  [4, 2, 5, 2],
  [8, 4, 1, 1],
];
const feelings = days.flatMap((day, i) =>
  emotions.map((emotion, j) => ({
    id: `${day}-${emotion}`,
    day,
    emotion,
    count: counts[i][j],
  }))
);
const schoolDays = (alignment?: "middle") => {
    const container = initializeContainer();
    const al = alignment ? { alignment } : {};
    const ends = (stackBy: string) =>
      chart()
        .flow(stack({ by: stackBy, dir: "x" }))
        .mark(blank({ w: "count", h: 0 }).name("end"));
    const bar = rect({ w: "count", h: 6, fill: gray });
    layer([
      spread({ dir: "y", spacing: 140 }, [
        // Top row: one bar per day, its ends under it, stacked by emotion.
        chart(feelings)
          .flow(spread({ by: "day", dir: "x", spacing: 16 }))
          .mark(spread({ dir: "y", spacing: 0, ...al }, [bar, ends("emotion")])),
        // Bottom row: one bar per emotion, its ends over it, stacked by day.
        chart(feelings)
          .flow(spread({ by: "emotion", dir: "x", spacing: 16 }))
          .mark(spread({ dir: "y", spacing: 0, ...al }, [ends("day"), bar])),
      ]),
      chart(selectAll("end"))
        .flow(group({ by: "id" }))
        .mark(ribbon({ dir: "y", fill: "emotion", opacity: 0.6 })),
    ]).render(container, { w: 600, h: 300, axes: false } as any);
    return container;
};
export const E7SchoolDays: StoryObj = { render: () => schoolDays() };
export const E7SchoolDaysMiddle: StoryObj = {
  render: () => schoolDays("middle"),
};

// ── E8: chord ───────────────────────────────────────────────────────────────
// Bostock's hair-color matrix: matrix[i][j] = flow from i to j.
const hair = ["black", "blonde", "brown", "red"];
const hairMatrix = [
  [11975, 5871, 8916, 2868],
  [1951, 10048, 2060, 6171],
  [8010, 16145, 8090, 8045],
  [1013, 990, 940, 6907],
];
// One row per end: group i's arc holds one cell per j; the chord {i, j}
// pairs cell (i, j) with cell (j, i).
const chordEnds = hair.flatMap((g, i) =>
  hair.map((t, j) => ({
    group: g,
    to: t,
    toOrder: j,
    value: hairMatrix[i][j],
    chord: [Math.min(i, j), Math.max(i, j)].join("-"),
  }))
);
const chord = (dir?: "x" | "y", ribbonInCoord = true) => {
  const container = initializeContainer();
  const arcs = chart(chordEnds)
    .flow(
      spread({
        by: field("group").sort(hair),
        dir: "x",
        spacing: 0.04,
        w: 2 * Math.PI,
        y: 160,
        h: 16,
        axes: false,
      } as any)
    )
    .mark(
      layer([
        rect({ w: "value", fill: "group" }),
        chart()
          .flow(stack({ by: field("toOrder").sort(), dir: "x" }))
          .mark(blank({ w: "value", h: 0 }).name("end")),
      ])
    );
  const ribbons = chart(selectAll("end"))
    .flow(group({ by: "chord" }))
    .mark(ribbon({ opacity: 0.6, fill: "chord", ...(dir ? { dir } : {}) }));
  (ribbonInCoord
    ? layer({ coord: Coord.clock() } as any, [arcs, ribbons])
    : layer([layer({ coord: Coord.clock() } as any, [arcs]), ribbons])
  ).render(container, { w: 420, h: 420, legend: false } as any);
  return container;
};
export const E8ChordDefault: StoryObj = { render: () => chord() };
export const E8ChordDirY: StoryObj = { render: () => chord("y") };
export const E8ChordPageSpace: StoryObj = { render: () => chord(undefined, false) };

// E4, one side only: layer([rect, outs]) with the out stack as the align
// source and the rect moved onto it.
const layerOneSide = (y: "start" | "middle" | "end") => {
  const { outs } = endTables(nodes, links);
  return layer([
    rect({ w: 12, h: "value", fill: gray }).name("box"),
    endsOf(outs).name("outs"),
  ]).relate(({ box, outs }: any) => [
    Constraint.align({ x: ["start", "end"], y }, [outs, box]),
  ]);
};
export const E4OneSideEnd: StoryObj = {
  render: () => {
    const container = initializeContainer();
    nodesChart(nodes, layerOneSide("end")).render(container, {
      w: 500,
      h: 300,
      axes: false,
    } as any);
    return container;
  },
};
export const E4OneSideMiddle: StoryObj = {
  render: () => {
    const container = initializeContainer();
    nodesChart(nodes, layerOneSide("middle")).render(container, {
      w: 500,
      h: 300,
      axes: false,
    } as any);
    return container;
  },
};
