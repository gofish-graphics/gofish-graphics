import { NAMEABLE_METHODS } from "../marks/createFlowOperator";
import { posFn, pxOf } from "../domain";
import { GoFishNode } from "../_node";
import { placedExtents, rigidPlacement } from "../rigid";
import { getValue, isValue } from "../data";
import {
  Dimensions,
  displayTranslate,
  elaborateOwnDims,
  FancyDims,
  positionOf,
  Transform,
} from "../dims";
import { glyphAxis } from "../underlyingSpace";
import { isLength, type LengthValue } from "../length";
import { createMark } from "../withGoFish";
import { MARK_CHANNELS } from "../markChannels.generated";
import { attachCut } from "../graphicalOperators/cut";
import type { DisplayList } from "gofish-ir";
import { lowerStyle, pixelBox, roleFor } from "../displayList/lowerHelpers";

type ImageDimensions = {
  width: number;
  height: number;
};

const imageDimensionsCache = new Map<string, ImageDimensions>();
const pendingImageLoads = new Set<string>();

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

const startImageProbe = (href: string): void => {
  if (
    typeof globalThis.Image === "undefined" ||
    imageDimensionsCache.has(href) ||
    pendingImageLoads.has(href)
  ) {
    return;
  }

  pendingImageLoads.add(href);
  const image = new globalThis.Image();

  image.onload = () => {
    cacheImageDimensions(href, {
      width: image.naturalWidth,
      height: image.naturalHeight,
    });
    pendingImageLoads.delete(href);
  };

  image.onerror = () => {
    pendingImageLoads.delete(href);
  };

  image.src = href;
};

const pendingImagePromises = new Map<string, Promise<void>>();

export const ensureImageDimensions = (href: string): Promise<void> => {
  if (imageDimensionsCache.has(href)) return Promise.resolve();
  const svgDims = parseSvgDataUriDimensions(href);
  if (svgDims) {
    cacheImageDimensions(href, svgDims);
    return Promise.resolve();
  }
  if (typeof globalThis.Image === "undefined") return Promise.resolve();

  const existing = pendingImagePromises.get(href);
  if (existing) return existing;

  const promise = new Promise<void>((resolve) => {
    const img = new globalThis.Image();
    img.onload = () => {
      cacheImageDimensions(href, {
        width: img.naturalWidth,
        height: img.naturalHeight,
      });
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

  const parsedSvgDimensions = parseSvgDataUriDimensions(href);
  if (parsedSvgDimensions) {
    cacheImageDimensions(href, parsedSvgDimensions);
    return parsedSvgDimensions;
  }

  startImageProbe(href);
  return undefined;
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
  ...fancyDims
}: {
  key?: string;
  href: string;
  opacity?: number;
  preserveAspectRatio?: string;
} & FancyDims<number | LengthValue>) => {
  // A length for its own size (`w: percent(30)`, `w: fr(2)`) is laid out in
  // the room it is given, known only once it is in its tree (#1176 step 6).
  // `embedded` is authored by the resolveEmbedding pass — see rect.tsx.
  const own = elaborateOwnDims<number>(fancyDims);
  const { dims, dataSize } = own;

  const node = new GoFishNode(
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
      layout: (size, scales, children) => {
        // For data-bound (Value-wrapped) dims, map from data units to pixels via
        // the anchored map when available — this keeps image sizing consistent
        // with rect's data-driven sizing. For literal-number dims, treat as pixels.
        const pixelSize = (dim: 0 | 1): number | undefined => {
          const raw = dims[dim].size;
          // A length is the size it fixes for itself (`fixedSize`), and the
          // room it is given where it is a share of its scope (`fr`, or a
          // percent of a band), as a rect's is.
          if (isLength(raw))
            return (node.fixedSize(dim) as number | undefined) ?? size[dim];
          if (isValue(raw)) {
            const dataSize = getValue(raw)!;
            const map = scales?.[dim]?.map;
            return map ? pxOf(map, dataSize) - pxOf(map, 0) : dataSize;
          }
          return raw;
        };
        const requestedWidth = pixelSize(0);
        const requestedHeight = pixelSize(1);
        const intrinsicDimensions = resolveIntrinsicDimensions(href);
        const resolvedDimensions = resolveRenderedDimensions(
          requestedWidth,
          requestedHeight,
          intrinsicDimensions
        );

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
              embedded: dims[0].embedded,
            },
            {
              min: 0,
              size: resolvedDimensions.height,
              embedded: dims[1].embedded,
            },
          ],
          transform: {
            translate: [positionX, positionY],
          },
        };
      },
      // IR lowering: the box spans x `[x, x+width]`, y `[y, y+height]`; map both
      // diagonal corners through `toPixel` and take the component-wise min for
      // the SVG top-left. In a coordinate space the image is drawn rigid,
      // moved so that its pinned point lands on that point's image
      // (`rigid.ts`).
      lower: (
        { intrinsicDims, transform, toPixel, coordinateTransform },
        _children,
        node
      ): DisplayList.DisplayItem[] => {
        const [dx, dy] =
          coordinateTransform === undefined
            ? [0, 0]
            : rigidPlacement(
                node,
                coordinateTransform,
                placedExtents(intrinsicDims, transform)
              ).shift;
        const [tx, ty] = displayTranslate(transform);
        const x = tx + dx + (intrinsicDims?.[0]?.min ?? 0);
        const y = ty + dy + (intrinsicDims?.[1]?.min ?? 0);
        const width = intrinsicDims?.[0]?.size ?? 0;
        const height = intrinsicDims?.[1]?.size ?? 0;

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
    },
    []
  );
  // An image draws unwarped (`rigid.ts`).
  node.rigid = true;
  own.bind(node);
  return node;
};

const rawImage = createMark(Image, MARK_CHANNELS.image, "image");

/** Wrap an image mark so it awaits intrinsic dimension loading before producing
 *  a node. Recursively wraps its modifiers so chained calls stay awaiting. */
const withDimsAwait = (mark: any, href: unknown): any => {
  const wrapped: any = async (...args: any[]) => {
    if (typeof href === "string") await ensureImageDimensions(href);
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
