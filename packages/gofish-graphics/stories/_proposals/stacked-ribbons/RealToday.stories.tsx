// Experiment: how far does TODAY's public API draw a sankey whose link ends
// are laid out by a real `stack` in a real flow (no emulation, no
// hand-computed positions)? Not shipped; findings feed the stacked-ribbons
// proposal.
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
  Baseline,
} from "../../../src/lib";
import { energy } from "../../../src/data/energy";

const meta: Meta = { title: "Proposals/Stacked Ribbons/Real Today" };
export default meta;

// A small made-up graph: 6 nodes in 3 columns, 8 links.
const links = [
  { id: "a-c", source: "A", target: "C", value: 5 },
  { id: "a-d", source: "A", target: "D", value: 3 },
  { id: "b-c", source: "B", target: "C", value: 2 },
  { id: "b-d", source: "B", target: "D", value: 4 },
  { id: "c-e", source: "C", target: "E", value: 4 },
  { id: "c-f", source: "C", target: "F", value: 3 },
  { id: "d-e", source: "D", target: "E", value: 2 },
  { id: "d-f", source: "D", target: "F", value: 5 },
];
const depthOf: Record<string, number> = { A: 0, B: 0, C: 1, D: 1, E: 2, F: 2 };
const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);
const nodes = Object.keys(depthOf).map((name) => ({
  name,
  depth: depthOf[name],
  value: Math.max(
    sum(links.filter((l) => l.source === name).map((l) => l.value)),
    sum(links.filter((l) => l.target === name).map((l) => l.value))
  ),
}));

const gray = "#888";

type Node = { name: string; depth: number; value?: number };
type LinkRow = { id: string; source: string; target: string; value: number };

// The far node's row within its column, as a fraction (0 top, 1 bottom), for
// ordering the ends. Nodes are listed column by column, top to bottom.
const rankIn = (ns: Node[]) => {
  const cols: Record<number, string[]> = {};
  for (const n of ns) (cols[n.depth] ??= []).push(n.name);
  const r: Record<string, number> = {};
  for (const col of Object.values(cols))
    col.forEach((n, i) => (r[n] = col.length > 1 ? i / (col.length - 1) : 0.5));
  return r;
};

type Opts = {
  nodes?: Node[];
  links?: LinkRow[];
  ordered?: boolean; // order each stack by the far node's row
  nodeH?: boolean; // rect h: "value" (false: no h at all)
  amount?: string; // name of the link amount column
  outStack?: Record<string, unknown>; // extra stack options on the out side
  w?: number;
  h?: number;
  spacing?: number;
  // Every stack centered on the node (`Baseline.middle()`), the node rect
  // drawn as a one-part centered stack too.
  centered?: boolean;
};

const sankey = ({
  nodes: ns = nodes,
  links: ls = links,
  ordered = false,
  nodeH = true,
  amount = "value",
  outStack = {},
  w = 500,
  h = 300,
  spacing = 100,
  centered = false,
}: Opts = {}) => {
  const container = initializeContainer();
  const rank = rankIn(ns);
  const rename = (l: LinkRow) => {
    const { value, ...rest } = l;
    return { ...rest, [amount]: value };
  };
  // The two end tables, keyed by the node the end sits on; `far` is the
  // row of the node at the other end.
  const outs = ls.map((l) => ({ ...rename(l), name: l.source, far: rank[l.target] }));
  const ins = ls.map((l) => ({ ...rename(l), name: l.target, far: rank[l.source] }));
  // Stack runs bottom-up while the node spread runs top-down, so the far
  // node highest up (row 0) goes last in the stack.
  const by = ordered ? field("id").sort("far", "desc") : "id";
  const mid = centered ? { baseline: Baseline.middle() } : {};
  const nodeRect = rect(
    nodeH ? { w: 12, h: "value", fill: gray } : { w: 12, fill: gray }
  );
  layer([
    chart(ns)
      .flow(
        spread({ by: "depth", dir: "x", spacing }),
        spread({ by: field("name").sort(ns.map((n) => n.name)), dir: "y", spacing: 10 })
      )
      .mark(
        layer([
          centered
            ? chart()
                .flow(stack({ by: "name", dir: "y", ...mid }))
                .mark(nodeRect)
            : nodeRect,
          chart()
            .flow(
              join(outs, { on: "name" }),
              stack({ by, dir: "y", ...mid, ...outStack })
            )
            .mark(blank({ w: 12, h: amount }).name("end")),
          chart()
            .flow(join(ins, { on: "name" }), stack({ by, dir: "y", ...mid }))
            .mark(blank({ w: 12, h: amount }).name("end")),
        ])
      ),
    chart(selectAll("end"))
      .flow(group({ by: "id" }))
      .mark(ribbon({ fill: "source", opacity: 0.45 })),
  ]).render(container, { w, h, axes: false, legend: false } as any);
  return container;
};

// Attempt 1, the "pull" spelling, ends in data order.
export const Pull: StoryObj = { render: () => sankey() };

// (e) Ends ordered by the far node's row.
export const Ordered: StoryObj = { render: () => sankey({ ordered: true }) };

// (b) The link amount in its own column `flow` instead of `value`.
export const FlowColumn: StoryObj = {
  render: () => sankey({ ordered: true, amount: "flow" }),
};

// (f) No node value: the rect has no h.
export const NoNodeHeight: StoryObj = {
  render: () =>
    sankey({
      ordered: true,
      nodeH: false,
      nodes: nodes.map(({ name, depth }) => ({ name, depth })),
    }),
};

// (g) D takes in 7 but sends out only 5: where does the slack go?
const lossy = links.map((l) => (l.id === "d-f" ? { ...l, value: 3 } : l));
const lossyNodes = Object.keys(depthOf).map((name) => ({
  name,
  depth: depthOf[name],
  value: Math.max(
    sum(lossy.filter((l) => l.source === name).map((l) => l.value)),
    sum(lossy.filter((l) => l.target === name).map((l) => l.value))
  ),
}));
export const Slack: StoryObj = {
  render: () => sankey({ ordered: true, links: lossy, nodes: lossyNodes }),
};

// (g) The same, with `baseline` on the out stack.
export const SlackBaselineEnd: StoryObj = {
  render: () =>
    sankey({
      ordered: true,
      links: lossy,
      nodes: lossyNodes,
      outStack: { baseline: Baseline.end() },
    }),
};
export const SlackBaselineMiddle: StoryObj = {
  render: () =>
    sankey({
      ordered: true,
      links: lossy,
      nodes: lossyNodes,
      outStack: { baseline: Baseline.middle() },
    }),
};

// (b) Node `value` = in + out (twice the ends), links in their own `flow`
// column: do the two units get one pixels-per-unit?
const doubled = nodes.map((n) => ({
  ...n,
  value:
    sum(links.filter((l) => l.source === n.name).map((l) => l.value)) +
    sum(links.filter((l) => l.target === n.name).map((l) => l.value)),
}));
export const FlowColumnDoubled: StoryObj = {
  render: () => sankey({ ordered: true, amount: "flow", nodes: doubled }),
};
// ...and the same doubled nodes with the links' amount in `value`.
export const ValueColumnDoubled: StoryObj = {
  render: () => sankey({ ordered: true, nodes: doubled }),
};

// ── Energy data (d3-sankey's energy.json) ───────────────────────────────────
// Prep ported from the October proposal branch (sankeyPrep.ts): column =
// longest path from a source, sinks pushed to the last column; rows ordered
// by a few barycenter sweeps.
type Link = { source: string; target: string; value: number };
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
const eLinks = energy.links.map((l, i) => ({
  id: `l${i}`,
  source: eNames[l.source],
  target: eNames[l.target],
  value: l.value,
}));
const eDepth = sankeyDepths(eNames, eLinks);
const eNodes = orderColumns(eNames, eLinks, eDepth).map((name) => ({
  name,
  depth: eDepth.get(name)!,
  value: Math.max(
    sum(eLinks.filter((l) => l.source === name).map((l) => l.value)),
    sum(eLinks.filter((l) => l.target === name).map((l) => l.value))
  ),
}));
export const Energy: StoryObj = {
  render: () =>
    sankey({
      ordered: true,
      nodes: eNodes,
      links: eLinks,
      w: 1240,
      h: 600,
      spacing: 60,
    }),
};

// Probes for (b) on the energy data: which piece makes each column take its
// own pixels-per-unit?
const probe = (mark: any) => {
  const container = initializeContainer();
  chart(eNodes)
    .flow(
      spread({ by: "depth", dir: "x", spacing: 120 }),
      spread({ by: field("name").sort(eNodes.map((n) => n.name)), dir: "y", spacing: 10 })
    )
    .mark(mark)
    .render(container, { w: 960, h: 600, axes: false, legend: false } as any);
  return container;
};
const eOuts = eLinks.map((l) => ({ ...l, name: l.source }));
export const ProbeRect: StoryObj = {
  render: () => probe(rect({ w: 12, h: "value", fill: gray })),
};
export const ProbeLayerRect: StoryObj = {
  render: () => probe(layer([rect({ w: 12, h: "value", fill: gray })])),
};
export const ProbeNestedStack: StoryObj = {
  render: () =>
    probe(
      chart()
        .flow(join(eOuts, { on: "name" }), stack({ by: "id", dir: "y" }))
        .mark(rect({ w: 12, h: "value", fill: gray }))
    ),
};
export const ProbeLayerRectNested: StoryObj = {
  render: () =>
    probe(
      layer([
        rect({ w: 12, h: "value", fill: gray }),
        chart()
          .flow(join(eOuts, { on: "name" }), stack({ by: "id", dir: "y" }))
          .mark(blank({ w: 12, h: "value" })),
      ])
    ),
};
export const ProbeNestedRect: StoryObj = {
  render: () => probe(chart().mark(rect({ w: 12, h: "value", fill: gray }))),
};
export const ProbeNestedJoinRect: StoryObj = {
  render: () =>
    probe(
      chart()
        .flow(join(eOuts, { on: "name" }))
        .mark(rect({ w: 12, h: "value", fill: gray }))
    ),
};
export const ProbeNestedOwnStack: StoryObj = {
  render: () =>
    probe(
      chart()
        .flow(stack({ by: "name", dir: "y" }))
        .mark(rect({ w: 12, h: "value", fill: gray }))
    ),
};
export const ProbeFlowStack: StoryObj = {
  render: () => {
    const container = initializeContainer();
    chart(eNodes)
      .flow(
        spread({ by: "depth", dir: "x", spacing: 120 }),
        spread({ by: field("name").sort(eNodes.map((n) => n.name)), dir: "y", spacing: 10 }),
        stack({ by: "name", dir: "y" })
      )
      .mark(rect({ w: 12, h: "value", fill: gray }))
      .render(container, { w: 960, h: 600, axes: false, legend: false } as any);
    return container;
  },
};

// Every stack centered: the node layers are no longer pinned, so they are
// not sigma-scopes of their own in their spread slots.
export const Centered: StoryObj = {
  render: () => sankey({ ordered: true, centered: true }),
};
export const CenteredSlack: StoryObj = {
  render: () =>
    sankey({ ordered: true, centered: true, links: lossy, nodes: lossyNodes }),
};
export const CenteredEnergy: StoryObj = {
  render: () =>
    sankey({
      ordered: true,
      centered: true,
      nodes: eNodes,
      links: eLinks,
      w: 1240,
      h: 600,
      spacing: 60,
    }),
};
