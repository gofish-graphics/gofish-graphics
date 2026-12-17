// Prototype pictures for the label-column proposal
// (proposals/legends-and-guides/label-column.md): notes lined up in one
// column beside a group of marks, each level with a part of its own mark,
// with a leader line. Written in TODAY's API; every workaround is marked
// PROTOTYPE. Not shipped; no gallery tags.
import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import {
  chart,
  group,
  layer,
  circle,
  line,
  text,
  selectAll,
  project,
  rect,
  field,
  spread,
  scatter,
  Constraint,
  Placement,
} from "../../src/lib";
import { penguins } from "../../src/data/penguins";
import { gapminderCountries } from "../../src/data/gapminderCountries";
import { quantileSorted } from "d3-array";

const meta: Meta = {
  title: "Proposals/Label Column",
};
export default meta;

const show = async (
  node: { render: (c: HTMLElement, o?: object) => unknown },
  options: object = {}
) => {
  const container = initializeContainer();
  await node.render(container, options);
  return container;
};

const compact = new Intl.NumberFormat("en-US", { notation: "compact" });

/** The legend's rows: three round values of the population scale. */
const values = [2e8, 5e8, 1e9];
const rows = values.map((Population) => ({ Population }));

/** The size legend in its own scale scope, so it is big enough to read:
 *  1 billion is 120 px across. */
const own = { scales: { Population: { domain: [0, 1e9], size: 120 } } };

const ink = "#555";
const note = (s: string) => text({ text: s, font: { size: 12 }, fill: ink });
const ring = () =>
  circle({ area: "Population", fill: "none", stroke: ink, strokeWidth: 1 });
const leader = { stroke: "#999", strokeWidth: 0.75 };

// ─── Experiment 1: every node a direct child of one layer ──────────────────
// The rings are one `layer` aligned at the middle and the bottom, the notes
// sit beside it, and the three alignments are written as they are said,
// with a `line` from each ring's top to its note. It runs TODAY, but only
// because each ring and each note is written out by hand with a name of its
// own (`ring0`, `note0`, ...): the rows do not come from a flow, so this
// cannot read `domain("Population")`. PROTOTYPE: the per-index names.
const nestedKey = (vals: number[], fontSize: number, gap: number) =>
  layer([
    layer(
      { alignment: { x: "middle", y: "start" } },
      vals.map((p, i) =>
        chart([{ Population: p }], { axes: false })
          .mark(ring())
          .name(`ring${i}`)
      )
    ).name("rings"),
    ...vals.map((p, i) =>
      text({
        text: compact.format(p),
        font: { size: fontSize },
        fill: ink,
      }).name(`note${i}`)
    ),
  ]).relate((env: any) => [
    // Each note's middle is level with its own ring's top.
    ...vals.map((_, i) =>
      Constraint.align({ y: ["end", "middle"] }, [
        env[`ring${i}`],
        env[`note${i}`],
      ])
    ),
    // The notes share one x start ...
    Constraint.align(
      { x: "start" },
      vals.map((_, i) => env[`note${i}`])
    ),
    // ... right of the whole group.
    Constraint.distribute({ dir: "x", spacing: gap }, [env.rings, env.note0]),
    // A leader from each ring's top to its note.
    ...vals.map((_, i) =>
      line({ ...leader, source: ["middle", "end"] }, [
        env[`ring${i}`],
        env[`note${i}`],
      ])
    ),
  ]);

export const AllDirectChildren: StoryObj = {
  render: () => show(layer(own, [nestedKey(values, 12, 10)])),
};

/** The same key at the plot's own size scale, beside the bubble chart it
 *  reads (1 billion is 40 px across). */
export const BesidePlot: StoryObj = {
  render: () =>
    show(
      layer({ scales: { Population: { domain: [0, 1e9], size: 40 } } }, [
        spread({ dir: "x", spacing: 24, alignment: "start" }, [
          chart(gapminderCountries, { w: 420, h: 300 })
            .flow(
              scatter({
                by: "Country",
                x: "FertilityRate",
                y: "LifeExpectancy",
              })
            )
            .mark(
              circle({ area: "Population", fill: "Region", opacity: 0.7 })
            ),
          nestedKey(values, 9, 6),
        ]),
      ]),
      { legend: false }
    ),
};

// ─── Experiment 2: the rings from a flow, the notes over a selection ──────
// The same three alignments, with the rings drawn by a chart over the
// rows and the notes by a chart over `selectAll("ring")`. Each name now
// means three nodes, one per row.
export const FlowAndSelection: StoryObj = {
  render: () =>
    show(
      layer(own, [
        chart(rows, { axes: false })
          .flow(group({ alignment: { x: "middle", y: "start" } }))
          .mark(ring().name("ring"))
          .name("rings"),
        chart(selectAll("ring"))
          .flow(group({}))
          .mark((d: any) =>
            note(compact.format(project(d, "Population") as number))
          )
          .name("notes"),
      ])
    ),
};

// Experiment 3: the same, with the alignments stated on the layer that
// holds both charts. Each name means three nodes, and each is inside a
// chart, not a child of the layer, so this throws.
export const PluralOperands: StoryObj = {
  render: () =>
    show(
      layer(own, [
        chart(rows, { axes: false })
          .flow(group({ alignment: { x: "middle", y: "start" } }))
          .mark(ring().name("ring"))
          .name("rings"),
        chart(selectAll("ring"))
          .flow(group({}))
          .mark((d: any) =>
            note(compact.format(project(d, "Population") as number)).name(
              "note"
            )
          )
          .name("notes"),
      ]).relate(({ ring, note }: any) => [
        Constraint.align({ y: ["end", "middle"] }, [ring, note]),
      ])
    ),
};

// Experiment 4: each row holds its ring and its note, and the row aligns
// the note to the ring's top. The note widens its row, so the group's
// x "middle" centers the rows, not the rings, and no row can see another
// row's note to share one x.
export const NoteInRow: StoryObj = {
  render: () =>
    show(
      layer(own, [
        chart(rows, { axes: false })
          .flow(group({ alignment: { x: "middle", y: "start" } }))
          .mark((d: any) =>
            layer([
              ring().name("ring"),
              note(compact.format(d[0].Population)).name("note"),
            ]).relate(({ ring, note }: any) => [
              Constraint.align({ y: ["end", "middle"] }, [ring, note]),
              Constraint.align({ x: ["end", "start"] }, [ring, note]),
            ])
          ),
      ])
    ),
};

// ─── Glyph callouts: the same alignments on the parts of one mark ──────────
// A "how to read" box: one Gentoo box drawn on its own y scale, each of its
// five parts named by a note. The notes share one x start right of the
// glyph, each note's middle is level with its part's edge, and a leader runs
// from the part to the note. This runs TODAY: the parts are single named
// nodes, so each is one operand.

const fiveNumbers = (xs: (number | null)[]) => {
  const s = xs.filter((x): x is number => x !== null).sort((a, b) => a - b);
  return {
    lo: s[0],
    q1: quantileSorted(s, 0.25)!,
    median: quantileSorted(s, 0.5)!,
    q3: quantileSorted(s, 0.75)!,
    hi: s[s.length - 1],
  };
};
const box = field("Body Mass (g)").reduce(fiveNumbers, { unit: "g" });

/** The box plot's glyph, as BoxPlot.stories.tsx draws it. */
const boxGlyph = () =>
  layer([
    rect({ x: 11.5, w: 1, y: box.lo(), y2: box.hi(), fill: "gray" }).name(
      "whisker"
    ),
    rect({ w: 24, y: box.q1(), y2: box.q3(), fill: "#7fb3d5" }).name("box"),
    rect({ w: 24, h: 1.5, y: box.median(), fill: "white" }).name("median"),
  ]);

const callouts = [
  ["whisker", "end", "largest value"],
  ["box", "end", "75% of penguins weigh less"],
  ["median", "middle", "median"],
  ["box", "start", "25% of penguins weigh less"],
  ["whisker", "start", "smallest value"],
] as const;

export const GlyphCallouts: StoryObj = {
  render: () =>
    show(
      chart(
        penguins.filter((d) => d.Species === "Gentoo"),
        { axes: false, h: 260, scales: { g: { domain: "independent" } } }
      ).mark(
        layer([
          boxGlyph().name("glyph"),
          ...callouts.map(([, , s], i) => note(s).name(`n${i}`)),
        ]).relate((env: any) => [
          // Each note's middle is level with its part's edge.
          ...callouts.map(([part, edge], i) =>
            Constraint.align({ y: [edge, "middle"] }, [env[part], env[`n${i}`]])
          ),
          // The notes share one x start, right of the whole glyph.
          Constraint.align(
            { x: "start" },
            callouts.map((_, i) => env[`n${i}`])
          ),
          Constraint.distribute({ dir: "x", spacing: 24 }, [
            env.glyph,
            env.n0,
          ]),
          // A leader from the part's edge to its note.
          ...callouts.map(([part, edge], i) =>
            line(
              {
                ...leader,
                source: [part === "whisker" ? "middle" : "end", edge],
              },
              [env[part], env[`n${i}`]]
            )
          ),
        ])
      )
    ),
};

// ─── Line-end labels: a column that has to dodge ──────────────────────────
// Six series whose ends crowd. Plain alignments cannot draw this: "level
// with the line's end" and "no two notes overlap" conflict, and the notes
// must slide apart as near as they can to where they want to be.

const seriesNames = ["Retail", "Finance", "Health", "Energy", "Media", "Travel"];
// Deterministic walks over 0..20 whose ends bunch in two clusters.
const ends = [62, 58, 60, 31, 34, 88];
const walks = seriesNames.flatMap((series, k) =>
  Array.from({ length: 21 }, (_, t) => {
    const start = 20 + k * 9;
    const wiggle = 6 * Math.sin(t * 0.7 + k * 1.3);
    const v = start + ((ends[k] - start) * t) / 20 + (t === 20 ? 0 : wiggle);
    return { series, t, v };
  })
);

/** Today: `.label()` with `Placement.end()` already slides crowded labels
 *  apart (directlabels' `last.qp`), but draws no leader. */
export const LineEndsToday: StoryObj = {
  render: () =>
    show(
      chart(walks, { w: 360, h: 220 })
        .flow(group({ by: "series" }))
        .mark(
          line({ x: "t", y: "v", stroke: "series", strokeWidth: 1.5 }).label(
            "series",
            { placement: Placement.end(), font: { size: 11 } }
          )
        ),
      { legend: false }
    ),
};

// PROTOTYPE: the column with leaders, the dodge computed by hand. Each
// note's wanted y is its line's end; overlapping notes are slid apart in
// data units (the same merge `dodgeVertically` does in pixels), then drawn
// at one x past the plot, with a two-point line from the end to the note.
const H = 220;
const yMax = 100; // the axis' domain, 0 to 100
const noteH = (13 / H) * yMax; // a 13 px note, in data units
const dodge = (want: number[]) => {
  const order = want.map((_, i) => i).sort((a, b) => want[a] - want[b]);
  let runs = order.map((i) => ({ m: [i], lo: want[i] - noteH / 2 }));
  const fit = (m: number[]) => {
    const mean = m.reduce((s, i) => s + want[i], 0) / m.length;
    return { m, lo: mean - (m.length * noteH) / 2 };
  };
  for (let merged = true; merged; ) {
    merged = false;
    for (let k = 0; k + 1 < runs.length; k++)
      if (runs[k].lo + runs[k].m.length * noteH > runs[k + 1].lo) {
        runs.splice(k, 2, fit([...runs[k].m, ...runs[k + 1].m]));
        merged = true;
        break;
      }
  }
  const out: number[] = [];
  for (const r of runs)
    r.m.forEach((i, j) => (out[i] = r.lo + (j + 0.5) * noteH));
  return out;
};
const placedAt = dodge(ends);
const COLUMN = 22; // the notes' x, in data units past the last t = 20
// Each leader is a two-point path of its own (`path`), in its series' color.
const leaders = seriesNames.flatMap((series, k) => [
  { series, path: `${series} leader`, t: 20.4, v: ends[k] },
  { series, path: `${series} leader`, t: COLUMN, v: placedAt[k] },
]);
const paths = walks.map((d) => ({ ...d, path: d.series }));

export const LineEndColumn: StoryObj = {
  render: () =>
    show(
      chart([...paths, ...leaders], { w: 420, h: H })
        .flow(group({ by: "path" }))
        .mark(
          line({ x: "t", y: "v", stroke: "series", strokeWidth: 1.5 })
            // PROTOTYPE: the note is the leader's end label; the series'
            // own line gets none.
            .label(
              (d: any) =>
                String(d[0].path).endsWith("leader") ? d[0].series : null,
              { placement: Placement.end(), font: { size: 11 } }
            )
        ),
      { legend: false }
    ),
};
