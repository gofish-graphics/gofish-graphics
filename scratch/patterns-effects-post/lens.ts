// Three ways to draw a loupe's glass, for the cover-zoom-a/b/c variants.
// All of it is page styling (CSS and SVG filters over the loupe's
// magnified drawing); none of it is GoFish.
//
// a  separation: a thick double rim, a drop shadow and a backing that
//    differs from the tile behind it.
// b  glass lens: (a), plus a fisheye that grows toward the rim, color
//    fringes at the rim, a highlight arc and an inner shadow. The middle
//    of the lens is left untouched.
// glass  (b) with a gentler bulge, confined to the outer band: the one
//    used on the cards, the posters and cover-final.
// c  liquid glass: a thick clear ring around the loupe that bends and
//    slightly magnifies the tile under it (`backdrop-filter: url(#..)`),
//    with highlights, color fringes and a soft shadow.

export type LensStyle = "a" | "b" | "c" | "glass";

const NS = "http://www.w3.org/2000/svg";
let count = 0;

function defs(): SVGDefsElement {
  let svg = document.getElementById("lens-defs") as SVGSVGElement | null;
  if (!svg) {
    svg = document.createElementNS(NS, "svg") as SVGSVGElement;
    svg.id = "lens-defs";
    svg.setAttribute("width", "0");
    svg.setAttribute("height", "0");
    svg.style.position = "absolute";
    svg.append(document.createElementNS(NS, "defs"));
    document.body.append(svg);
  }
  return svg.querySelector("defs")!;
}

/** A displacement map of `size` px, centered: at radius r each pixel
 *  pushes along the outward direction by `push(r)` (-1 to 1). */
function radialMap(size: number, push: (r: number) => number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(size, size);
  const c = size / 2;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = x + 0.5 - c;
      const dy = y + 0.5 - c;
      const r = Math.hypot(dx, dy);
      const m = r ? push(r) : 0;
      const i = (y * size + x) * 4;
      img.data[i] = Math.round(127.5 + 127.5 * m * (dx / (r || 1)));
      img.data[i + 1] = Math.round(127.5 + 127.5 * m * (dy / (r || 1)));
      img.data[i + 2] = 128;
      img.data[i + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL();
}

/** A filter that displaces its input by a map, with red pushed a little
 *  further and blue a little less than green, so edges fringe where the
 *  map is strong and stay sharp where it is zero. */
function refraction(size: number, map: string, scale: number, fringe: number) {
  const id = `lens-${count++}`;
  const f = document.createElementNS(NS, "filter");
  f.id = id;
  f.setAttribute("x", "0");
  f.setAttribute("y", "0");
  f.setAttribute("width", "1");
  f.setAttribute("height", "1");
  f.setAttribute("color-interpolation-filters", "sRGB");
  const img = document.createElementNS(NS, "feImage");
  img.setAttribute("href", map);
  img.setAttribute("x", "0");
  img.setAttribute("y", "0");
  img.setAttribute("width", String(size));
  img.setAttribute("height", String(size));
  img.setAttribute("preserveAspectRatio", "none");
  img.setAttribute("result", "map");
  f.append(img);
  const keep = {
    r: "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0 1",
    g: "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 0 1",
    b: "0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 0 1",
  };
  const k = { r: 1 + fringe, g: 1, b: 1 - fringe };
  for (const ch of ["r", "g", "b"] as const) {
    const dm = document.createElementNS(NS, "feDisplacementMap");
    dm.setAttribute("in", "SourceGraphic");
    dm.setAttribute("in2", "map");
    dm.setAttribute("scale", String(scale * k[ch]));
    dm.setAttribute("xChannelSelector", "R");
    dm.setAttribute("yChannelSelector", "G");
    dm.setAttribute("result", `d${ch}`);
    const cm = document.createElementNS(NS, "feColorMatrix");
    cm.setAttribute("in", `d${ch}`);
    cm.setAttribute("type", "matrix");
    cm.setAttribute("values", keep[ch]);
    cm.setAttribute("result", `c${ch}`);
    f.append(dm, cm);
  }
  // Screen adds the three single-channel pictures back together.
  const rg = document.createElementNS(NS, "feBlend");
  rg.setAttribute("in", "cr");
  rg.setAttribute("in2", "cg");
  rg.setAttribute("mode", "screen");
  rg.setAttribute("result", "rg");
  const rgb = document.createElementNS(NS, "feBlend");
  rgb.setAttribute("in", "rg");
  rgb.setAttribute("in2", "cb");
  rgb.setAttribute("mode", "screen");
  f.append(rg, rgb);
  defs().append(f);
  return `url(#${id})`;
}

const smooth = (t: number) => Math.max(0, Math.min(1, t));

/** Dress a loupe. `lens` is the loupe's circle, `hold` the magnified
 *  drawing in it, `stage` what both sit on, (cx, cy) its center and `d`
 *  its diameter. Returns how far past d/2 the glass reaches, for the
 *  joining line. */
export function dressLens(
  style: LensStyle,
  lens: HTMLElement,
  hold: HTMLElement,
  stage: HTMLElement,
  cx: number,
  cy: number,
  d: number
) {
  lens.classList.add(`lens-${style === "glass" ? "b" : style}`);
  if (style === "a") return 5;

  if (style === "b" || style === "glass") {
    const [band, strength, fringe] =
      style === "glass" ? [0.12, 0.05, 0.35] : [0.22, 0.2, 0.12];
    // The optics layer is larger than the lens, so the fisheye at the rim
    // has picture to pull in from outside the circle.
    const m = Math.round(d * 0.15);
    const size = d + 2 * m;
    const R = d / 2;
    const optics = document.createElement("div");
    optics.className = "lens-optics";
    Object.assign(optics.style, {
      left: `${-m}px`,
      top: `${-m}px`,
      width: `${size}px`,
      height: `${size}px`,
    });
    hold.style.left = `${parseFloat(hold.style.left) + m}px`;
    hold.style.top = `${parseFloat(hold.style.top) + m}px`;
    hold.replaceWith(optics);
    optics.append(hold);
    // Zero inside the outer band of the radius, then growing to the rim:
    // a pixel near the rim shows picture from further out, so the edge
    // bulges.
    const map = radialMap(
      size,
      (r) => smooth((r / R - (1 - band)) / band) ** 2
    );
    optics.style.filter = refraction(size, map, d * strength, fringe);
    const glass = document.createElement("div");
    glass.className = "lens-glass";
    lens.append(glass);
    return 5;
  }

  // c: a clear ring of thickness T around the loupe, refracting the tile
  // under it toward the loupe's middle.
  const T = Math.round(d * 0.11);
  const R = d / 2;
  const size = d + 2 * T;
  const ring = document.createElement("div");
  ring.className = "lens-liquid";
  Object.assign(ring.style, {
    left: `${cx - R - T}px`,
    top: `${cy - R - T}px`,
    width: `${size}px`,
    height: `${size}px`,
  });
  // A pixel in the ring shows picture from nearer the middle, more so at
  // the inner and outer edges, where a thick rim curves most.
  const map = radialMap(size, (r) => {
    const t = (r - R) / T;
    if (t < 0 || t > 1) return 0;
    return -(0.35 + 0.65 * Math.abs(2 * t - 1) ** 2);
  });
  ring.style.backdropFilter = `${refraction(size, map, T * 1.1, 0.15)} saturate(1.2)`;
  const shine = document.createElement("div");
  shine.className = "lens-liquid-shine";
  ring.append(shine);
  stage.insertBefore(ring, lens);
  return T;
}
