import { NAMEABLE_METHODS } from "../marks/createOperator";
import { posFn } from "../domain";
import { GoFishNode } from "../_node";
import { getValue, isValue } from "../data";
import {
  Dimensions,
  displayTranslate,
  elaborateOwnDims,
  FancyDims,
  type OwnSize,
  positionOf,
  Transform,
} from "../dims";
import { literalBoxExtent, literalBoxExtents } from "../extent";
import { glyphAxis } from "../underlyingSpace";
import { isLength, type LengthValue } from "../length";
import { createMark } from "../withGoFish";
import { MARK_CHANNELS } from "../markChannels.generated";
import { attachCut } from "../graphicalOperators/cut";
import type { DisplayList } from "gofish-ir";
import { boxOfDims } from "../geometry";
import { hasPicture, imageOutlines, rememberPicture } from "./imageOutline";
import {
  lowerStyle,
  pixelBox,
  placedShift,
  roleFor,
} from "../displayList/lowerHelpers";

type ImageDimensions = {
  width: number;
  height: number;
};

const imageDimensionsCache = new Map<string, ImageDimensions>();

const parseSvgLength = (value: string | undefined): number | undefined => {
  if (!value) return undefined;
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
};

const parseSvgViewBox = (
  value: string | undefined
): ImageDimensions | undefined => {
  if (!value) return undefined;
  const parts = value
    .trim()
    .split(/[\s,]+/)
    .map((part) => Number.parseFloat(part));
  if (parts.length !== 4 || parts.some((part) => !Number.isFinite(part))) {
    return undefined;
  }
  const width = parts[2];
  const height = parts[3];
  if (width <= 0 || height <= 0) return undefined;
  return { width, height };
};

const parseSvgDataUriDimensions = (
  href: string
): ImageDimensions | undefined => {
  if (!href.startsWith("data:image/svg+xml")) return undefined;

  const commaIndex = href.indexOf(",");
  if (commaIndex === -1) return undefined;

  const metadata = href.slice(0, commaIndex);
  const dataPayload = href.slice(commaIndex + 1);

  let svgText: string;
  try {
    if (metadata.includes(";base64")) {
      if (typeof atob !== "function") return undefined;
      svgText = atob(dataPayload);
    } else {
      svgText = decodeURIComponent(dataPayload);
    }
  } catch {
    return undefined;
  }

  const widthMatch = svgText.match(/\bwidth\s*=\s*"([^"]+)"/i);
  const heightMatch = svgText.match(/\bheight\s*=\s*"([^"]+)"/i);
  const width = parseSvgLength(widthMatch?.[1]);
  const height = parseSvgLength(heightMatch?.[1]);

  if (width !== undefined && height !== undefined) {
    return { width, height };
  }

  const viewBoxMatch = svgText.match(/\bviewBox\s*=\s*"([^"]+)"/i);
  return parseSvgViewBox(viewBoxMatch?.[1]);
};

const cacheImageDimensions = (
  href: string,
  dimensions: ImageDimensions
): void => {
  if (dimensions.width > 0 && dimensions.height > 0) {
    imageDimensionsCache.set(href, dimensions);
  }
};

const pendingImagePromises = new Map<string, Promise<void>>();

/**
 * Load the picture at `href`: its natural size, which layout reads, and
 * the picture itself, kept so its outline can be traced if something reads
 * it (`imageOutline.ts`). An SVG data URL's size is read from its text,
 * which is how SVG sizes it.
 */
const ensurePicture = (href: string): Promise<void> => {
  if (hasPicture(href)) return Promise.resolve();
  const existing = pendingImagePromises.get(href);
  if (existing) return existing;
  if (!imageDimensionsCache.has(href)) {
    const svgDims = parseSvgDataUriDimensions(href);
    if (svgDims) cacheImageDimensions(href, svgDims);
  }
  if (typeof globalThis.Image === "undefined") return Promise.resolve();

  const promise = new Promise<void>((resolve) => {
    const img = new globalThis.Image();
    img.onload = () => {
      if (!imageDimensionsCache.has(href))
        cacheImageDimensions(href, {
          width: img.naturalWidth,
          height: img.naturalHeight,
        });
      rememberPicture(href, img);
      pendingImagePromises.delete(href);
      resolve();
    };
    img.onerror = () => {
      pendingImagePromises.delete(href);
      resolve();
    };
    img.src = href;
  });
  pendingImagePromises.set(href, promise);
  return promise;
};

const resolveIntrinsicDimensions = (
  href: string
): ImageDimensions | undefined => {
  const cached = imageDimensionsCache.get(href);
  if (cached) return cached;
  void ensurePicture(href);
  return imageDimensionsCache.get(href);
};

const resolveRenderedDimensions = (
  requestedWidth: number | undefined,
  requestedHeight: number | undefined,
  intrinsicDimensions: ImageDimensions | undefined
): ImageDimensions => {
  const hasIntrinsicAspectRatio =
    intrinsicDimensions !== undefined &&
    intrinsicDimensions.width > 0 &&
    intrinsicDimensions.height > 0;

  if (requestedWidth !== undefined && requestedHeight !== undefined) {
    return { width: requestedWidth, height: requestedHeight };
  }

  if (requestedWidth !== undefined) {
    if (hasIntrinsicAspectRatio) {
      return {
        width: requestedWidth,
        height:
          (requestedWidth * intrinsicDimensions!.height) /
          intrinsicDimensions!.width,
      };
    }
    return { width: requestedWidth, height: requestedWidth };
  }

  if (requestedHeight !== undefined) {
    if (hasIntrinsicAspectRatio) {
      return {
        width:
          (requestedHeight * intrinsicDimensions!.width) /
          intrinsicDimensions!.height,
        height: requestedHeight,
      };
    }
    return { width: requestedHeight, height: requestedHeight };
  }

  if (intrinsicDimensions) {
    return intrinsicDimensions;
  }

  return { width: 0, height: 0 };
};

export const Image = ({
  key,
  href,
  opacity,
  preserveAspectRatio = "xMidYMid meet",
  aspectRatio,
  ...fancyDims
}: {
  key?: string;
  href: string;
  opacity?: number;
  preserveAspectRatio?: string;
  /** Its box's width over its height. Without one, a size given on one axis
   *  gives the other by the picture's own ratio, but only as it is drawn: an
   *  `fr` or a data size claims nothing by it. */
  aspectRatio?: number;
} & FancyDims<number | LengthValue>) => {
  // A length for its own size (`w: percent(30)`, `w: fr(2)`) is laid out in
  // the room it is given, known only once it is in its tree (#1176 step 6).
  // An image is placed, never bent, so its laid-out box embeds neither axis.
  const own = elaborateOwnDims<number>(fancyDims, aspectRatio);
  const { dims, dataSize } = own;

  const node: GoFishNode = new GoFishNode(
    {
      key,
      type: "image",
      args: {
        key,
        href,
        opacity,
        preserveAspectRatio,
        dims,
      },
      resolveUnderlyingSpace: () => {
        const xPos = dims[0].center ?? dims[0].min;
        const yPos = dims[1].center ?? dims[1].min;

        // With no data position or size, the image's intrinsic dimensions are
        // resolved at layout time via resolveRenderedDimensions.
        return [glyphAxis(xPos, dataSize(0)), glyphAxis(yPos, dataSize(1))];
      },
      // Its size is its own (#493), as a rect's literal one is, where nothing
      // but pixels and the picture gives it. The picture is loaded by now.
      resolveExtent: (_ce, _cs, spaces) => {
        const [w, h] = [node.fixedBox(0), node.fixedBox(1)];
        const inPixels = ([0, 1] as const).every(
          (axis) =>
            node.ownSizeOn(axis) === undefined ||
            typeof node.fixedSize(axis) === "number"
        );
        if (!inPixels) return literalBoxExtents(spaces, [w, h], aspectRatio);
        const { width, height } = resolveRenderedDimensions(
          w.size as number | undefined,
          h.size as number | undefined,
          resolveIntrinsicDimensions(href)
        );
        const [x, y] = node.heldSize([width, height]);
        return [
          literalBoxExtent(spaces[0], { ...w, size: x }),
          literalBoxExtent(spaces[1], { ...h, size: y }),
        ];
      },
      layout: (size, scales, children) => {
        // A data size is drawn at the scale of its axis, as a rect's is, and a
        // literal number is pixels.
        const pixelSize = (dim: 0 | 1): number | undefined => {
          const raw = node.ownSizeOn(dim) as OwnSize<number> | undefined;
          // A length is the size it fixes for itself (`fixedSize`), and the
          // room it is given where it is a share of its scope (`fr`, or a
          // percent of a band), as a rect's is.
          if (isLength(raw))
            return (node.fixedSize(dim) as number | undefined) ?? size[dim];
          if (isValue(raw)) return getValue(raw)! * (scales?.[dim]?.sigma ?? 1);
          return raw;
        };
        const requestedWidth = pixelSize(0);
        const requestedHeight = pixelSize(1);
        const intrinsicDimensions = resolveIntrinsicDimensions(href);
        const rendered = resolveRenderedDimensions(
          requestedWidth,
          requestedHeight,
          intrinsicDimensions
        );
        const [width, height] = node.heldSize([
          rendered.width,
          rendered.height,
        ]);
        const resolvedDimensions = { width, height };

        // A center places the middle of the image's box.
        const positionX = positionOf(
          dims[0],
          posFn(scales?.[0]?.map),
          resolvedDimensions.width / 2
        );
        const positionY = positionOf(
          dims[1],
          posFn(scales?.[1]?.map),
          resolvedDimensions.height / 2
        );

        return {
          intrinsicDims: [
            {
              min: 0,
              size: resolvedDimensions.width,
              embedded: false,
            },
            {
              min: 0,
              size: resolvedDimensions.height,
              embedded: false,
            },
          ],
          transform: {
            translate: [positionX, positionY],
          },
        };
      },
      // IR lowering: the box spans x `[x, x+width]`, y `[y, y+height]`; map both
      // diagonal corners through `toPixel` and take the component-wise min for
      // the SVG top-left.
      // Inside a coordinate space an image is placed, as a text is: its
      // center goes through the transform and it keeps its own size,
      // upright (`placedShift`).
      lower: (
        { intrinsicDims, transform, coordinateTransform, toPixel },
        _children,
        node
      ): DisplayList.DisplayItem[] => {
        const [tx, ty] = displayTranslate(transform);
        const width = intrinsicDims?.[0]?.size ?? 0;
        const height = intrinsicDims?.[1]?.size ?? 0;
        const x0 = tx + (intrinsicDims?.[0]?.min ?? 0);
        const y0 = ty + (intrinsicDims?.[1]?.min ?? 0);
        const [shiftX, shiftY] = placedShift(coordinateTransform, [
          x0 + width / 2,
          y0 + height / 2,
        ]);
        const [x, y] = [x0 + shiftX, y0 + shiftY];

        const { x: px, y: py } = pixelBox(
          [x, y],
          [x + width, y + height],
          toPixel
        );
        const style = lowerStyle({ opacity });
        const item: DisplayList.ImageItem = {
          kind: "image",
          x: px,
          y: py,
          w: Math.abs(width),
          h: Math.abs(height),
          href,
          preserveAspectRatio,
          datum: node.datum,
          role: roleFor(node.datum),
        };
        if (Object.keys(style).length > 0) item.style = style;
        return [item];
      },
      // Its outline is the edge of what is opaque in its picture, traced
      // when it is first read (`imageOutline.ts`).
      geometry: ({ intrinsicDims }, _children, node) => {
        const box = boxOfDims(intrinsicDims, node.type);
        return {
          box,
          outline: (tolerance) => {
            // Its natural size, which the picture was sized by.
            const natural = resolveIntrinsicDimensions(href);
            return imageOutlines(
              href,
              [natural?.width ?? 0, natural?.height ?? 0],
              box,
              node.yFrame.direction,
              preserveAspectRatio,
              tolerance
            );
          },
        };
      },
    },
    []
  );
  own.bind(node);
  return node;
};

const rawImage = createMark(Image, MARK_CHANNELS.image, "image");

/** Wrap an image mark so it awaits its picture's loading before producing
 *  a node. Recursively wraps its modifiers so chained calls stay awaiting. */
const withDimsAwait = (mark: any, href: unknown): any => {
  const wrapped: any = async (...args: any[]) => {
    if (typeof href === "string") await ensurePicture(href);
    return mark(...args);
  };
  // Each modifier a mark carries (`.name`, `.hidden`, ...) returns a new
  // mark, which awaits too. Use defineProperty because `.name` on a function
  // is not writable by default.
  for (const method of NAMEABLE_METHODS)
    Object.defineProperty(wrapped, method, {
      value: (...args: any[]) => withDimsAwait(mark[method](...args), href),
      writable: true,
      configurable: true,
    });
  // Method-form cut: `image({...}).cut({...})` is sugar for `cut(image, opts)`.
  return attachCut(wrapped);
};

export const image: typeof rawImage = ((opts: any) =>
  withDimsAwait(rawImage(opts), opts?.href)) as typeof rawImage;
