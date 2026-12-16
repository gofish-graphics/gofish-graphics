// Anchors, round 2: pictures for the second round of the proposal, EMULATED
// the same way as Anchors.stories.tsx (anchors.ts evaluates the anchor flows
// into a slots table by hand). See proposals/stacked-ribbons/NOTES-anchors.md.
import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../../helper";
import {
  chart,
  spread,
  stack,
  rect,
  ribbon,
  line,
  text,
  circle,
  selectAll,
  group,
  layer,
  field,
  filter,
  derive,
  project,
  Curve,
} from "../../../src/lib";
import { clock } from "../../../src/ast/coordinateTransforms/clock";
// THROWAWAY prototype; not part of the public API.
import { chordRibbon } from "../../../src/ast/graphicalOperators/_proposalChordRibbon";
import { anchorSlots, type SlotRow } from "./anchors";
import { names as hairNames, matrix as hairMatrix } from "./Chord.stories";

const meta: Meta = { title: "Proposals/Stacked Ribbons/Anchors Round 2" };
export default meta;

const show = (fn: (c: HTMLElement) => unknown) => {
  const container = initializeContainer();
  Promise.resolve()
    .then(() => fn(container))
    .catch((e) => {
      const pre = document.createElement("pre");
      pre.textContent = "ERROR: " + (e?.message ?? String(e));
      container.prepend(pre);
      console.error(e);
    });
  return container;
};

const sortRefs = (key: (r: any) => number | string) =>
  derive((refs: any[]) =>
    [...refs].sort((a, b) => {
      const ka = key(a);
      const kb = key(b);
      return ka < kb ? -1 : ka > kb ? 1 : 0;
    })
  );
const pairSlots = () => [
  filter((r: any) => project(r, "kind") === "slot"),
  sortRefs((r) => project(r, "end") as number),
  group({ by: "pair" }),
];
const sum = (rs: any[], k: string) => rs.reduce((a, r) => a + r[k], 0);

// ===========================================================================
// 1 and 4. A small sankey: slack placement, and a node sized by its anchors
// ===========================================================================
// Target (1), the node's value is given and is longer than its out links:
//   layer([
//     chart(nodes)                                   // { name, depth, value }
//       .flow(spread({ by: "depth", dir: "x", spacing: 90 }),
//             spread({ by: "name", dir: "y", spacing: 14 }))
//       .mark(rect({ w: 12, h: "value" })
//         .anchor({ name: "in",  position: "x-min", slots: data(links, { on: "target" }).flow(stack({ align: "middle" })) })
//         .anchor({ name: "out", position: "x-max", slots: data(links, { on: "source" }).flow(stack({ align: "middle" })) })
//         .name("nodes")),
//     chart(links).mark(ribbon({ from: "nodes.out", to: "nodes.in", fill: "source", opacity: 0.45 })),
//   ])
//   // align: "start" | "middle" | "end" places the block of ends on the part
// Target (4): the same, but `nodes` has no `value` column and the node mark is
//   rect({ w: 12 }) with no h: its length is its longest anchor (d3-sankey's rule).
const SK_NODES = [
  { name: "A", depth: 0, value: 20 },
  { name: "B", depth: 0, value: 9 },
  { name: "C", depth: 1, value: 11 },
  { name: "D", depth: 1, value: 16 },
  { name: "E", depth: 2, value: 10 },
  { name: "F", depth: 2, value: 9 },
];
const SK_LINKS = [
  ["A", "C", 8],
  ["A", "D", 4],
  ["B", "C", 3],
  ["B", "D", 6],
  ["C", "E", 7],
  ["C", "F", 4],
  ["D", "E", 3],
  ["D", "F", 5],
].map(([source, target, value], i) => ({ i, source: source as string, target: target as string, value: value as number }));
const SK_ORDER = SK_NODES.map((n) => n.name);
const SK_LAST = Math.max(...SK_NODES.map((n) => n.depth));
// Far-position proxy: the far node's rank inside its column.
const skRank = new Map(
  SK_NODES.map((n) => {
    const col = SK_NODES.filter((m) => m.depth === n.depth);
    return [n.name, col.indexOf(n)];
  })
);
const NODE_GRAY = "#9e9e9e";

const smallSankey = (o: { align: "start" | "middle" | "end"; declared: boolean }) => {
  const label = (name: string, rows: (n: any) => any[]) => ({
    name,
    rows,
    size: () => 0,
    pair: (_: any, n: any) => "label:" + n.name,
  });
  const { slots, report } = anchorSlots({
    // (4) drops the value column: `nodes` is just { name, depth }.
    nodes: o.declared ? SK_NODES : SK_NODES.map(({ name, depth }) => ({ name, depth })),
    nodeKey: (n: any) => n.name,
    // (4) omits nodeValue: the node is as long as its longest anchor.
    nodeValue: o.declared ? (n: any) => n.value : undefined,
    anchors: [
      label("labelL", (n) => (n.depth === 0 ? [n] : [])),
      {
        name: "in",
        rows: (n: any) => SK_LINKS.filter((l) => l.target === n.name),
        size: (rs: any[]) => rs[0].value,
        order: (_n: any, rs: any[]) => [skRank.get(rs[0].source)!, rs[0].i],
        pair: (rs: any[]) => "L" + rs[0].i,
        end: 1,
        align: o.align,
        fields: (rs: any[]) => ({ fill: rs[0].source }),
      },
      {
        name: "out",
        rows: (n: any) => SK_LINKS.filter((l) => l.source === n.name),
        size: (rs: any[]) => rs[0].value,
        order: (_n: any, rs: any[]) => [skRank.get(rs[0].target)!, rs[0].i],
        pair: (rs: any[]) => "L" + rs[0].i,
        end: 0,
        align: o.align,
        fields: (rs: any[]) => ({ fill: rs[0].source }),
      },
      label("labelR", (n) => (n.depth === 0 ? [] : [n])),
    ],
  });
  report.forEach((m) => console.warn(m));
  // The node's length, for the label rows (a point slot centered on the part).
  const nodeLen = new Map<string, number>();
  for (const s of slots) if (s.anchor === "out") nodeLen.set(s.node, (nodeLen.get(s.node) ?? 0) + s.value);
  const rows = slots
    .filter((s) => !(s.anchor.startsWith("label") && s.kind === "slack"))
    .map((s) => (s.anchor.startsWith("label") ? { ...s, value: nodeLen.get(s.node)! } : s));
  const isLabel = (r: any) => String(project(r, "anchor")).startsWith("label");
  return layer([
    chart(rows)
      .flow(
        spread({ by: field("depth").sort(), dir: "x", spacing: 200, alignment: "middle", axes: false }),
        spread({ by: field("node").sort(SK_ORDER), dir: "y", spacing: 14, axes: false }),
        // the node mark's place: its anchors along its parts
        spread({ by: field("anchor").sort(["labelL", "in", "out", "labelR"]), dir: "x", spacing: 0, alignment: "start", axes: false }),
        spread({ by: field("slot").sort(), dir: "y", spacing: 0, axes: false })
      )
      .mark(
        // stroke = fill hides the seams between the pieces of one node
        rect({ w: (d: any) => (d.anchor.startsWith("label") ? 0 : 3), h: "value", fill: NODE_GRAY, stroke: NODE_GRAY, strokeWidth: 0.75 } as any).name("slots")
      ),
    chart(selectAll("slots"))
      .flow(filter((r: any) => !isLabel(r)), ...pairSlots())
      .mark(ribbon({ fill: "fill", opacity: 0.45, curve: Curve.bezier() })),
    ...["labelL", "labelR"].map((side) =>
      chart(selectAll("slots"))
        .flow(filter((r: any) => project(r, "anchor") === side))
        .mark(((refs: any[]) =>
          layer(
            refs.map((r: any) => {
              const t = text({ text: r.datum[0].node, fontSize: 13, fill: "#222" });
              return spread({ dir: "x", spacing: 6, alignment: "middle" }, side === "labelL" ? [t, r] : [r, t]);
            })
          )) as any)
    ),
  ]);
};
const SANKEY_SIZE = { w: 440, h: 260, axes: false, legend: false } as any;

export const SlackStart: StoryObj = {
  name: "Slack Start",
  render: () => show((c) => smallSankey({ align: "start", declared: true }).render(c, SANKEY_SIZE)),
};
export const SlackMiddle: StoryObj = {
  name: "Slack Middle",
  render: () => show((c) => smallSankey({ align: "middle", declared: true }).render(c, SANKEY_SIZE)),
};
export const SlackEnd: StoryObj = {
  name: "Slack End",
  render: () => show((c) => smallSankey({ align: "end", declared: true }).render(c, SANKEY_SIZE)),
};
// EMULATION: the node's length is precomputed inside anchorSlots (the max
// over its anchors' slot sums); the node table carries no value.
export const NodeFromAnchors: StoryObj = {
  name: "Node From Anchors",
  render: () => show((c) => smallSankey({ align: "start", declared: false }).render(c, SANKEY_SIZE)),
};

// ===========================================================================
// 2. Chord gaps, two rules (same data as Anchors/Chord)
// ===========================================================================
// (a) grow: the spacing between the ends is laid out, so it adds to the
//     group's arc (Anchors/Chord, re-rendered here so the pair matches):
//       .anchor("ends", { at: "bottom" },
//         chart().flow(spread({ by: "to", spacing: 0.01 })).mark(blank({ w: "value" })))
// (b) inset: the ends tile the arc (a stack, no spacing in layout), and each
//     ribbon end is DRAWN narrower by a fixed inset on each side, as d3's
//     ribbon.padAngle does. The ring is unchanged.
//       .anchor("ends", { at: "bottom" },
//         chart().flow(stack({ by: "to" })).mark(blank({ w: "value" })))
//       ...
//       .layer(ribbon({ by: chordPair, curve: Curve.chord(), inset: 0.005, ... }))
// EMULATION of (b): each slot is cut into [pad, core, pad] with the pad equal
// to the inset (at most half the slot), on an invisible copy of the ring;
// the ribbon joins only the cores.
const chordChart = (rule: "grow" | "inset") => {
  const N = hairNames.length;
  const cells = hairNames.flatMap((from, i) => hairNames.map((to, j) => ({ from, to, i, j, value: hairMatrix[i][j] })));
  const total = cells.reduce((a, r) => a + r.value, 0);
  const { slots } = anchorSlots({
    nodes: hairNames.map((name, i) => ({ name, i })),
    nodeKey: (n) => n.name,
    anchors: [
      {
        name: "ends",
        rows: (n) => cells.filter((r) => r.i === n.i),
        slotBy: (r) => r.to,
        size: (rs) => rs[0].value,
        order: (n, rs) => [-((rs[0].j - n.i + N) % N)],
        gap: rule === "grow" ? total * 0.01 : undefined,
        pair: (rs) => [rs[0].i, rs[0].j].sort().join("-"),
        fields: (rs) => {
          const { i, j } = rs[0];
          return { lead: hairMatrix[i][j] >= hairMatrix[j][i] ? hairNames[i] : hairNames[j] };
        },
      },
    ],
  });
  const inset = total * 0.005; // per side: the same 1% of the total per gap as (a)
  const ends: any[] =
    rule === "grow"
      ? slots
      : slots.flatMap((s: SlotRow) => {
          if (s.kind !== "slot") return [s];
          const p = Math.min(inset, s.value / 2);
          return [
            { ...s, slot: s.slot * 3, value: p, kind: "pad" },
            { ...s, slot: s.slot * 3 + 1, value: s.value - 2 * p },
            { ...s, slot: s.slot * 3 + 2, value: p, kind: "pad" },
          ];
        });
  const between = hairNames.map((name) => ({ name, node: name, slot: 2e6, value: total * 0.03, kind: "between", lead: name }));
  const ring = (rows: any[], name: string, visible: boolean) =>
    chart(rows)
      .flow(
        stack({ by: field("node").sort(hairNames), dir: "x", y: 160, h: 16, axes: false }),
        stack({ by: field("slot").sort(), dir: "x", axes: false })
      )
      .mark(
        rect({
          w: "value",
          h: (d: any) => (d.kind === "between" ? 0 : 16),
          fill: "name",
          opacity: (d: any) => (!visible ? 0 : d.kind === "gap" ? 0.45 : 1),
        } as any).name(name)
      );
  return layer({ coord: clock() }, [
    // (b) draws the ring from the unsplit slots (so it is the same ring as
    // (a) without the gaps), and lays the split slots out invisibly on the
    // same arc for the ribbons to attach to.
    ...(rule === "grow" ? [ring([...slots, ...between], "slots", true)] : [ring([...slots, ...between], "ring", true), ring([...ends, ...between], "slots", false)]),
    chart(selectAll("slots"))
      .flow(filter((r: any) => project(r, "kind") === "slot"), group({ by: "pair" }))
      .mark(chordRibbon({ fill: "lead", opacity: 0.67 } as any)),
  ]);
};
const CHORD_SIZE = { w: 420, h: 420, axes: false, legend: false } as any;
export const ChordGrow: StoryObj = {
  name: "Chord Grow",
  render: () => show((c) => chordChart("grow").render(c, CHORD_SIZE)),
};
export const ChordInset: StoryObj = {
  name: "Chord Inset",
  render: () => show((c) => chordChart("inset").render(c, CHORD_SIZE)),
};

// ===========================================================================
// 3. Named discrete ports (S1 for the ports, S2 for the edges)
// ===========================================================================
// Target:
//   // boxes: { id, col, ins: string[], outs: string[] }
//   // edges: { source, sourcePort, target, targetPort }
//   layer([
//     chart(boxes)
//       .flow(spread({ by: "col", dir: "x", spacing: 120 }), spread({ by: "id", dir: "y", spacing: 36 }))
//       .mark(rect({ w: 84, h: 56 })
//         .anchor({ name: "in",  position: "x-min", slots: data("ins").flow(spread({ by: "port", align: "evenly" })) })
//         .anchor({ name: "out", position: "x-max", slots: data("outs").flow(spread({ by: "port", align: "evenly" })) })
//         .name("boxes")),
//     chart(edges)
//       .mark(line({ from: ["boxes.out", "source", "sourcePort"],
//                    to:   ["boxes.in",  "target", "targetPort"], curve: Curve.bezier() })),
//   ])
//   // a port is a NAMED point slot: the edge row names it with a data column.
// EMULATION: a port is a cell of length H/k on its part (k ports spread
// evenly); its point is the cell's center, which `line` joins. Edges look up
// the port cell by (box, anchor, port name); two edges to one port share the
// cell, so they end at the same point. Dots and labels sit beside the cell
// with a spread.
const INK = "#333";
const FILL = "#eef2f7";
const STROKE = "#8a9bb0";
const PORT = "#d9534f";
const BOXES = [
  { id: "seed", col: 0, ins: [] as string[], outs: ["out"] },
  { id: "read", col: 0, ins: [], outs: ["out"] },
  { id: "mix", col: 1, ins: ["a", "b"], outs: ["out", "carry"] },
  { id: "scale", col: 1, ins: ["x", "k"], outs: ["out"] },
  { id: "sum", col: 2, ins: ["a", "b"], outs: ["out"] },
];
const EDGES = [
  { source: "seed", sourcePort: "out", target: "mix", targetPort: "a" },
  { source: "read", sourcePort: "out", target: "mix", targetPort: "b" },
  { source: "read", sourcePort: "out", target: "scale", targetPort: "x" },
  { source: "mix", sourcePort: "out", target: "sum", targetPort: "a" },
  { source: "mix", sourcePort: "carry", target: "sum", targetPort: "b" },
  { source: "scale", sourcePort: "out", target: "sum", targetPort: "b" },
];
const BOX_W = 84;
const boxH = (b: (typeof BOXES)[number]) => Math.max(1, b.ins.length, b.outs.length) * 26 + 10;

export const Ports: StoryObj = {
  render: () =>
    show((c) => {
      const portAnchor = (name: "in" | "out") => ({
        name,
        rows: (b: any) => (b[name === "in" ? "ins" : "outs"] as string[]).map((port) => ({ port })),
        slotBy: (r: any) => r.port,
        // spread evenly: k equal cells over the box's edge
        size: () => 0, // replaced below (needs the box)
        order: (b: any, rs: any[]) => [b[name === "in" ? "ins" : "outs"].indexOf(rs[0].port)],
        pair: (rs: any[], b: any) => `${b.id}.${name}.${rs[0].port}`,
        fields: (rs: any[]) => ({ port: rs[0].port }),
      });
      const rows: any[] = [];
      for (const b of BOXES) {
        const H = boxH(b);
        const { slots } = anchorSlots({
          nodes: [b],
          nodeKey: (n) => n.id,
          nodeValue: () => H,
          anchors: (["in", "out"] as const).map((side) => {
            const k = (side === "in" ? b.ins : b.outs).length;
            return { ...portAnchor(side), size: () => H / k };
          }),
        });
        rows.push(...slots, { ...b, node: b.id, anchor: "body", slot: 0, value: H, kind: "body", pair: "" });
      }
      const key = (d: any) => `${d.node}.${d.anchor}.${d.port}`;
      const portsOnly = (refs: any[]) => refs.filter((r) => r.datum[0].kind === "slot");
      return layer([
        chart(rows)
          .flow(
            spread({ by: field("col").sort(), dir: "x", spacing: 130, alignment: "middle", axes: false }),
            spread({ by: field("node").sort(BOXES.map((b) => b.id)), dir: "y", spacing: 40, axes: false }),
            spread({ by: field("anchor").sort(["in", "body", "out"]), dir: "x", spacing: 0, alignment: "start", axes: false }),
            spread({ by: field("slot").sort(), dir: "y", spacing: 0, axes: false })
          )
          .mark(
            rect({
              w: (d: any) => (d.anchor === "body" ? BOX_W : 0),
              h: (d: any) => d.value,
              fill: FILL,
              stroke: STROKE,
              strokeWidth: 1.5,
              opacity: (d: any) => (d.anchor === "body" ? 1 : 0),
            } as any).name("cells")
          ),
        // the edges: each row names its two ports by data columns
        chart(selectAll("cells")).mark(((refs: any[]) => {
          const at = new Map(portsOnly(refs).map((r) => [key(r.datum[0]), r]));
          return layer(
            EDGES.map((e) =>
              line({ stroke: INK, strokeWidth: 1.5, curve: Curve.bezier() } as any, [
                at.get(`${e.source}.out.${e.sourcePort}`),
                at.get(`${e.target}.in.${e.targetPort}`),
              ])
            )
          );
        }) as any),
        // a dot on each port (EMULATION: a ref can be placed once per
        // layer, so the dots and the labels are two layers)
        chart(selectAll("cells")).mark(((refs: any[]) =>
          layer(
            portsOnly(refs).map((r) => {
              const dot = circle({ r: 3.5, fill: PORT });
              return spread({ dir: "x", spacing: -3.5, alignment: "middle" }, r.datum[0].anchor === "in" ? [r, dot] : [dot, r]);
            })
          )) as any),
        // the port's name just inside the box
        chart(selectAll("cells")).mark(((refs: any[]) =>
          layer(
            portsOnly(refs).map((r) => {
              const t = text({ text: r.datum[0].port, fontSize: 11, fill: "#555" });
              return spread({ dir: "x", spacing: 8, alignment: "middle" }, r.datum[0].anchor === "in" ? [r, t] : [t, r]);
            })
          )) as any),
        // the box's name above it
        chart(selectAll("cells"))
          .flow(filter((r: any) => project(r, "anchor") === "body"))
          .mark(((refs: any[]) =>
            layer(
              refs.map((r: any) =>
                spread({ dir: "y", spacing: 5, alignment: "middle" }, [text({ text: r.datum[0].node, fontSize: 12, fill: INK }), r])
              )
            )) as any),
      ]).render(c, { w: 560, h: 300, axes: false, legend: false } as any);
    }),
};
