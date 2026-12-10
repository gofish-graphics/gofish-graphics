/**
 * An image's outline: the edge of what is opaque in its picture, traced
 * from the picture's alpha (`geometry/traceAlpha.ts`) and drawn into the
 * image's box as the picture is.
 *
 * The picture is loaded before the image is built (`ensurePicture` in
 * `image.tsx`, which the `image` mark awaits for its natural size). Its
 * pixels are read and traced only when something reads the outline (an
 * `envelope` coord, a label testing whether it sits inside), once per
 * `href`: an image nothing reads the outline of costs nothing more.
 */
import { ringExtent, type Box } from "../geometry/box";
import { intersectRings } from "../geometry/clip";
import {
  simplifyRing,
  type Outline,
  type OutlinePoint,
} from "../geometry/outline";
import { traceAlpha } from "../geometry/traceAlpha";

/** The alpha, out of 255, at which a pixel is inside: half opaque. */
const THRESHOLD = 127.5;

/** The fewest pixels a picture is read at on its longer side. A small
 *  picture, such as an SVG with a small natural size, is drawn larger to
 *  be read, so its edge is traced finely. */
const MIN_READ_SIDE = 1024;

type Picture = { img: HTMLImageElement; size: [number, number] };

/** Each loaded picture by `href`, with its natural size. */
const pictures = new Map<string, Picture>();

/** Keep a loaded picture and its natural size, so its pixels can be read
 *  later. */
export const rememberPicture = (
  href: string,
  img: HTMLImageElement,
  size: [number, number]
): void => {
  pictures.set(href, { img, size });
};

export const hasPicture = (href: string): boolean => pictures.has(href);

/** A picture's traced region: its outer rings as shares of its width and
 *  height (y down), the largest first, or `"whole"` when no pixel of it is
 *  clear. */
type Traced = OutlinePoint[][] | "whole";

const traced = new Map<string, Traced>();

/** How `href` names itself in an error: a data URL by its type only. */
const nameOf = (href: string): string =>
  href.startsWith("data:")
    ? `a ${href.slice(5, href.search(/[;,]/))} data URL`
    : JSON.stringify(href);

/** The picture at `href`, traced (see {@link Traced}), read once. */
export function tracePicture(href: string): Traced {
  const done = traced.get(href);
  if (done !== undefined) return done;
  const picture = pictures.get(href);
  if (picture === undefined)
    throw new Error(
      `[gofish] image(${nameOf(href)}): its outline is traced from its ` +
        `picture, which did not load` +
        (typeof document === "undefined"
          ? ": reading an image's outline needs a browser."
          : ".")
    );
  const [nw, nh] = picture.size;
  const k = Math.max(1, MIN_READ_SIDE / Math.max(nw, nh));
  const w = Math.max(1, Math.round(nw * k));
  const h = Math.max(1, Math.round(nh * k));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(picture.img, 0, 0, w, h);
  let rgba: Uint8ClampedArray;
  try {
    rgba = ctx.getImageData(0, 0, w, h).data;
  } catch {
    throw new Error(
      `[gofish] image(${nameOf(href)}): its outline is traced from its ` +
        `picture's pixels, which the browser does not let a page read for ` +
        `an image from another origin. Serve the image from the page's ` +
        `own origin, or give it as a data URL.`
    );
  }
  const alpha = new Uint8ClampedArray(w * h);
  let whole = true;
  for (let i = 0; i < w * h; i++) {
    alpha[i] = rgba[4 * i + 3];
    if (alpha[i] < THRESHOLD) whole = false;
  }
  const result: Traced = whole
    ? "whole"
    : traceAlpha(alpha, w, h, THRESHOLD).map((ring) =>
        ring.map(([x, y]): OutlinePoint => [x / w, y / h])
      );
  traced.set(href, result);
  return result;
}

/**
 * Where a picture of aspect `aspect` (width over height) is drawn in a box
 * of `size` under `preserveAspectRatio`, as SVG draws it: its corner, from
 * the box's corner, and its size.
 */
export function pictureRect(
  size: [number, number],
  aspect: number,
  preserveAspectRatio: string
): { x: number; y: number; w: number; h: number } {
  const [bw, bh] = size;
  const [align, mode = "meet"] = preserveAspectRatio.trim().split(/\s+/);
  if (align === "none" || !(aspect > 0) || !(bh > 0))
    return { x: 0, y: 0, w: bw, h: bh };
  const wide = bw / bh > aspect;
  // `meet` fits the picture inside the box, `slice` covers the box with it.
  const byHeight = mode === "slice" ? !wide : wide;
  const w = byHeight ? bh * aspect : bw;
  const h = byHeight ? bh : bw / aspect;
  const share = (s: string) => (s === "Min" ? 0 : s === "Max" ? 1 : 0.5);
  const m = /^x(Min|Mid|Max)Y(Min|Mid|Max)$/.exec(align);
  const [sx, sy] = m ? [share(m[1]), share(m[2])] : [0.5, 0.5];
  return { x: (bw - w) * sx, y: (bh - h) * sy, w, h };
}

/** The unit square, the region of a picture with no clear pixel. */
const WHOLE: OutlinePoint[][] = [
  [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ],
];

/**
 * An image's outlines in its box (pixels, y down): its picture's outer
 * rings, drawn where `preserveAspectRatio` draws the picture, within
 * `tolerance` of the traced edge and clipped to the box, the largest
 * first. A picture with no clear pixel is the rectangle it is drawn in,
 * exactly.
 */
export function imageOutlines(
  href: string,
  box: Box,
  preserveAspectRatio: string,
  tolerance: number
): Outline[] {
  const t = tracePicture(href);
  const [nw, nh] = pictures.get(href)!.size;
  const r = pictureRect(
    [box.max[0] - box.min[0], box.max[1] - box.min[1]],
    nw / nh,
    preserveAspectRatio
  );
  const [x0, y0] = [box.min[0] + r.x, box.min[1] + r.y];
  const boxRing: OutlinePoint[] = [
    [box.min[0], box.min[1]],
    [box.max[0], box.min[1]],
    [box.max[0], box.max[1]],
    [box.min[0], box.max[1]],
  ];
  // A sliced picture reaches past its box, which clips it.
  const sliced = r.x < 0 || r.y < 0;
  return (t === "whole" ? WHOLE : t).flatMap((ring): Outline[] => {
    let pts = ring.map(([u, v]): OutlinePoint => [x0 + u * r.w, y0 + v * r.h]);
    if (sliced) pts = intersectRings(pts, boxRing) ?? [];
    if (pts.length < 3) return [];
    if (t !== "whole")
      return [
        {
          points: simplifyRing(pts, tolerance),
          closed: true,
          filled: true,
        },
      ];
    const e = ringExtent(pts);
    return [
      {
        points: pts,
        closed: true,
        filled: true,
        box: { min: [e.minX, e.minY], max: [e.maxX, e.maxY] },
      },
    ];
  });
}
