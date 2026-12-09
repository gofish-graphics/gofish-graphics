// Data for the Circos prototype: the 24 human chromosomes with their hg38
// lengths (GRCh38 primary assembly, in base pairs), and synthetic tracks
// made with a seeded RNG: a per-bin density (bar track), a per-bin heat
// value (heatmap track), ~150 scatter points, and ~30 links between pairs of
// genomic positions.

import { rng } from "./tcHelpers";

export const chromosomes: { chrom: string; length: number }[] = [
  { chrom: "chr1", length: 248956422 },
  { chrom: "chr2", length: 242193529 },
  { chrom: "chr3", length: 198295559 },
  { chrom: "chr4", length: 190214555 },
  { chrom: "chr5", length: 181538259 },
  { chrom: "chr6", length: 170805979 },
  { chrom: "chr7", length: 159345973 },
  { chrom: "chr8", length: 145138636 },
  { chrom: "chr9", length: 138394717 },
  { chrom: "chr10", length: 133797422 },
  { chrom: "chr11", length: 135086622 },
  { chrom: "chr12", length: 133275309 },
  { chrom: "chr13", length: 114364328 },
  { chrom: "chr14", length: 107043718 },
  { chrom: "chr15", length: 101991189 },
  { chrom: "chr16", length: 90338345 },
  { chrom: "chr17", length: 83257441 },
  { chrom: "chr18", length: 80373285 },
  { chrom: "chr19", length: 58617616 },
  { chrom: "chr20", length: 64444167 },
  { chrom: "chr21", length: 46709983 },
  { chrom: "chr22", length: 50818468 },
  { chrom: "chrX", length: 156040895 },
  { chrom: "chrY", length: 57227415 },
];

/** Circos's own chromosome palette (the UCSC ideogram colors, `chr1`..`chrY`
 *  in circos's `colors.ucsc.conf`). */
export const CHROM_COLORS: Record<string, string> = {
  chr1: "#996600", chr2: "#666600", chr3: "#99991e", chr4: "#cc0000",
  chr5: "#ff0000", chr6: "#ff00cc", chr7: "#ffcccc", chr8: "#ff9900",
  chr9: "#ffcc00", chr10: "#ffff00", chr11: "#ccff00", chr12: "#00ff00",
  chr13: "#358000", chr14: "#0000cc", chr15: "#6699ff", chr16: "#99ccff",
  chr17: "#00ffff", chr18: "#ccffff", chr19: "#9900cc", chr20: "#cc33ff",
  chr21: "#cc99ff", chr22: "#666666", chrX: "#999999", chrY: "#cccccc",
};

/** Seven heat classes. The engine has one color scale per render
 *  (gofish.tsx:1276-1288), categorical here for the chromosomes, so the
 *  heat track's continuous value is quantized into keys of that palette. */
export const HEAT_COLORS: Record<string, string> = {
  h0: "#fff5eb", h1: "#fee6ce", h2: "#fdd0a2", h3: "#fdae6b",
  h4: "#fd8d3c", h5: "#e6550d", h6: "#a63603",
};
export const heatClass = (heat: number) =>
  `h${Math.min(6, Math.floor(heat * 7))}`;

export const MB = 1e6;
/** Bin size for the bar and heat tracks. */
export const BIN = 5 * MB;

/** The id of the bin that holds a locus. */
export const binOf = (chrom: string, pos: number) =>
  `${chrom}:${Math.floor(pos / BIN) * BIN}`;

const rand = rng(1347);

/** A smooth random walk per chromosome, so neighboring bins correlate the
 *  way real coverage does. */
const walk = (n: number, lo: number, hi: number) => {
  let v = lo + (hi - lo) * rand();
  return Array.from({ length: n }, () => {
    v += (rand() - 0.5) * 0.35 * (hi - lo);
    v = Math.max(lo, Math.min(hi, v));
    return v;
  });
};

export const bins: {
  bin: string;
  chrom: string;
  start: number;
  end: number;
  size: number;
  density: number;
  heat: number;
  heatClass: string;
}[] = chromosomes.flatMap(({ chrom, length }) => {
  const n = Math.ceil(length / BIN);
  const density = walk(n, 0.05, 1);
  const heat = walk(n, 0, 1);
  return Array.from({ length: n }, (_, i) => {
    const start = i * BIN;
    const end = Math.min(length, start + BIN);
    return {
      bin: `${chrom}:${start}`,
      chrom,
      start,
      end,
      size: end - start,
      density: Math.round(density[i] * 1000) / 1000,
      heat: Math.round(heat[i] * 1000) / 1000,
      heatClass: heatClass(heat[i]),
    };
  });
});

const TOTAL = chromosomes.reduce((s, c) => s + c.length, 0);

/** A genomic position drawn uniformly over the genome. */
const randomLocus = () => {
  let x = rand() * TOTAL;
  for (const { chrom, length } of chromosomes) {
    if (x < length) return { chrom, pos: Math.round(x) };
    x -= length;
  }
  return { chrom: "chr1", pos: 0 };
};

export const points: { id: number; chrom: string; pos: number; value: number }[] =
  Array.from({ length: 150 }, (_, id) => ({
    id,
    ...randomLocus(),
    value: Math.round((0.15 + 0.85 * rand() ** 1.5) * 1000) / 1000,
  }));

/** Links between pairs of loci on different chromosomes; a third carry a
 *  width (a span on each end, drawn as a ribbon), the rest are single
 *  positions (a line). `source` / `target` name the bins that hold the two
 *  ends, for the native attempt, which can only attach to drawn bins. */
export const links: {
  id: number;
  a: { chrom: string; pos: number };
  b: { chrom: string; pos: number };
  width: number;
  source: string;
  target: string;
}[] = Array.from({ length: 30 }, (_, id) => {
  const a = randomLocus();
  let b = randomLocus();
  while (b.chrom === a.chrom) b = randomLocus();
  const width = id % 3 === 0 ? Math.round((15 + 25 * rand()) * MB) : 0;
  return {
    id,
    a,
    b,
    width,
    source: binOf(a.chrom, a.pos),
    target: binOf(b.chrom, b.pos),
  };
});
