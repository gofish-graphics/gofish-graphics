/**
 * An image's outline, traced from its picture (`geometry/traceAlpha.ts`,
 * `shapes/imageOutline.ts`): known masks traced, a traced shape filled by
 * area, a picture with no clear pixel read as its box, and the trace done
 * only when something reads the outline.
 *
 * The browser's image loading and canvas are stood in for: a picture here
 * is a mask function, which a stand-in `Image` loads and a stand-in canvas
 * draws.
 *
 * Run: `pnpm build && tsx src/tests/imageOutline.test.ts` (wired as
 * `pnpm test:image-outline`). Charts are drawn with `dist`, for the same
 * lodash-ESM reason as `baseline.test.ts`.
 */

// @ts-ignore -- dist may not exist at typecheck time; the test script builds first.
import * as GoFish from "../../dist/index.js";
import { traceAlpha } from "../ast/geometry/traceAlpha";
import { intersectRings } from "../ast/geometry/clip";
import { ringArea } from "../ast/geometry/ring";
import { ringExtent } from "../ast/geometry/box";
import { imageOutlines, rememberPicture } from "../ast/shapes/imageOutline";
import { check, items, report, type Pt } from "./testHelpers";

const { chart, layer, image, rect, stack, ref, createName, Coord } =
  GoFish as any;

type Mask = (x: number, y: number) => number;

/** A `w` by `h` alpha mask, one byte per pixel, read at pixel centers. */
const raster = (w: number, h: number, mask: Mask): Uint8ClampedArray => {
  const a = new Uint8ClampedArray(w * h);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) a[j * w + i] = mask(i + 0.5, j + 0.5);
  return a;
};

const area = ringArea;

const extent = (ring: readonly Pt[]) => {
  const e = ringExtent(ring);
  return [e.minX, e.minY, e.maxX, e.maxY];
};

function knownMasks() {
  // A rectangle from (10, 5) to (30, 25) in a 40 by 30 picture.
  const box = traceAlpha(
    raster(40, 30, (x, y) => (x > 10 && x < 30 && y > 5 && y < 25 ? 255 : 0)),
    40,
    30,
    127.5
  );
  check(
    "a rectangle traces as one ring on its pixels' edges",
    box.length === 1 &&
      extent(box[0]).join() === "10,5,30,25" &&
      // its corners are cut by half a pixel's diagonal: 4 · 1/8 px²
      Math.abs(area(box[0]) - (400 - 0.5)) < 1e-9,
    box.map(extent)
  );

  // An L: a 20 by 20 square with its top-right 10 by 10 quarter clear.
  const l = traceAlpha(
    raster(30, 30, (x, y) =>
      x > 5 && x < 25 && y > 5 && y < 25 && !(x > 15 && y < 15) ? 255 : 0
    ),
    30,
    30,
    127.5
  );
  check(
    "an L traces as one ring of its area, its inner corner kept",
    l.length === 1 &&
      Math.abs(area(l[0]) - (300 - 0.5)) < 1e-9 &&
      l[0].some(([x, y]) => x === 15 && Math.abs(y - 15) <= 0.5),
    l.map(extent)
  );

  // A disc of radius 30, antialiased over a pixel, and a hole in a ring.
  const cx = 40;
  const cy = 40;
  const r = 30;
  const disc: Mask = (x, y) =>
    255 * Math.max(0, Math.min(1, r + 0.5 - Math.hypot(x - cx, y - cy)));
  const circle = traceAlpha(raster(80, 80, disc), 80, 80, 127.5);
  const off = Math.max(
    ...circle[0].map(([x, y]) => Math.abs(Math.hypot(x - cx, y - cy) - r))
  );
  check(
    "a disc traces within 1.5 px of its circle",
    circle.length === 1 && off < 1.5,
    off
  );
  const donut = traceAlpha(
    raster(80, 80, (x, y) =>
      Math.abs(Math.hypot(x - cx, y - cy) - 20) < 10 ? 255 : 0
    ),
    80,
    80,
    127.5
  );
  check(
    "a ring's hole is not kept: one outer ring",
    donut.length === 1 && Math.abs(area(donut[0]) - Math.PI * 900) < 30,
    donut.map(area)
  );
  const two = traceAlpha(
    raster(60, 20, (x, y) =>
      Math.hypot(x - 10, y - 10) < 5 || Math.hypot(x - 40, y - 10) < 8
        ? 255
        : 0
    ),
    60,
    20,
    127.5
  );
  check(
    "two islands are two rings, the largest first",
    two.length === 2 && area(two[0]) > area(two[1]),
    two.map(area)
  );
  check(
    "a clear picture traces nothing",
    traceAlpha(new Uint8ClampedArray(100), 10, 10, 127.5).length === 0
  );
}

/** A bottle, 80 by 240: a round body under a narrow neck (pixels, y down). */
const bottle: Mask = (x, y) => {
  const body = y > 100 && Math.abs(x - 40) < 36 && y < 236;
  const shoulder = Math.hypot(x - 40, y - 100) < 36;
  const neck = y > 10 && y < 100 && Math.abs(x - 40) < 10;
  return body || shoulder || neck ? 255 : 0;
};

function areaFill() {
  const ring = traceAlpha(raster(80, 240, bottle), 80, 240, 127.5)[0];
  const box: [number, number] = [80, 240];
  const fit = Coord.envelope({}, { y: "area" }).fit({
    size: box,
    padding: 0,
    operand: { outlines: [{ points: ring, closed: true }], size: box, placed: true },
    scopes: () => [undefined, undefined],
  });
  // The ring on the plane, y up from the box's bottom.
  const plane: Pt[] = ring.map(([x, y]) => [x, 240 - y]);
  const total = area(plane);
  const below = (y: number) =>
    area(
      intersectRings(plane, [
        [0, 0],
        [80, 0],
        [80, y],
        [0, y],
      ]) ?? []
    );
  // y's budget is the box's height: a share of it is a share of the area.
  const shares = [0.25, 0.5, 0.75, 0.9].map(
    (s) => below(fit.transform([40, s * 240])[1]) / total
  );
  check(
    "a traced bottle filled by area: each level holds its share within 2%",
    shares.every((s, i) => Math.abs(s - [0.25, 0.5, 0.75, 0.9][i]) < 0.02),
    shares
  );
}

// ---- The browser, stood in for -----------------------------------------

/** Each picture by `href`: its size and mask. */
const PICTURES: Record<string, { w: number; h: number; mask: Mask }> = {};
let reads = 0;

class FakeImage {
  onload?: () => void;
  onerror?: () => void;
  naturalWidth = 0;
  naturalHeight = 0;
  href = "";
  set src(href: string) {
    this.href = href;
    const p = PICTURES[href];
    queueMicrotask(() => {
      if (p === undefined) return this.onerror?.();
      this.naturalWidth = p.w;
      this.naturalHeight = p.h;
      this.onload?.();
    });
  }
}

/** A canvas whose pixels are the mask of the last picture drawn on it,
 *  scaled to the canvas. */
const fakeDocument = {
  createElement: () => {
    const canvas: any = { width: 0, height: 0 };
    let drawn: FakeImage | undefined;
    canvas.getContext = () => ({
      drawImage: (img: FakeImage) => (drawn = img),
      // Text is measured on a canvas too: as a box, 0.6 em a letter.
      font: "10px sans-serif",
      measureText(t: string) {
        return { width: 6 * t.length };
      },
      getImageData: (_x: number, _y: number, w: number, h: number) => {
        reads++;
        const p = PICTURES[drawn!.href];
        const data = new Uint8ClampedArray(4 * w * h);
        for (let j = 0; j < h; j++)
          for (let i = 0; i < w; i++)
            data[4 * (j * w + i) + 3] = p.mask(
              ((i + 0.5) * p.w) / w,
              ((j + 0.5) * p.h) / h
            );
        return { data };
      },
    });
    return canvas;
  },
};

const withBrowser = async <T>(f: () => Promise<T>): Promise<T> => {
  const g = globalThis as any;
  g.Image = FakeImage;
  g.document = fakeDocument;
  try {
    return await f();
  } finally {
    delete g.Image;
    delete g.document;
  }
};

function opaqueBox() {
  PICTURES["opaque"] = { w: 50, h: 20, mask: () => 255 };
  const img = new FakeImage();
  img.href = "opaque";
  rememberPicture("opaque", img as any);
  const g = globalThis as any;
  g.document = fakeDocument;
  const outlines = (box: any) =>
    imageOutlines("opaque", [50, 20], box, 1, "xMidYMid meet", 0.1);
  try {
    const [o] = outlines({ min: [10, 0], max: [110, 40] });
    check(
      "a picture with no clear pixel is its box, exactly",
      o.box !== undefined &&
        o.box.min.join() === "10,0" &&
        o.box.max.join() === "110,40" &&
        o.points.length === 4,
      o
    );
    // Drawn into a box of another shape, `meet` fits it in the middle.
    const [m] = outlines({ min: [0, 0], max: [100, 100] });
    check(
      "meet: the outline is where the picture is drawn in its box",
      m.box!.min.join() === "0,30" && m.box!.max.join() === "100,70",
      m.box
    );
  } finally {
    delete g.document;
  }
}

async function charts() {
  PICTURES["bottle"] = { w: 80, h: 240, mask: bottle };
  const size = { w: 80, h: 240 };
  reads = 0;
  await withBrowser(async () => {
    await layer([image({ href: "bottle", h: 240 })]).toDisplayList(size);
    check("an image nothing reads the outline of is not traced", reads === 0, reads);

    const filled = async () => {
      const glass = createName("glass");
      return layer([
        image({ href: "bottle", h: 240 }).name(glass),
        chart([{ part: "wine", amount: 50 }], {
          coord: Coord.envelope(ref(glass), { y: "area" }),
          axes: false,
        })
          .flow(stack({ by: "part", dir: "y" }))
          .mark(rect({ h: "amount", fill: "part" })),
      ]).toDisplayList(size);
    };
    const dl = await filled();
    check("an envelope over an image reads its picture once", reads === 1, reads);
    await filled();
    check("its trace is kept for the next render", reads === 1, reads);
    const fill = items(dl).find((it) => it.kind === "path");
    check("the envelope fills the traced picture", fill !== undefined, items(dl));
  });
}

/** A picture whose pixels cannot be read (here, there is no browser, so
 *  it never loads): its outline is its box standing in for it, as an image's
 *  was before it was traced; a reader that needs the traced shape throws. */
async function unreadable() {
  const box = { min: [0, 0], max: [40, 30] } as any;
  const [o] = imageOutlines("nowhere.png", [40, 30], box, 1, "none", 0.1);
  check(
    "an unreadable picture's outline is its box, standing in, with why",
    o.bounds === true &&
      o.points.join(";") === "0,0;40,0;40,30;0,30" &&
      /image\("nowhere\.png"\).*did not load/.test(o.reason ?? ""),
    o
  );

  let labeled: any;
  let threw: unknown;
  try {
    labeled = await chart([{ name: "a" }])
      .mark(image({ href: "nowhere.png", w: 60, h: 40 }).label("name"))
      .toDisplayList({ w: 200, h: 100 });
  } catch (e) {
    threw = e;
  }
  check(
    "a label on an unreadable image is placed, as on its box",
    threw === undefined && items(labeled).some((it) => it.kind === "text"),
    threw
  );

  let message = "";
  try {
    const glass = createName("unread");
    await layer([
      image({ href: "nowhere.png", w: 80, h: 240 }).name(glass),
      chart([{ part: "wine", amount: 50 }], {
        coord: Coord.envelope(ref(glass), { y: "area" }),
        axes: false,
      })
        .flow(stack({ by: "part", dir: "y" }))
        .mark(rect({ h: "amount", fill: "part" })),
    ]).toDisplayList({ w: 80, h: 240 });
  } catch (e) {
    message = String((e as Error).message);
  }
  check(
    "an envelope over an unreadable image throws, naming it and why",
    /coordinate space reads the outline of its shape: image\("nowhere\.png"\).*did not load/.test(
      message
    ),
    message
  );
}

async function main() {
  knownMasks();
  areaFill();
  opaqueBox();
  await charts();
  await unreadable();
  report();
}

main();
