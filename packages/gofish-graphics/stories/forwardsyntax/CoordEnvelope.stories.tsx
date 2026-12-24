/**
 * `Coord.envelope(shape, { y })`: coordinates inside a closed shape, each
 * row of it the whole of x, and y up the shape by length or by area. The
 * shape is read, never drawn: here it is a bottle drawn beside, and named.
 */
import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import {
  chart,
  Color,
  createName,
  image,
  layer,
  polygon,
  rect,
  ref,
  spread,
  stack,
  text,
  Coord,
} from "../../src/lib";

const meta: Meta = {
  title: "Forward Syntax/Coord Envelope",
};
export default meta;

const smooth = (a: number, b: number, h: number) => {
  const t = Math.max(0, Math.min(1, (h - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** A wine bottle's half width at height `h` (0 at the bottom, 1 at the
 *  top), as a share of its width: a rounded heel, a straight body, a
 *  shoulder, a long neck and a lip. */
const bottleHalf = (h: number) => {
  const body = 0.44 + Math.sqrt(Math.min(1, h / 0.03)) * 0.06;
  const lip = h > 0.93 ? 0.025 : 0;
  return body + (0.14 - body) * smooth(0.52, 0.72, h) + lip;
};

/** A `w` by `h` outline of the bottle, in pixels, y down. */
const bottle = (w: number, h: number, n = 120): [number, number][] => {
  const right: [number, number][] = [];
  const left: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    right.push([(0.5 + bottleHalf(t)) * w, (1 - t) * h]);
    left.push([(0.5 - bottleHalf(t)) * w, (1 - t) * h]);
  }
  return [...right, ...left.reverse()];
};

/** A bottle filled to `share` of its volume, labeled. */
const filledBottle = (share: number, measure: "length" | "area") => {
  const glass = createName(`bottle-${measure}-${share}`);
  const fill = [
    { part: "wine", amount: share },
    { part: "air", amount: 100 - share },
  ];
  return layer([
    polygon({
      points: bottle(80, 240),
      fill: "white",
      stroke: "#4a3b3b",
      strokeWidth: 1.5,
    }).name(glass),
    chart(fill, {
      coord: Coord.envelope(ref(glass), { y: measure }),
      axes: false,
      legend: false,
      // The air is the bottle's own white: what is left of 100 percent.
      scales: { discrete: { color: Color.palette({ wine: "#8c1c3a", air: "white" }) } },
    })
      .flow(stack({ by: "part", dir: "y" }))
      .mark(rect({ h: "amount", fill: "part" })),
  ]);
};

const SHARES = [30, 60, 75, 100];

/** `parts` in a row under a title. */
const titled = (title: string, parts: ReturnType<typeof layer>[]) =>
  spread({ dir: "y", spacing: 16, alignment: "middle" }, [
    text({ text: title, font: { size: 14 } }),
    spread({ dir: "x", spacing: 24 }, parts),
  ]);

export const BottlesByArea: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Bottles filled by area",
      description:
        "Four wine bottles filled to 30, 60, 75 and 100 percent of their volume, each fill a stack of wine and air in the coordinates of the bottle it lands on.",
    },
  },
  render: () => {
    const container = initializeContainer();
    titled(
      "Share of the bottle filled, by area",
      SHARES.map((s) => filledBottle(s, "area"))
    ).render(container, { w: 480, h: 340, legend: false });
    return container;
  },
};

export const BottlesByLength: StoryObj = {
  render: () => {
    const container = initializeContainer();
    titled(
      "Share of the bottle filled, by height",
      SHARES.map((s) => filledBottle(s, "length"))
    ).render(container, { w: 480, h: 340, legend: false });
    return container;
  },
};

/** A layered drink: three parts stacked by the share of the bottle each
 *  fills. */
export const StackedByArea: StoryObj = {
  render: () => {
    const container = initializeContainer();
    const glass = createName("layered");
    const parts = [
      { part: "grenadine", amount: 20 },
      { part: "juice", amount: 45 },
      { part: "rum", amount: 25 },
      { part: "air", amount: 10 },
    ];
    titled("A layered drink, by area", [
      layer([
        polygon({
          points: bottle(120, 300),
          fill: "white",
          stroke: "#4a3b3b",
          strokeWidth: 1.5,
        }).name(glass),
        chart(parts, {
          coord: Coord.envelope(ref(glass), { y: "area" }),
          axes: false,
          scales: {
            discrete: {
              color: Color.palette({
                grenadine: "#b3123a",
                juice: "#f2a33a",
                rum: "#c9822f",
                air: "white",
              }),
            },
          },
        })
          .flow(stack({ by: "part", dir: "y" }))
          .mark(rect({ h: "amount", fill: "part" })),
      ]),
    ]).render(container, { w: 320, h: 380, legend: false });
    return container;
  },
};

/** The grid of a bottle's own coordinates, its rows by height and by the
 *  share of the bottle under them. The bottle is inline, inside the coord,
 *  where y runs up, so its points are turned over. */
const bottleGrid = (measure: "length" | "area") =>
  chart([{ part: "bottle", amount: 100 }], {
    coord: Coord.envelope(
      polygon({ points: bottle(100, 300).map(([x, y]) => [x, 300 - y]) }),
      { y: measure }
    ),
    axes: { x: false, y: { title: `share by ${measure}` } },
    grid: true,
    w: 200,
    h: 340,
  })
    .flow(stack({ by: "part", dir: "y" }))
    .mark(
      rect({ h: "amount", fill: "none", stroke: "#4a3b3b", strokeWidth: 1.5 })
    );

export const GridByLengthAndArea: StoryObj = {
  render: () => {
    const container = initializeContainer();
    spread({ dir: "x", spacing: 20 }, [
      bottleGrid("length"),
      bottleGrid("area"),
    ]).render(container, { w: 440, h: 360 });
    return container;
  },
};

/** The same bottle as a picture: an SVG of a glass bottle, its wall drawn
 *  opaque and its inside a faint tint, on a clear background. */
const bottlePicture = (() => {
  // The outline in hundredths of a pixel, whole numbers, so the Python
  // port writes the same text.
  const hundredths = (v: number) => Math.floor(v * 100 + 0.5);
  const d =
    bottle(77, 237)
      .map(
        ([x, y], i) =>
          `${i === 0 ? "M" : "L"}${hundredths(x + 1.5)},${hundredths(y + 1.5)}`
      )
      .join("") + "Z";
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="240" viewBox="0 0 80 240">` +
    `<path transform="scale(0.01)" d="${d}" fill="#cfe3d6" fill-opacity="0.15" stroke="#2f4a3a" stroke-width="300" stroke-linejoin="round"/>` +
    `<path d="M14,150 L14,215" stroke="white" stroke-opacity="0.4" stroke-width="5" stroke-linecap="round"/>` +
    `<rect x="28" y="1.5" width="24" height="16" rx="2" fill="#5a2a35"/>` +
    `</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
})();

/** The picture filled to `share` of its volume: the coord reads the
 *  outline traced from the picture's opaque pixels. The picture is painted
 *  over the wine (`zOrder`), so the glass wall and the cap stay on top and
 *  the wine shows through the picture's faint inside. */
const filledPicture = (share: number) => {
  const glass = createName(`picture-${share}`);
  return layer([
    image({ href: bottlePicture, h: 240 }).name(glass).zOrder(1),
    chart(
      [
        { part: "wine", amount: share },
        { part: "air", amount: 100 - share },
      ],
      {
        coord: Coord.envelope(ref(glass), { y: "area" }),
        axes: false,
        legend: false,
        scales: { discrete: { color: Color.palette({ wine: "#8c1c3a", air: "transparent" }) } },
      }
    )
      .flow(stack({ by: "part", dir: "y" }))
      .mark(rect({ h: "amount", fill: "part" })),
  ]);
};

/** Bottle pictures filled by area: the outline the coord fills is traced
 *  from each picture's opaque pixels. */
export const PictureBottlesByArea: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Bottle pictures filled by area",
      description:
        "Four pictures of a glass bottle filled to 30, 60, 75 and 100 percent of their volume, the outline each fill takes traced from the picture's opaque pixels.",
    },
  },
  render: () => {
    const container = initializeContainer();
    titled(
      "Bottle pictures, filled by area",
      SHARES.map((s) => filledPicture(s))
    ).render(container, { w: 480, h: 340, legend: false });
    return container;
  },
};
