/**
 * An image's outline: the edge of what is opaque in its picture, traced
 * from the picture's alpha (`geometry/traceAlpha.ts`) and drawn into the
 * image's box as the picture is.
 *
 * The picture is loaded before the image is built (`ensurePicture` in
 * `image.tsx`, which the `image` mark awaits for its natural size; an SVG
 * data URL is loaded too, though its size is read from its text). Its
 * pixels are read and traced only when something reads the outline (an
 * `envelope` coord, a label testing whether it sits inside), once per
 * `href`.
 */
import type { AxisDirection } from "../axisDirection";
import type { Box } from "../geometry/box";
import { intersectRings } from "../geometry/clip";
import {
  boxOutline,
  simplifyRing,
  type Outline,
  type OutlinePoint,
} from "../geometry/outline";
import { traceAlpha } from "../geometry/traceAlpha";

/** The alpha, out of 255, at which a pixel is inside: half opaque. */
const THRESHOLD = 127.5;

/** The pixels a picture is read at on its longer side, whatever its own
 *  size: a small picture (an SVG with a small natural size) is drawn
 *  larger to be read, so its edge is traced finely, and a large one
 *  smaller, so reading it stays cheap. */
const READ_SIDE = 1024;

/** Each loaded picture by `href`. */
const pictures = new Map<string, HTMLImageElement>();

/** Keep a loaded picture, so its pixels can be read later. */
export const rememberPicture = (href: string, img: HTMLImageElement): void => {
  pictures.set(href, img);
};

export const hasPicture = (href: string): boolean => pictures.has(href);

/** A picture's traced region: its outer rings as shares of its width and
 *  height (y down), the largest first, or `"whole"` when no pixel of it is
 *  clear. */
type Traced = OutlinePoint[][] | "whole";

const traced = new Map<string, Traced>();

/** Why a picture's outline cannot be read: `why`, naming the image. */
const unreadable = (href: string, why: string): { unreadable: string } => ({
  unreadable: `image(${
    href.startsWith("data:")
      ? `a ${href.slice(5, href.search(/[;,]/))} data URL`
      : JSON.stringify(href)
  }): its outline is traced from its picture, ${why}`,
});

/** The picture at `href`, of natural size `size`, traced (see
 *  {@link Traced}), read once; or why its pixels cannot be read. */
export function tracePicture(
  href: string,
  size: [number, number]
): Traced | { unreadable: string } {
  const done = traced.get(href);
  if (done !== undefined) return done;
  const img = pictures.get(href);
  if (img === undefined)
    return unreadable(
      href,
      typeof document === "undefined"
        ? "which did not load: reading an image's outline needs a browser."
        : "which did not load."
    );
  const k = READ_SIDE / Math.max(size[0], size[1]);
  const w = Math.max(1, Math.round(size[0] * k));
  const h = Math.max(1, Math.round(size[1] * k));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  let rgba: Uint8ClampedArray;
  try {
    rgba = ctx.getImageData(0, 0, w, h).data;
  } catch {
    return unreadable(
      href,
      "whose pixels the browser does not let a page read for an image from " +
        "another origin. Serve the image from the page's own origin, or " +
        "give it as a data URL."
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

/**
 * An image's outlines in its box (pixels, y down): the outer rings of its
 * picture (of natural size `size`), drawn where `preserveAspectRatio`
 * draws the picture, within `tolerance` of the traced edge and clipped to
 * the box, the largest first. A picture with no clear pixel is the
 * rectangle it is drawn in, exactly, its edges named in the image's axis
 * order (`direction`), as a rect's are. A picture whose pixels cannot be
 * read (not loaded, no browser, from another origin) is its box standing
 * in for it (`bounds`), as a node with no outline of its own is, with the
 * `reason`.
 */
export function imageOutlines(
  href: string,
  size: [number, number],
  box: Box,
  direction: AxisDirection,
  preserveAspectRatio: string,
  tolerance: number
): Outline[] {
  const t = tracePicture(href, size);
  if (t !== "whole" && !Array.isArray(t))
    return [
      { ...boxOutline(box, direction), bounds: true, reason: t.unreadable },
    ];
  const r = pictureRect(
    [box.max[0] - box.min[0], box.max[1] - box.min[1]],
    size[0] / size[1],
    preserveAspectRatio
  );
  const [x0, y0] = [box.min[0] + r.x, box.min[1] + r.y];
  if (t === "whole") {
    // A sliced picture reaches past its box, which clips it.
    const min: [number, number] = [
      Math.max(x0, box.min[0]),
      Math.max(y0, box.min[1]),
    ];
    const max: [number, number] = [
      Math.min(x0 + r.w, box.max[0]),
      Math.min(y0 + r.h, box.max[1]),
    ];
    return [boxOutline({ min, max }, direction)];
  }
  const sliced = r.x < 0 || r.y < 0;
  const boxRing = boxOutline(box, direction).points;
  return t.flatMap((ring): Outline[] => {
    let pts = ring.map(([u, v]): OutlinePoint => [x0 + u * r.w, y0 + v * r.h]);
    if (sliced) pts = intersectRings(pts, boxRing) ?? [];
    if (pts.length < 3) return [];
    return [
      { points: simplifyRing(pts, tolerance), closed: true, filled: true },
    ];
  });
}
