// Prototype stories for the coordinate-transforms proposal: a Circos-style
// genome plot under the library's own `Coord.clock({ innerRadius })`.
// Throwaway.
import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../../helper";
import {
  chart,
  layer,
  spread,
  filter,
  rect,
  line,
  polygon,
  circle,
  text,
  group,
  scatter,
  resolve,
  selectAll,
  Color,
  Coord,
  Curve,
} from "../../../src/lib";
import {
  chromosomes,
  bins,
  points,
  links,
  CHROM_COLORS,
  HEAT_COLORS,
  MB,
} from "./circosData";
import { warpText, linkCurve, cutAtSeam, type Pt } from "./tcHelpers";

const meta: Meta = {
  title: "Proposals/Coords/Circos",
};
export default meta;

const SIZE = 560;

// ─── Native: ordinary operators only, no precomputed coordinates ──────────

/** One table: every row carries its chromosome, so one `spread` by
 *  chromosome hands each sector all of its rows. A chromosome row has
 *  `density: 1`: drawn as the bar track's background, it gives every
 *  sector's bar track the same radial extent, so the rings outside it line
 *  up. */
const genome = [
  ...chromosomes.map((c) => ({ kind: "chrom", ...c, density: 1 })),
  ...bins.map((b) => ({ kind: "bin", ...b })),
];

const of = (kind: string) => filter((d: any) => d.kind === kind);

/** Bins laid end to end along θ: a bin's place comes from the sizes of the
 *  bins before it, not from a position scale (a `scatter({ x: "start" })`
 *  inside a sector is placed on one θ scale for the whole circle). */
const binTrack = () =>
  chart().flow(of("bin"), spread({ by: "bin", dir: "theta", spacing: 0 }));

/** The ideogram, with or without its chromosome names. */
const ideogram = (labeled: boolean) => {
  const block = rect({ w: "length", h: 12, fill: "chrom" });
  return chart()
    .flow(of("chrom"))
    .mark(labeled ? block.label("chrom", { fontSize: 9 }) : block);
};

export const Native: StoryObj = {
  render: () => native(false),
};

/** The same with `.label("chrom")` on the ideogram: the one change scrambles
 *  the whole layout (see the walls). */
export const NativeLabeled: StoryObj = {
  render: () => native(true),
};

const native = (labeled: boolean) => {
    const container = initializeContainer();
    container.style.width = `${SIZE}px`;
    chart(genome, {
      coord: Coord.clock({ innerRadius: 0.4 }),
      axes: false,
      color: Color.palette({ ...CHROM_COLORS, ...HEAT_COLORS }),
    })
      .flow(spread({ by: "chrom", dir: "theta", spacing: 0.02 }))
      .mark(
        spread({ dir: "r", spacing: 3 }, [
          // link anchors: an invisible ring of bins the links attach to
          binTrack().mark(rect({ w: "size", h: 1, fill: "#fff", opacity: 0 }).name("anchors")),
          // heat track
          binTrack().mark(rect({ w: "size", h: 12, fill: "heatClass" })),
          // bar track over a background as tall as density 1
          layer([
            chart().flow(of("chrom")).mark(rect({ w: "length", h: "density", fill: "#eeeeee" })),
            binTrack().mark(rect({ w: "size", h: "density", fill: "#4a6fa5" })),
          ]),
          // ideogram
          ideogram(labeled),
        ])
      )
      .layer(
        chart(links)
          .flow(resolve(["source", "target"], { from: selectAll("anchors") }))
          .mark(
            line({
              from: "source",
              to: "target",
              stroke: "#555",
              strokeWidth: 1,
              opacity: 0.6,
              curve: Curve.bezier(),
            })
          )
      )
      .render(container, { legend: false, w: SIZE, h: SIZE });
    return container;
};

// ─── Genome: the full picture, from hand-computed (θ, r) ──────────────────
//
// Every mark here is an ordinary mark at data coordinates under
// `Coord.clock()`, but the coordinates are worked out in the story: θ in
// radians (clockwise from 12 o'clock), r in units where the outer label ring
// is 110. Nothing is literal-sized, so the coord's fit is exactly the
// identity on θ (the content spans [0, 2π], pinned by `frame`) and one
// scale on r.

const TAU = 2 * Math.PI;
const GAP = 0.02; // radians between sectors
const TOTAL = chromosomes.reduce((s, c) => s + c.length, 0);
const RAD_PER_BP = (TAU - GAP * chromosomes.length) / TOTAL;
const SECTOR_START: Record<string, number> = {};
chromosomes.reduce((t, c) => {
  SECTOR_START[c.chrom] = t + GAP / 2;
  return t + GAP + c.length * RAD_PER_BP;
}, 0);
/** A genomic locus as a clock angle. */
const thetaOf = (chrom: string, pos: number) =>
  SECTOR_START[chrom] + pos * RAD_PER_BP;

// Radii, in r units.
const R = {
  link: 39,
  scatter: [40, 54],
  heat: [56, 62],
  bars: [64, 84],
  ideo: [86, 91],
  tick: 91,
  tickMinor: 92.5,
  tickMajor: 94,
  tickLabel: 98.5,
  name: 106,
  max: 110,
};

/** An annular sector from θ0 to θ1 and r0 to r1, as a ring of four corners;
 *  the coord resamples its edges, so the two at constant r come out as
 *  arcs. */
const wedge = (t0: number, t1: number, r0: number, r1: number): Pt[] => [
  [t0, r0],
  [t1, r0],
  [t1, r1],
  [t0, r1],
];

type Poly = { id: string; fill: string; ring: Pt[] };
const polys: Poly[] = [];
const ribbons: Poly[] = [];
const poly = (id: string, fill: string, ring: Pt[]) =>
  polys.push({ id, fill, ring });

// Pins the θ extent to [0, 2π] and r to [0, max]; white, drawn first.
poly("frame", "none", wedge(0, TAU, 0, R.max));
for (const { chrom, length } of chromosomes) {
  const t0 = thetaOf(chrom, 0);
  const t1 = thetaOf(chrom, length);
  poly(`bg-${chrom}`, "bg", wedge(t0, t1, R.bars[0], R.bars[1]));
  poly(`ideo-${chrom}`, chrom, wedge(t0, t1, R.ideo[0], R.ideo[1]));
  poly(`sc-${chrom}`, "scbg", wedge(t0, t1, R.scatter[0], R.scatter[1]));
}
for (const b of bins) {
  const t0 = thetaOf(b.chrom, b.start);
  const t1 = thetaOf(b.chrom, b.end);
  poly(`heat-${b.bin}`, b.heatClass, wedge(t0, t1, R.heat[0], R.heat[1]));
  const top = R.bars[0] + (R.bars[1] - R.bars[0]) * b.density;
  poly(`bar-${b.bin}`, "bar", wedge(t0, t1, R.bars[0], top));
}

// Links with a width are ribbons: an arc at each end joined by two Bézier
// curves through the center, cut at 12 o'clock if they cross it.
type LineRow = { id: string; k: number; theta: number; r: number; color: string };
const linkLines: LineRow[] = [];
const LENGTH = Object.fromEntries(chromosomes.map((c) => [c.chrom, c.length]));
for (const l of links) {
  // A ribbon's span stays inside its chromosome.
  const end = (e: { chrom: string; pos: number }) =>
    thetaOf(e.chrom, Math.min(e.pos, LENGTH[e.chrom] - l.width));
  const a0 = end(l.a);
  const b0 = end(l.b);
  if (l.width > 0) {
    const a1 = a0 + l.width * RAD_PER_BP;
    const b1 = b0 + l.width * RAD_PER_BP;
    const ring: Pt[] = [
      ...linkCurve([a1, R.link], [b0, R.link]),
      ...linkCurve([b1, R.link], [a0, R.link]),
    ];
    cutAtSeam(ring, true).forEach((piece, i) =>
      ribbons.push({ id: `link-${l.id}-${i}`, fill: l.a.chrom, ring: piece })
    );
  } else {
    cutAtSeam(linkCurve([a0, R.link], [b0, R.link]), false).forEach((piece, i) =>
      piece.forEach(([theta, r], k) =>
        linkLines.push({ id: `link-${l.id}-${i}`, k, theta, r, color: l.a.chrom })
      )
    );
  }
}

// The tick scale: each sector's own axis from 0, minor ticks every 10 Mb,
// major ticks (labeled) every 50 Mb. Radial segments: constant θ.
const tickLines: LineRow[] = [];
const tickLabels: { id: string; theta: number; r: number; text: string }[] = [];
for (const { chrom, length } of chromosomes) {
  for (let mb = 0; mb * MB <= length; mb += 10) {
    const theta = thetaOf(chrom, mb * MB);
    const major = mb % 50 === 0;
    const id = `tick-${chrom}-${mb}`;
    tickLines.push({ id, k: 0, theta, r: R.tick, color: "tick" });
    tickLines.push({
      id,
      k: 1,
      theta,
      r: major ? R.tickMajor : R.tickMinor,
      color: "tick",
    });
    if (major) tickLabels.push({ id, theta, r: R.tickLabel, text: String(mb) });
  }
}
const names = chromosomes.map(({ chrom, length }) => ({
  chrom,
  theta: thetaOf(chrom, length / 2),
  r: R.name,
  text: chrom.replace("chr", ""),
}));

const scatterPoints = points.map((p) => ({
  id: p.id,
  theta: thetaOf(p.chrom, p.pos),
  r: R.scatter[0] + 1 + (R.scatter[1] - R.scatter[0] - 2) * p.value,
}));

/** Polylines through (θ, r) rows sharing an `id`, in `k` order. */
const pathLines = (
  rows: LineRow[],
  stroke: string,
  strokeWidth: number,
  opacity: number
) =>
  chart(rows)
    .flow(group({ by: "id" }), scatter({ by: "k", x: "theta", y: "r" }))
    .mark(line({ stroke, strokeWidth, opacity }));

export const Genome: StoryObj = {
  render: () => {
    const container = initializeContainer();
    container.style.width = `${SIZE}px`;
    layer(
      // A layer's own `color` is not read (only a chart's); the one color
      // scale of the render is set on the first chart below.
      { coord: warpText(Coord.clock()) },
      [
        chart(polys, {
          color: Color.palette({
            ...CHROM_COLORS,
            ...HEAT_COLORS,
            bg: "#efefef",
            scbg: "#f7f7f7",
            bar: "#4a6fa5",
            tick: "#555555",
            none: "#ffffff",
          }),
        })
          .flow(group({ by: "id" }))
          .mark(polygon({ points: "ring", fill: "fill" })),
        chart(ribbons)
          .flow(group({ by: "id" }))
          .mark(polygon({ points: "ring", fill: "fill", opacity: 0.5 })),
        pathLines(linkLines, "color", 1.1, 0.7),
        pathLines(tickLines, "#666", 0.6, 1),
        chart(scatterPoints)
          .flow(scatter({ by: "id", x: "theta", y: "r" }))
          .mark(circle({ r: 1.4, fill: "#333" })),
        chart(tickLabels)
          .flow(scatter({ by: "id", x: "theta", y: "r" }))
          .mark(text({ text: "text", fontSize: 6.5, fill: "#555", textAnchor: "middle" })),
        chart(names)
          .flow(scatter({ by: "chrom", x: "theta", y: "r" }))
          .mark(text({ text: "text", fontSize: 11, fontWeight: 600, fill: "#222", textAnchor: "middle" })),
      ]
    ).render(container, { legend: false, axes: false, w: SIZE, h: SIZE });
    return container;
  },
};
