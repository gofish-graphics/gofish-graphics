/**
 * Warped text, for the coordinate-transforms proposal. Three behaviors a
 * piece of text can have under a coord (spellings undecided):
 *
 * - placed: the anchor is moved by the coord; the text stays upright and
 *   unbent (a point label).
 * - runs along: each glyph is placed and turned to the path at its own
 *   center, never bent (SVG `<textPath>`, Illustrator's Rainbow).
 * - bent: the glyph outlines go through the coord (Illustrator's envelope
 *   warps and its Skew path type).
 *
 * The engine has no glyph outlines, so `bent` and `runs along` draw
 * precomputed outlines (textOutlines.ts) as data-bound `polygon` rings.
 */
import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../../helper";
import {
  chart,
  group,
  line,
  polygon,
  rect,
  scatter,
  spread,
  Coord,
  Curve,
} from "../../../src/lib";
import { GoFishNode } from "../../../src/ast/_node";
import type { CoordinateTransform } from "../../../src/ast/coordinateTransforms/coord";
import { sentence, word, type Outlined } from "./textOutlines";
import {
  alongText,
  arcPath,
  envelope,
  presets,
  sCurve,
  type Pt,
} from "./textCoords";

const meta: Meta = { title: "Proposals/Coords/Warped Text" };
export default meta;

const INK = "#111";
const GUIDE = { stroke: "#9a9a9a", strokeWidth: 1, curve: Curve.linear() };

/** One row per contour of each glyph, in the string's frame, with `place`
 *  mapping a glyph's own points (em units, origin at its pen). */
const contourRows = (
  text: Outlined,
  place: (g: Outlined["glyphs"][number], p: Pt) => Pt = (g, [x, y]) => [
    g.x + x,
    y,
  ]
) =>
  text.glyphs.flatMap((g, i) =>
    g.contours.map((c, k) => ({
      glyph: i,
      contour: k,
      hole: c.hole,
      ring: c.points.map((p) => place(g, p)),
    }))
  );

/**
 * WALL (holes): a `polygon` is one ring (polygon.tsx:46, lowered as one
 * closed path by `ringItem`), so a letter's counters cannot cut it. The
 * outer contours are filled, and the counters are filled white on top, the
 * same paint-over shortcut world110m.ts declares for lakes.
 */
const glyphLayers = (rows: ReturnType<typeof contourRows>) => [
  chart(rows.filter((r) => !r.hole)).mark(
    polygon({ points: "ring", fill: INK })
  ),
  chart(rows.filter((r) => r.hole)).mark(
    polygon({ points: "ring", fill: "white" })
  ),
];

/** Rows with seg, i, x, y for polylines (one connected line per seg). */
const polylineRows = (lines: Pt[][]) =>
  lines.flatMap((l, s) => l.map(([x, y], i) => ({ seg: s, i, x, y })));
const polylines = (lines: Pt[][], style = GUIDE) =>
  chart(polylineRows(lines))
    .flow(group({ by: "seg" }), scatter({ by: "i", x: "x", y: "y" }))
    .mark(line(style));

// ─── 1. bent: envelopes ────────────────────────────────────────────────────

// Bent (outlines go through the coord). Intended code, spelling undecided:
//   chart({ coord: Coord.envelope(Envelope.arc()) })
//     .mark(text({ text: "GOFISH", bend: true }))
// The prototype: the word's outlines as rings in its own em units, in a
// coord that maps the word's box [0, width] x [0, capHeight] between a
// bottom and a top curve.
const H = word.capHeight;
const W = word.width;
const ENV = presets(W / H);
// The window reaches a little past the caps, so the round letters'
// overshoot stays inside the drawn extent.
const PAD = 0.03;

const envelopeStory = (name: keyof typeof ENV): StoryObj => ({
  render: () => {
    const container = initializeContainer();
    // The faint mesh: lines of constant x and of constant y, drawn through
    // the coord (the proposal's rule for a grid line).
    const mesh: Pt[][] = [
      ...Array.from({ length: 9 }, (_, i): Pt[] => [
        [(W * i) / 8, 0],
        [(W * i) / 8, H],
      ]),
      ...[0, 0.5, 1].map((f): Pt[] =>
        Array.from({ length: 33 }, (_, i): Pt => [(W * i) / 32, H * f])
      ),
    ];
    const [outer, holes] = glyphLayers(contourRows(word));
    chart(polylineRows(mesh), {
      coord: envelope(ENV[name], [-PAD, W + PAD], [-PAD, H + PAD]),
      axes: false,
      w: 360,
      h: 220,
    })
      .flow(group({ by: "seg" }), scatter({ by: "i", x: "x", y: "y" }))
      .mark(line(GUIDE))
      .layer(outer)
      .layer(holes)
      .render(container);
    return container;
  },
});

export const EnvelopeNone = envelopeStory("none");
export const EnvelopeArc = envelopeStory("arc");
export const EnvelopeBulge = envelopeStory("bulge");
export const EnvelopeFlag = envelopeStory("flag");
export const EnvelopeFish = envelopeStory("fish");

// ─── 2. along a path: bent and rigid ───────────────────────────────────────

const PATH = sCurve();
const along = alongText(PATH, sentence);

// Bent (outlines go through the coord). Intended, spelling undecided:
//   chart({ coord: Coord.along(path) })
//     .mark(text({ text: "Every glyph follows the curving road", bend: true }))
// x is arc length along the path (in ems of the text), y the offset to the
// left of travel; the baseline is on the path.
export const AlongBent: StoryObj = {
  render: () => {
    const container = initializeContainer();
    const [outer, holes] = glyphLayers(contourRows(sentence));
    // The guide is the line y = 0 of the coord, drawn through it.
    const guide: Pt[] = Array.from({ length: 65 }, (_, i): Pt => [
      (sentence.width * i) / 64,
      0,
    ]);
    chart(polylineRows([guide]), {
      coord: along.coord,
      axes: false,
      w: 640,
      h: 300,
    })
      .flow(group({ by: "seg" }), scatter({ by: "i", x: "x", y: "y" }))
      .mark(line(GUIDE))
      .layer(outer)
      .layer(holes)
      .render(container);
    return container;
  },
};

// Runs along (each glyph placed and turned at its center, never bent).
// Intended, spelling undecided:
//   chart({ coord: Coord.along(path) })
//     .mark(text({ text: "Every glyph follows the curving road", along: true }))
// WALL: no coord can say "turn but do not bend", so the placement is done
// here: each glyph's center on the baseline goes to the path point at that
// arc length, and the glyph turns to the tangent there. The result is drawn
// in a plain plane (an identity `Coord.geo`, for its one-factor fit) in the
// path's own units.
const plane = (box: { minX: number; maxX: number; minY: number; maxY: number }) =>
  Coord.geo((p) => p, { lon: [box.minX, box.maxX], lat: [box.minY, box.maxY] });
export const AlongRigid: StoryObj = {
  render: () => {
    const container = initializeContainer();
    const p = arcPath(PATH);
    const { em, start } = along;
    const rows = contourRows(sentence, (g, [x, y]) => {
      const s = start + (g.x + g.advance / 2) * em;
      const [cx, cy] = p.at(s);
      const [tx, ty] = p.tangent(s);
      const dx = (x - g.advance / 2) * em;
      const dy = y * em;
      return [cx + tx * dx - ty * dy, cy + ty * dx + tx * dy];
    });
    const [outer, holes] = glyphLayers(rows);
    // The guide: the stretch of the path the text covers.
    const guide = Array.from({ length: 129 }, (_, i) =>
      p.at(start + ((sentence.width * em) * i) / 128)
    );
    chart(polylineRows([guide]), {
      coord: plane(along.box),
      axes: false,
      w: 640,
      h: 300,
    })
      .flow(group({ by: "seg" }), scatter({ by: "i", x: "x", y: "y" }))
      .mark(line(GUIDE))
      .layer(outer)
      .layer(holes)
      .render(container);
    return container;
  },
};

// ─── 3. placed: point labels under Coord.clock ─────────────────────────────

// WALL: text inside a coord is not moved by it (#952). As in the periodic
// table prototype, the center of each label lowered inside a coord marked
// by `warpLabels` goes through the coord's transform; the glyphs stay
// upright. Touches only coords marked here.
const WARP = "__warpLabels";
const proto = GoFishNode.prototype as any;
if (!proto[WARP]) {
  proto[WARP] = true;
  const lower = proto.INTERNAL_lower;
  proto.INTERNAL_lower = function (
    space: CoordinateTransform | undefined,
    override?: any
  ) {
    if (this.type === "label" && space && (space as any)[WARP]) {
      const t = override ?? this._displayTransform;
      const [tx, ty] = [t?.translate?.[0] ?? 0, t?.translate?.[1] ?? 0];
      const [dx, dy] = this.intrinsicDims;
      const cx = tx + dx.min + dx.size / 2;
      const cy = ty + dy.min + dy.size / 2;
      const [wx, wy] = space.transform([cx, cy]);
      override = { ...t, translate: [tx + wx - cx, ty + wy - cy] };
    }
    return lower.call(this, space, override);
  };
}
const warpLabels = (space: CoordinateTransform): CoordinateTransform =>
  ({ ...space, [WARP]: true }) as CoordinateTransform;

const months = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
].map((month, i) => ({
  month,
  rain: [78, 70, 92, 88, 96, 84, 72, 80, 86, 98, 104, 90][i],
}));

// Placed (anchor moved by the coord, text upright and unbent). Intended:
// exactly this code, with the label following the coord by default.
const placedStory = (warp: boolean): StoryObj => ({
  render: () => {
    const container = initializeContainer();
    const coord = Coord.clock({ innerRadius: 0.25 });
    chart(months, {
      coord: warp ? warpLabels(coord) : coord,
      axes: false,
      w: 320,
      h: 320,
    })
      .flow(spread({ by: "month", dir: "x", spacing: 0 }))
      .mark(
        rect({ h: "rain", fill: "#e4e4e4", stroke: INK, strokeWidth: 0.75 }).label(
          "month",
          { placement: "center", fontSize: 11 }
        )
      )
      .render(container);
    return container;
  },
});

export const PlacedToday = placedStory(false);
export const Placed = placedStory(true);
