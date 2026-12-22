// Anchors: `.anchors({ ... })` hangs named sets of hidden marks off a mark, for
// connectors to end on, and `selectAll("nodes").in` selects one set of them.
import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import {
  chart,
  createName,
  flow,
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
  Curve,
  fr,
} from "../../src/lib";
import { energyNodes, energyLinks } from "../../src/data/energySankey";

const meta: Meta = { title: "Forward Syntax/Anchors" };
export default meta;

// ── The energy sankey ───────────────────────────────────────────────────────
// Nodes { name, depth, value } and links { id, source, target, value,
// sourceOrder, targetOrder }, in d3-sankey's column layout. A y stack counts up,
// so its links are sorted from the bottom row to the top one.
export const EnergySankey: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Energy Sankey",
      description:
        "Where the UK's energy could come from and go in 2050, with each flow as a ribbon as wide as its energy, stacked on the nodes it leaves and enters.",
    },
  },
  render: () => {
    const container = initializeContainer();

    chart(energyNodes, { axes: false, legend: false })
      .flow(
        spread({ by: "depth", dir: "x", spacing: 110, alignment: "middle" }),
        spread({ by: "name", dir: "y", spacing: 10 })
      )
      .mark(
        rect({ w: 12, h: "value", fill: "#555" })
          .anchors({
            in: flow(
              join(energyLinks, { on: { name: "target" } }),
              stack({ by: field("id").sort("sourceOrder", "desc"), dir: "y" })
            ).anchor({ at: "x-start", size: "value" }),
            out: flow(
              join(energyLinks, { on: { name: "source" } }),
              stack({ by: field("id").sort("targetOrder", "desc"), dir: "y" })
            ).anchor({ at: "x-end", size: "value" }),
          })
          .label("name", { placement: "outset-right", font: { size: 10 } })
          .name("nodes")
      )
      .layer(
        chart([selectAll("nodes").out, selectAll("nodes").in])
          .flow(group({ by: "id" }))
          .mark(ribbon({ fill: "source", opacity: 0.45 }))
      )
      .render(container, { w: 1100, h: 600 });

    return container;
  },
};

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

// ── Sankeys ─────────────────────────────────────────────────────────────────
// One function of its data and of the sinks' alignment, so every alignment is
// the same code. Its nodes are named with a token of its own, so two sankeys
// in one layer do not read each other's.
const sankey = (
  { nodes, links }: { nodes: Node[]; links: object[] },
  alignment: "start" | "middle" | "end",
  spacing = 100
) => {
  const bars = createName("bars");
  return chart(nodes, { axes: false })
    .flow(
      spread({ by: "depth", dir: "x", spacing, alignment: "middle" }),
      spread({ by: "name", dir: "y", spacing: 10 })
    )
    .mark(
      rect({ w: 12, h: "value", fill: "#555" })
        .anchors({
          in: flow(
            join(links, { on: { name: "target" } }),
            stack({ by: field("id").sort("sourceOrder", "desc"), dir: "y" })
          ).anchor({ at: "x-start", size: "value", alignment }),
          out: flow(
            join(links, { on: { name: "source" } }),
            stack({ by: field("id").sort("targetOrder", "desc"), dir: "y" })
          ).anchor({ at: "x-end", size: "value", alignment }),
        })
        .name(bars)
    )
    .layer(
      chart([selectAll(bars).out, selectAll(bars).in])
        .flow(group({ by: "id" }))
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

// D takes in 7 and sends out 5: its out anchors leave slack, placed by the
// sinks' alignment. The default is "start", from the node's 0.
export const SlackStart: StoryObj = {
  render: () => show(sankey(small, "start"), { w: 500, h: 300 }),
};

export const SlackMiddle: StoryObj = {
  render: () => show(sankey(small, "middle"), { w: 500, h: 300 }),
};

export const SlackEnd: StoryObj = {
  render: () => show(sankey(small, "end"), { w: 500, h: 300 }),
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
    const day = rect({ w: "count", h: 6, fill: "#555" })
      .anchors({
        down: flow(stack({ by: "emotion", dir: "x" })).anchor({
          at: "y-start",
          size: "count",
          alignment: "middle",
        }),
      })
      .name("days");
    const emotion = rect({ w: "count", h: 6, fill: "emotion" })
      .anchors({
        up: flow(stack({ by: "day", dir: "x" })).anchor({
          at: "y-end",
          size: "count",
          alignment: "middle",
        }),
      })
      .name("emotions");

    return show(
      layer([
        spread({ dir: "y", spacing: 140 }, [
          chart(feelings, { axes: false }) // { id, day, emotion, count }
            .flow(spread({ by: "day", dir: "x", spacing: 16 }))
            .mark(day),
          chart(feelings, { axes: false })
            .flow(spread({ by: "emotion", dir: "x", spacing: 16 }))
            .mark(emotion),
        ]),
        chart([selectAll("days").down, selectAll("emotions").up])
          .flow(group({ by: "id" }))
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
  { id: "clean", col: 1 },
  { id: "sum", col: 2 },
];
const port = (id: string, p: string) => ({ id, port: p, key: `${id}.${p}` });
const inPorts = [
  port("mix", "a"),
  port("mix", "b"),
  port("clean", "x"),
  port("clean", "k"),
  port("sum", "a"),
  port("sum", "b"),
];
const outPorts = [
  port("seed", "out"),
  port("read", "out"),
  port("mix", "out"),
  port("mix", "carry"),
  port("clean", "out"),
  port("sum", "out"),
];
// edges: { from, to } hold port keys such as "mix.a"
const edges = [
  { from: "seed.out", to: "mix.a" },
  { from: "read.out", to: "mix.b" },
  { from: "read.out", to: "clean.x" },
  { from: "mix.out", to: "sum.a" },
  { from: "mix.carry", to: "sum.b" },
  { from: "clean.out", to: "sum.b" },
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
          rect({ w: 100, h: 90, fill: "#ddd" })
            .anchors({
              in: flow(
                join(inPorts, { on: "id" }),
                spread({ by: "port", dir: "y", spacing: 0 })
              ).anchor({ at: "x-start", size: fr(1) }),
              out: flow(
                join(outPorts, { on: "id" }),
                spread({ by: "port", dir: "y", spacing: 0 })
              ).anchor({ at: "x-end", size: fr(1) }),
            })
            .name("boxes")
        )
        .layer(
          chart(edges)
            .flow(
              resolve(["from"], { from: selectAll("boxes").out, key: "key" }),
              resolve(["to"], { from: selectAll("boxes").in, key: "key" })
            )
            .mark(line({ from: "from", to: "to", curve: Curve.bezier() }))
        ),
      { w: 800, h: 420 }
    ),
};

// ── Two sankeys side by side ───────────────────────────────────────────────
// Each ribbon tier reads only its own chart's nodes: `sankey` names them with a
// token it makes. A string name would find the nodes of both.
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
