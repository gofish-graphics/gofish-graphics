// Anchors (#47): `.anchors({ ... })` on a mark, `flow(...).anchor(...)`, and
// `anchors()`, in the syntax decided 2026-12-16. Proposal stories: each one
// is written in that syntax, with no helpers standing in for it.
import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../../helper";
import {
  chart,
  flow,
  anchors,
  spread,
  stack,
  rect,
  ribbon,
  selectAll,
  group,
  layer,
  join,
  field,
  resolve,
  line,
  circle,
  Curve,
  fr,
} from "../../../src/lib";
import { energy } from "../../../src/data/energy";

const meta: Meta = { title: "Proposals/Stacked Ribbons/Anchors" };
export default meta;

const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

// ── Data ────────────────────────────────────────────────────────────────────
// Nodes { name, depth, value } in their row order within each column, and
// links { id, source, target, value, sourceOrder, targetOrder }: the row of
// the link's source and of its target within their columns.
type Link = { id: string; source: string; target: string; value: number };
type Node = { name: string; depth: number; value: number };

const withOrders = (nodes: Node[], links: Link[]) => {
  const row = new Map<string, number>();
  const seen = new Map<number, number>();
  for (const n of nodes) {
    const i = seen.get(n.depth) ?? 0;
    row.set(n.name, i);
    seen.set(n.depth, i + 1);
  }
  return links.map((l) => ({
    ...l,
    sourceOrder: row.get(l.source)!,
    targetOrder: row.get(l.target)!,
  }));
};
const nodeValue = (name: string, links: Link[]) =>
  Math.max(
    sum(links.filter((l) => l.source === name).map((l) => l.value)),
    sum(links.filter((l) => l.target === name).map((l) => l.value))
  );

// The small lossy graph: D takes in 7 and sends out 5.
const smallLinks: Link[] = [
  { id: "a-c", source: "A", target: "C", value: 5 },
  { id: "a-d", source: "A", target: "D", value: 3 },
  { id: "b-c", source: "B", target: "C", value: 2 },
  { id: "b-d", source: "B", target: "D", value: 4 },
  { id: "c-e", source: "C", target: "E", value: 4 },
  { id: "c-f", source: "C", target: "F", value: 3 },
  { id: "d-e", source: "D", target: "E", value: 2 },
  { id: "d-f", source: "D", target: "F", value: 3 },
];
const smallDepth: Record<string, number> = {
  A: 0,
  B: 0,
  C: 1,
  D: 1,
  E: 2,
  F: 2,
};
const smallNodes: Node[] = Object.keys(smallDepth).map((name) => ({
  name,
  depth: smallDepth[name],
  value: nodeValue(name, smallLinks),
}));
const small = { nodes: smallNodes, links: withOrders(smallNodes, smallLinks) };

// d3-sankey's energy.json. Column = longest path from a source, sinks pushed
// to the last column; rows ordered by a few barycenter sweeps.
function sankeyDepths(names: string[], ls: Link[]) {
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
  ls: Link[],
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
const energyData = { nodes: eNodes, links: withOrders(eNodes, eLinks) };

// ── Sankeys ─────────────────────────────────────────────────────────────────
// The decided spelling, as one function of its data and of the sinks'
// alignment, so the default and "middle" are the same code.
const sankey = (
  { nodes, links }: { nodes: Node[]; links: object[] },
  alignment: "middle" | undefined,
  spacing = 100
) => {
  const al = alignment === undefined ? {} : { alignment };
  return chart(nodes)
    .flow(
      spread({ by: "depth", dir: "x", spacing }),
      spread({ by: "name", dir: "y", spacing: 10 })
    )
    .mark(
      rect({ w: 12, h: "value" }).anchors({
        in: flow(
          join(links, { on: { name: "target" } }),
          stack({ by: field("id").sort("sourceOrder", "desc"), dir: "y" })
        ).anchor({ at: "x-start", size: "value", ...al }),
        out: flow(
          join(links, { on: { name: "source" } }),
          stack({ by: field("id").sort("targetOrder", "desc"), dir: "y" })
        ).anchor({ at: "x-end", size: "value", ...al }),
      })
    )
    .layer(
      chart() // the nodes from the tier before
        .flow(anchors(), group({ by: "id" }))
        .mark(ribbon({ fill: "source", opacity: 0.45 }))
    );
};

const show = (
  builder: { render: (c: HTMLElement, o: object) => unknown },
  size: { w: number; h: number }
) => {
  const container = initializeContainer();
  builder.render(container, { ...size, axes: false, legend: false });
  return container;
};

export const EnergyMiddle: StoryObj = {
  render: () => show(sankey(energyData, "middle", 60), { w: 1240, h: 600 }),
};

// The default alignment: each column gets its own scale today (a stack in a
// spread slot is a scale of its own), a separate issue.
export const EnergyDefault: StoryObj = {
  render: () => show(sankey(energyData, undefined, 60), { w: 1240, h: 600 }),
};

export const SlackDefault: StoryObj = {
  render: () => show(sankey(small, undefined), { w: 500, h: 300 }),
};

export const SlackMiddle: StoryObj = {
  render: () => show(sankey(small, "middle"), { w: 500, h: 300 }),
};

// ── A node with no height ───────────────────────────────────────────────────
// The nodes table has no value column; the rect has no h.
export const NodeNoHeight: StoryObj = {
  render: () =>
    show(
      chart(smallNodes.map(({ name, depth }) => ({ name, depth })))
        .flow(
          spread({ by: "depth", dir: "x", spacing: 100 }),
          spread({ by: "name", dir: "y", spacing: 10 })
        )
        .mark(
          rect({ w: 12 }).anchors({
            in: flow(
              join(small.links, { on: { name: "target" } }),
              stack({ by: field("id").sort("sourceOrder", "desc"), dir: "y" })
            ).anchor({ at: "x-start", size: "value", alignment: "middle" }),
            out: flow(
              join(small.links, { on: { name: "source" } }),
              stack({ by: field("id").sort("targetOrder", "desc"), dir: "y" })
            ).anchor({ at: "x-end", size: "value", alignment: "middle" }),
          })
        )
        .layer(
          chart()
            .flow(anchors(), group({ by: "id" }))
            .mark(ribbon({ fill: "source", opacity: 0.45 }))
        ),
      { w: 500, h: 300 }
    ),
};

// ── School days: the nodes are drawn from the link rows ─────────────────────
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

export const SchoolDays: StoryObj = {
  render: () => {
    const day = rect({ w: "count", h: 6 })
      .anchors({
        down: flow(stack({ by: "emotion", dir: "x" })).anchor({
          at: "y-start",
          size: "count",
          alignment: "middle",
        }),
      })
      .name("bars");
    const emotion = rect({ w: "count", h: 6 })
      .anchors({
        up: flow(stack({ by: "day", dir: "x" })).anchor({
          at: "y-end",
          size: "count",
          alignment: "middle",
        }),
      })
      .name("bars");

    return show(
      layer([
        spread({ dir: "y", spacing: 140 }, [
          chart(feelings) // { id, day, emotion, count }
            .flow(spread({ by: "day", dir: "x", spacing: 16 }))
            .mark(day),
          chart(feelings)
            .flow(spread({ by: "emotion", dir: "x", spacing: 16 }))
            .mark(emotion),
        ]),
        chart(selectAll("bars"))
          .flow(anchors(), group({ by: "id" }))
          .mark(ribbon({ dir: "y", fill: "emotion", opacity: 0.6 })),
      ]),
      { w: 560, h: 320 }
    );
  },
};

// ── Named ports ─────────────────────────────────────────────────────────────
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
// edges: { from, to } hold port keys such as "mix.a"
const edges = [
  { from: "seed.out", to: "mix.a" },
  { from: "read.out", to: "mix.b" },
  { from: "mix.out", to: "scale.x" },
  { from: "mix.carry", to: "sum.b" },
  { from: "scale.out", to: "sum.b" },
  { from: "read.out", to: "sum.a" },
];

export const Ports: StoryObj = {
  render: () =>
    show(
      chart(boxes)
        .flow(
          spread({ by: "col", dir: "x", spacing: 130 }),
          spread({ by: "id", dir: "y", spacing: 40 })
        )
        .mark(
          rect({ w: 100, h: 90 }).anchors({
            in: flow(
              join(inPorts, { on: "id" }),
              spread({ by: "port", dir: "y", spacing: 0 })
            ).anchor({ at: "x-start", size: fr(1) }),
            out: flow(
              join(outPorts, { on: "id" }),
              spread({ by: "port", dir: "y", spacing: 0 })
            ).anchor({ at: "x-end", size: fr(1) }),
          }).name("boxes")
        )
        .layer(
          chart(edges)
            .flow(
              resolve(["from"], { from: anchors("out"), key: "key" }),
              resolve(["to"], { from: anchors("in"), key: "key" })
            )
            .mark(line({ from: "from", to: "to", curve: Curve.bezier() }))
        )
        // The dots read the boxes by name: a tier is given the marks of
        // the tier before it, which here are the edges. Today this draws one
        // circle at the origin, not one per anchor (#1493).
        .layer(chart(selectAll("boxes")).flow(anchors()).mark(circle({ r: 3 }))),
      { w: 800, h: 420 }
    ),
};

// ── Two sankeys in one layer: the anchors do not leak ──────────────────────
// Before, `selectAll("end")` in each chart's ribbon tier found both charts'
// ends. `anchors()` reads only the marks its tier was given.
const small2Links: Link[] = [
  { id: "a-c", source: "A", target: "C", value: 2 },
  { id: "a-d", source: "A", target: "D", value: 6 },
  { id: "b-c", source: "B", target: "C", value: 5 },
  { id: "b-d", source: "B", target: "D", value: 1 },
  { id: "c-e", source: "C", target: "E", value: 3 },
  { id: "c-f", source: "C", target: "F", value: 4 },
  { id: "d-e", source: "D", target: "E", value: 5 },
  { id: "d-f", source: "D", target: "F", value: 2 },
];
const small2Nodes: Node[] = Object.keys(smallDepth).map((name) => ({
  name,
  depth: smallDepth[name],
  value: nodeValue(name, small2Links),
}));
const small2 = {
  nodes: small2Nodes,
  links: withOrders(small2Nodes, small2Links),
};

export const TwoSankeys: StoryObj = {
  render: () =>
    show(
      spread({ dir: "x", spacing: 80 }, [
        sankey(small, "middle", 80),
        sankey(small2, "middle", 80),
      ]),
      { w: 900, h: 300 }
    ),
};

// The same ports with the two general rules the plain flow runs into worked
// around by options: the nested chart draws no axes, and the port spread is
// as tall as the box, so each port takes an equal share of its height.
export const PortsWithRoom: StoryObj = {
  render: () =>
    show(
      chart(boxes)
        .flow(
          spread({ by: "col", dir: "x", spacing: 130 }),
          spread({ by: "id", dir: "y", spacing: 40 })
        )
        .mark(
          rect({ w: 100, h: 90 }).anchors({
            in: chart({ axes: false })
              .flow(
                join(inPorts, { on: "id" }),
                spread({ by: "port", dir: "y", spacing: 0, h: 90 })
              )
              .anchor({ at: "x-start", size: fr(1) }),
            out: chart({ axes: false })
              .flow(
                join(outPorts, { on: "id" }),
                spread({ by: "port", dir: "y", spacing: 0, h: 90 })
              )
              .anchor({ at: "x-end", size: fr(1) }),
          })
        )
        .layer(
          chart(edges)
            .flow(
              resolve(["from"], { from: anchors("out"), key: "key" }),
              resolve(["to"], { from: anchors("in"), key: "key" })
            )
            .mark(line({ from: "from", to: "to", curve: Curve.bezier() }))
        ),
      { w: 800, h: 420 }
    ),
};
