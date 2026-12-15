/**
 * A Circos plot of a small synthetic genome under `Coord.clock()`, built
 * up one stage at a time: the sectors, the rings inside them, and a tick
 * scale on each sector. Every position comes from the data through
 * ordinary operators; nothing is computed in the story.
 */
import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import {
  chart,
  circle,
  join,
  layer,
  rect,
  scatter,
  spread,
  stack,
  Color,
  Coord,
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

/** Cytoband-like ideogram bands that tile each chromosome: stretches of 6
 *  to 20 Mb, light and dark in turn, with the centromere about two fifths
 *  of the way along. */
const bands = chromosomes.flatMap(({ chrom, length }, c) => {
  const next = random(11 + c);
  const stains = ["gneg", "gpos25", "gneg", "gpos75", "gneg", "gpos50"];
  const centromere = Math.round(length * (0.35 + 0.1 * next()));
  const out: { chrom: string; start: number; size: number; stain: string }[] =
    [];
  for (let start = 0, i = 0; start < length; i++) {
    const end = Math.min(length, start + 6 + Math.round(14 * next()));
    const stain =
      start <= centromere && centromere < end
        ? "acen"
        : stains[(i + c) % stains.length];
    out.push({ chrom, start, size: end - start, stain });
    start = end;
  }
  return out;
});

/** A value in 5 Mb bins that tile each chromosome: a smooth swell along
 *  it. */
const bins = chromosomes.flatMap(({ chrom, length }, c) => {
  const next = random(101 + c);
  const out: { chrom: string; start: number; size: number; value: number }[] =
    [];
  for (let start = 0; start < length; start += 5)
    out.push({
      chrom,
      start,
      size: Math.min(length, start + 5) - start,
      value:
        Math.round(
          100 * (0.5 + 0.3 * Math.sin(start / 17 + c) + 0.2 * next())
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

/** Every genomic coordinate is in megabases, so one scale reads them all. */
const schema = { length: "Mb", size: "Mb", pos: "Mb" } as const;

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

/** One sector per chromosome, as long as it, named outside its arc. */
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

// ─── Stage 2: rings inside each sector ───────────────────────────────────

/** The rows of a ring tile its chromosome, so a ring is a stack of their
 *  lengths along theta, from the chromosome's start. */
const tiles = () => stack({ by: "start", dir: "theta" });

const scatterRing = () =>
  chart({ h: 60 })
    .flow(
      join(points, { on: "chrom" }),
      scatter({ dims: { theta: "pos", r: "score" } })
    )
    .mark(circle({ r: 1.5, fill: "#333" }));
const heatRing = () =>
  chart({ color: HEAT })
    .flow(join(bins, { on: "chrom" }), tiles())
    .mark(rect({ w: "size", h: 10, fill: "value" }));
const barRing = () =>
  chart()
    .flow(join(bins, { on: "chrom" }), tiles())
    .mark(rect({ w: "size", h: "value", fill: "#4a6fa5" }));
const ideogram = (axes?: { theta: { at: "end" } }) =>
  chart({ color: STAINS, axes })
    .flow(join(bands, { on: "chrom" }), tiles())
    .mark(rect({ w: "size", h: 12, fill: "stain" }));

/**
 * A sector: its rings, from the inside out, each reading its own rows of
 * the sector's chromosome. The sector is a box as long as its chromosome
 * (`w: "length"`), so every sector is in one scale of megabases.
 *
 * TODO: `w: "length"` here is not read as a field: the layer's own size is
 * the string "length", which has no room, so the sector inherits the
 * genome's scale and takes the length of its rings. It draws right only for
 * that. `spread({ dir: "r", w: "length" }, rings)` reads the field, but
 * fits the one megabase domain all sectors share into each sector's box,
 * which shrinks the short chromosomes (an open question about the content
 * of a data-valued box in its own unit).
 */
const sector = (rings: ReturnType<typeof chart>[]) =>
  layer({ w: "length" }, [spread({ dir: "r", spacing: 4 }, rings)]);

/** The genome under the clock: one sector per chromosome. */
const genome = () =>
  chart(chromosomes, {
    coord: Coord.clock({ innerRadius: 0.35 }),
    schema,
    axes: false,
    legend: false,
    w: 560,
    h: 560,
  }).flow(spread({ by: "chrom", dir: "theta", spacing: 0.02 }));

/** The rings of every sector: dots, a heat map, bars and the ideogram. */
export const Rings: StoryObj = {
  render: () => {
    const container = initializeContainer();
    genome()
      .mark(sector([scatterRing(), heatRing(), barRing(), ideogram()]))
      .render(container);
    return container;
  },
};

// ─── Stage 3: a tick scale on each sector ────────────────────────────────


/** The whole plot: the rings, with a megabase scale along the outside of
 *  each sector's ideogram, from 0 at the sector's start. */
export const Circos: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Circos",
      description:
        "A synthetic eight-chromosome genome drawn as a Circos plot, with a ring of measurements, a heat map, bars and a banded ideogram in every chromosome's sector, and a megabase scale along each one.",
    },
  },
  render: () => {
    const container = initializeContainer();
    genome()
      .mark(
        sector([
          scatterRing(),
          heatRing(),
          barRing(),
          ideogram({ theta: { at: "end" } }),
        ])
      )
      .render(container);
    return container;
  },
};
