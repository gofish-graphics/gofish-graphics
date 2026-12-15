/**
 * A Circos plot of a small synthetic genome under `Coord.clock()`, built
 * up one stage at a time: the sectors, the tracks inside them, a tick scale
 * on each sector, and the links between them. Every position comes from
 * the data through ordinary operators; nothing is computed in the story.
 */
import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import {
  chart,
  circle,
  join,
  layer,
  line,
  rect,
  resolve,
  scatter,
  selectAll,
  spread,
  Color,
  Coord,
  Curve,
} from "../../src/lib";

const meta: Meta = {
  title: "Forward Syntax/Circos",
};
export default meta;

// ─── Data: a synthetic genome, in megabases ──────────────────────────────

/** A small deterministic random source, so the story draws the same
 *  picture every time. */
const random = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

const chromosomes = [
  { chrom: "chr1", length: 248 },
  { chrom: "chr2", length: 242 },
  { chrom: "chr3", length: 198 },
  { chrom: "chr4", length: 190 },
  { chrom: "chr5", length: 181 },
  { chrom: "chr6", length: 171 },
  { chrom: "chr7", length: 159 },
  { chrom: "chr8", length: 145 },
];

/** Cytoband-like ideogram bands: stretches of 6 to 20 Mb, light and dark
 *  in turn, with the centromere about two fifths of the way along. */
const bands = chromosomes.flatMap(({ chrom, length }, c) => {
  const next = random(11 + c);
  const stains = ["gneg", "gpos25", "gneg", "gpos75", "gneg", "gpos50"];
  const centromere = Math.round(length * (0.35 + 0.1 * next()));
  const out: { chrom: string; start: number; end: number; stain: string }[] =
    [];
  for (let start = 0, i = 0; start < length; i++) {
    const end = Math.min(length, start + 6 + Math.round(14 * next()));
    const stain =
      start <= centromere && centromere < end
        ? "acen"
        : stains[(i + c) % stains.length];
    out.push({ chrom, start, end, stain });
    start = end;
  }
  return out;
});

/** A value in 5 Mb bins: a smooth swell along each chromosome. */
const bins = chromosomes.flatMap(({ chrom, length }, c) => {
  const next = random(101 + c);
  const out: { chrom: string; start: number; end: number; value: number }[] =
    [];
  for (let start = 0; start < length; start += 5)
    out.push({
      chrom,
      start,
      end: Math.min(length, start + 5),
      value:
        Math.round(
          100 *
            (0.5 +
              0.3 * Math.sin(start / 17 + c) +
              0.2 * next())
        ) / 100,
    });
  return out;
});

/** Twenty scattered measurements on each chromosome. */
const points = chromosomes.flatMap(({ chrom, length }, c) => {
  const next = random(1001 + c);
  return Array.from({ length: 20 }, () => ({
    chrom,
    pos: Math.round(length * next()),
    score: Math.round(100 * next()) / 100,
  }));
});

/** Twelve links between loci on different chromosomes. */
const links = (() => {
  const next = random(7);
  return Array.from({ length: 12 }, (_, i) => {
    const a = chromosomes[i % chromosomes.length];
    const b =
      chromosomes[(i + 1 + Math.floor(next() * 6)) % chromosomes.length];
    return {
      link: i,
      from: a.chrom,
      fromPos: Math.round(a.length * next()),
      to: b.chrom,
      toPos: Math.round(b.length * next()),
    };
  });
})();

/** Every genomic coordinate is in megabases, so one scale reads them all. */
const schema = { start: "Mb", end: "Mb", pos: "Mb", length: "Mb" } as const;

const CHROMS = Color.palette({
  chr1: "#e15759",
  chr2: "#f28e2b",
  chr3: "#edc948",
  chr4: "#59a14f",
  chr5: "#76b7b2",
  chr6: "#4e79a7",
  chr7: "#b07aa1",
  chr8: "#9c755f",
});

const STAINS = Color.palette({
  gneg: "#f4f4f4",
  gpos25: "#c8c8c8",
  gpos50: "#969696",
  gpos75: "#5a5a5a",
  acen: "#d1495b",
});
const HEAT = Color.gradient(["#fff5eb", "#fd8d3c", "#7f2704"]);

// ─── Stage 1: one sector per chromosome ──────────────────────────────────

/** Stage 1 with no names: the sectors alone. */
export const SectorsWithoutNames: StoryObj = {
  render: () => {
    const container = initializeContainer();
    chart(chromosomes, {
      coord: Coord.clock({ innerRadius: 0.6 }),
      color: CHROMS,
      axes: false,
      legend: false,
      w: 520,
      h: 520,
    })
      .flow(spread({ by: "chrom", dir: "theta", spacing: 0.02 }))
      .mark(rect({ w: "length", h: 14, fill: "chrom" }))
      .render(container);
    return container;
  },
};

/** Stage 1 with each sector named outside its arc. */
export const Sectors: StoryObj = {
  render: () => {
    const container = initializeContainer();
    chart(chromosomes, {
      coord: Coord.clock({ innerRadius: 0.6 }),
      color: CHROMS,
      axes: false,
      legend: false,
      w: 520,
      h: 520,
    })
      .flow(spread({ by: "chrom", dir: "theta", spacing: 0.02 }))
      .mark(
        rect({ w: "length", h: 14, fill: "chrom" }).label("chrom", {
          placement: "outset",
        })
      )
      .render(container);
    return container;
  },
};

// ─── Stage 2: tracks inside each sector ──────────────────────────────────

/** Each row placed across its stretch of the chromosome, along theta. */
const span = () => scatter({ dims: { theta: { min: "start", max: "end" } } });

const scatterRing = () =>
  chart()
    .flow(
      join(points, { on: "chrom" }),
      scatter({ dims: { theta: "pos", r: "score" } })
    )
    .mark(circle({ r: 1.5, fill: "#333" }));
const heatRing = () =>
  chart({ color: HEAT })
    .flow(join(bins, { on: "chrom" }), span())
    .mark(rect({ h: 10, fill: "value" }));
const barRing = () =>
  chart()
    .flow(join(bins, { on: "chrom" }), span())
    .mark(rect({ h: "value", fill: "#4a6fa5" }));
const ideogram = () =>
  chart({ color: STAINS })
    .flow(join(bands, { on: "chrom" }), span())
    .mark(rect({ h: 12, fill: "stain" }));

/** The rings of one sector, from the inside out. Each reads its own rows of
 *  the sector's chromosome and places them by genomic position along
 *  theta. The sector is a box as long as its chromosome (`w: "length"`), so
 *  every sector is in one scale of megabases and the sectors fill the turn. */
const tracks = (anchors = false) =>
  layer({ w: "length" }, [
    spread({ dir: "r", spacing: 4 }, [
      ...(anchors ? [anchorRing()] : []),
      scatterRing(),
      heatRing(),
      barRing(),
      ideogram(),
    ]),
  ]);

/** The genome under the clock: one sector per chromosome. */
const genome = () =>
  chart(chromosomes, {
    coord: Coord.clock({ innerRadius: 0.35 }),
    schema,
    axes: false,
    legend: false,
    w: 560,
    h: 560,
  })
    .flow(spread({ by: "chrom", dir: "theta", spacing: 0.02 }));

// Each dot's 3 px are read as radians on theta, so the scatter ring claims
// far more of the turn than its dots draw (#1290's open item: a pixel
// length along an angle).
export const Tracks: StoryObj = {
  render: () => {
    const container = initializeContainer();
    genome().mark(tracks()).render(container);
    return container;
  },
};

/** The rings with no scatter: no mark with a size in pixels on theta. */
export const TracksWithoutScatter: StoryObj = {
  render: () => {
    const container = initializeContainer();
    genome()
      .mark(
        layer({ w: "length" }, [
          spread({ dir: "r", spacing: 4 }, [heatRing(), barRing(), ideogram()]),
        ])
      )
      .render(container);
    return container;
  },
};

// ─── Stage 3: a tick scale on each sector ────────────────────────────────

/** Each sector should draw its own axis from 0 to its length. Not yet: the
 *  spelling the guide rule intends, `axes: { theta: { at: "end" } }`, is
 *  an error on a chart nested in a coord, which reads as a chart with no
 *  coord, and with `x` no axis is drawn, since the sector does not own the
 *  megabase scale. So this stage draws the ideogram alone, with no ticks. */
export const TickScales: StoryObj = {
  render: () => {
    const container = initializeContainer();
    genome()
      .mark(
        layer({ w: "length" }, [
          chart({ color: STAINS, axes: { x: true, y: false } })
            .flow(join(bands, { on: "chrom" }), span())
            .mark(rect({ h: 12, fill: "stain" })),
        ])
      )
      .render(container);
    return container;
  },
};

/** PROTOTYPE (circos-ticks-proto): the ideogram asks for its theta axis at
 *  the outer edge, and the coord draws it along the sector's box only. */
export const TickScalesProto: StoryObj = {
  render: () => {
    const container = initializeContainer();
    genome()
      .mark(
        layer({ w: "length" }, [
          spread({ dir: "r", spacing: 4 }, [
            heatRing(),
            barRing(),
            chart({ color: STAINS, axes: { theta: { at: "end" } } })
              .flow(join(bands, { on: "chrom" }), span())
              .mark(rect({ h: 12, fill: "stain" })),
          ]),
        ])
      )
      .render(container);
    return container;
  },
};

// ─── Stage 4: links through the center ───────────────────────────────────

/** Both ends of every link, as loci: the anchors the links attach to. */
const linkEnds = links.flatMap((l) => [
  { chrom: l.from, pos: l.fromPos, end: `${l.link}a` },
  { chrom: l.to, pos: l.toPos, end: `${l.link}b` },
]);
const linkRows = links.map((l) => ({
  link: l.link,
  chrom: l.from,
  source: `${l.link}a`,
  target: `${l.link}b`,
}));

/** A ring of dots at the link ends, inside the scatter. (`blank()` would
 *  draw nothing, but it cannot be named.) */
const anchorRing = () =>
  chart()
    .flow(
      join(linkEnds, { on: "chrom" }),
      scatter({ by: "end", dims: { theta: "pos" } })
    )
    .mark(circle({ r: 1.5, fill: "#333" }).name("anchors"));

/** The links are a chart with no coord in a layer around the genome, so
 *  they are drawn straight on the page between the anchors' places. Not
 *  yet: a ref across the coord boundary reads the anchor in the coord's
 *  own units, not on the page (#605), so every link lands in the bottom
 *  left corner. */
export const Links: StoryObj = {
  render: () => {
    const container = initializeContainer();
    layer([
      genome().mark(tracks(true)),
      chart(linkRows, { color: CHROMS })
        .flow(resolve(["source", "target"], { from: selectAll("anchors") }))
        .mark(
          line({
            from: "source",
            to: "target",
            stroke: "chrom",
            strokeWidth: 1.2,
            opacity: 0.7,
            curve: Curve.bezier(),
          })
        ),
    ]).render(container, { w: 560, h: 560 });
    return container;
  },
};
