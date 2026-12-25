// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * The live SVG backend: paints one display-list item to SolidJS JSX.
 *
 * The counterpart of gofish-ir's pure-string `displayListToSVG`, but emitting
 * JSX so the live `render()` keeps SolidJS reactivity and can interleave
 * user-supplied `defs: JSX.Element[]`. Both backends consume the SAME display
 * list; a cross-check test keeps them in lockstep.
 *
 * Items are already in final absolute y-down pixels, so there is no per-shape
 * transform — each item paints verbatim.
 */

import type { JSX } from "solid-js";
import { DisplayList } from "gofish-ir";
import { GEOMETRY_CHANNELS, getLiveSlots } from "../../interaction/liveSlots";

type Style = DisplayList.Style | undefined;

/** Live-channel slot table for one item — a per-attribute reactive thunk. */
type LiveSlots = NonNullable<ReturnType<typeof getLiveSlots>>;

/**
 * One field of a display item, with its live slot's value in place of the
 * static one when the item has that slot. MUST be called from inside a JSX
 * attribute position so Solid tracks the signal reads and patches only that
 * attribute; reading it eagerly outside would freeze reactivity.
 */
const patched = <T,>(
  live: LiveSlots | undefined,
  channel: string,
  value: T
): T => (live?.[channel] === undefined ? value : (live[channel]() as T));

/**
 * Merge an item's static style with its live channels, evaluating each live
 * thunk. MUST be called from inside a JSX attribute position (via a spread) so
 * Solid tracks the signal reads and patches only that attribute — evaluating it
 * eagerly outside the attribute would freeze reactivity. Allocates only when the
 * item has live channels; the static path branches straight to `item.style`.
 */
const mergedStyle = (item: DisplayList.DisplayItem, live: LiveSlots): Style => {
  let merged: Record<string, unknown> | undefined;
  for (const channel in live) {
    if (channel === "text" || GEOMETRY_CHANNELS.has(channel)) continue;
    (merged ??= { ...(item.style ?? {}) })[channel] = live[channel]();
  }
  return (merged as Style) ?? item.style;
};

/** An SVG `<title>` element with `text`. */
const svgTitle = (text: string): Element => {
  const t = document.createElementNS("http://www.w3.org/2000/svg", "title");
  t.textContent = text;
  return t;
};

/** Deterministic id counter for every def (composite, filter, pattern),
 *  numbering them in one count as gofish-ir's string backend does. A
 *  module-level counter (Math.random is non-reproducible), never reset, so
 *  ids are unique across every visualization on a page. */
let defIdCounter = 0;

/** A render's display list painted, with a `<filter>` def for each
 *  distinct filter and a `<pattern>` def for each distinct pattern
 *  paint written once ahead of it, each under an id of this render's own;
 *  gofish-ir's string backend writes the same defs. */
export function paintDocument(
  items: readonly DisplayList.DisplayItem[],
  interactive?: boolean
): JSX.Element[] {
  // Each distinct filter and pattern paint is one def under an id of this
  // render's own, so removing one chart from the page never breaks
  // another's defs.
  const found = DisplayList.documentDefs(
    items,
    (kind) => `gf-${kind}-${defIdCounter++}`
  );
  // A filter's primitives are written as the def's markup, which keeps
  // them out of the template.
  const filterDefs = found.filters.map(([id, f]) => (
    <filter
      id={id}
      {...DisplayList.filterAttributes(f)}
      innerHTML={DisplayList.filterMarkup(f.primitives)}
    />
  ));
  const patternDefs = found.patterns.map(([id, p]) => (
    <pattern id={id} {...DisplayList.patternAttributes(p)}>
      {DisplayList.patternContent(p).map((c) => paintSVG(c, found, false))}
    </pattern>
  ));
  const painted = items.map((item) => paintSVG(item, found, interactive));
  if (filterDefs.length === 0 && patternDefs.length === 0) return painted;
  return [
    <defs>
      {filterDefs}
      {patternDefs}
    </defs>,
    ...painted,
  ];
}

/** The defs of the render being painted (`paintDocument`), passed down
 *  the painting so a live attribute, which Solid evaluates again after
 *  other renders have painted, still reads its own render's ids. */
type Defs = DisplayList.DocumentDefs;

/** SolidJS `style` prop for the CSS-only bits (mix-blend-mode). */
const cssStyle = (style: Style): Record<string, string> | undefined =>
  style?.mixBlendMode ? { "mix-blend-mode": style.mixBlendMode } : undefined;

/** Presentation attributes shared by every primitive. */
const styleProps = (
  style: Style,
  defs: Defs,
  inside?: DisplayList.ClosedItem
) =>
  ({
    fill: DisplayList.paintAttribute(style?.fill, defs.patternIds),
    stroke: DisplayList.paintAttribute(style?.stroke, defs.patternIds),
    "stroke-width": DisplayList.strokeWidthAttribute(style, inside),
    "stroke-dasharray": style?.strokeDasharray,
    opacity: style?.opacity,
    "fill-opacity": style?.fillOpacity,
    "paint-order": style?.paintOrder,
    "stroke-linejoin": style?.strokeLinejoin as
      | JSX.PathSVGAttributes<SVGPathElement>["stroke-linejoin"]
      | undefined,
    "pointer-events": style?.pointerEvents,
    style: cssStyle(style),
  }) as const;

/** A group's transform as an SVG `transform` attribute. */
const transformAttr = (
  t: DisplayList.GroupItem["transform"]
): string | undefined => {
  const parts: string[] = [];
  if (t.translate) parts.push(`translate(${t.translate[0]} ${t.translate[1]})`);
  if (t.scale) parts.push(`scale(${t.scale[0]} ${t.scale[1]})`);
  return parts.length ? parts.join(" ") : undefined;
};

/** A closed item's bare outline, its geometry and no paint: the clip of a
 *  pen drawn inside its edge (gofish-ir `stroke.ts`). It reads the same live
 *  geometry as the item. */
function outlineOf(
  item: DisplayList.ClosedItem,
  live: LiveSlots | undefined
): JSX.Element {
  switch (item.kind) {
    case "rect":
      return (
        <rect
          x={patched(live, "x", item.x)}
          y={patched(live, "y", item.y)}
          width={patched(live, "w", item.w)}
          height={patched(live, "h", item.h)}
          rx={patched(live, "rx", item.rx)}
          ry={patched(live, "ry", item.ry)}
        />
      );
    case "ellipse":
      return (
        <ellipse
          cx={patched(live, "cx", item.cx)}
          cy={patched(live, "cy", item.cy)}
          rx={patched(live, "rx", item.rx)}
          ry={patched(live, "ry", item.ry)}
        />
      );
    case "path":
      return <path d={patched(live, "d", item.d)} />;
  }
}

/** `item`, a closed item, with its live geometry: what its pen's width is
 *  limited by. Called in an attribute, as {@link mergedStyle} is. */
const penned = (
  item: DisplayList.ClosedItem | undefined,
  live: LiveSlots | undefined
): DisplayList.ClosedItem | undefined => {
  if (item === undefined || live === undefined) return item;
  const now: Record<string, unknown> = { ...item };
  for (const channel in live)
    if (GEOMETRY_CHANNELS.has(channel)) now[channel] = live[channel]();
  return now as unknown as DisplayList.ClosedItem;
};

/** `item` painted. A pen inside its edge is a stroke twice as wide, clipped
 *  to the item's own outline by a `<clipPath>` beside it. */
function paintSVG(
  item: DisplayList.DisplayItem,
  defs: Defs,
  interactive?: boolean
): JSX.Element {
  // Live channels (a `live()` value baked at lower time): per-attribute
  // reactive thunks, looked up from the module-level side table. Merged inside
  // JSX attribute positions (via `mergedStyle`) so Solid tracks any signals the
  // thunk reads and patches only that attribute — style-only interaction never
  // re-lowers or re-lays-out. When absent (the static path), `styleProps` sees
  // `item.style` directly and output is byte-identical.
  const live = getLiveSlots(item);
  // `data-gf-id` is the hit-testing hook, emitted only when a runtime is active.
  const gfId = interactive ? item.id : undefined;
  // An item's `title` (a mark's `.tooltip()` text) is its `<title>`
  // child, the tooltip of a static drawing. A live chart draws its tooltip
  // as marks, so it writes no `<title>` the browser would show beside them.
  // It is made in the SVG namespace: Solid compiles a lone `<title>` as the
  // HTML element, which a browser does not show as an SVG tooltip.
  const title =
    item.title !== undefined && !interactive ? svgTitle(item.title) : undefined;
  const inside = DisplayList.insidePen(
    item,
    live?.stroke !== undefined || live?.strokeWidth !== undefined
  );
  const clip = inside && `gf-clip-${defIdCounter++}`;
  const clipUrl = clip && `url(#${clip})`;
  const clipped = (drawn: JSX.Element): JSX.Element =>
    inside === undefined
      ? drawn
      : [drawn, <clipPath id={clip}>{outlineOf(inside, live)}</clipPath>];
  switch (item.kind) {
    case "rect":
      return clipped(
        <rect
          x={patched(live, "x", item.x)}
          y={patched(live, "y", item.y)}
          width={patched(live, "w", item.w)}
          height={patched(live, "h", item.h)}
          rx={patched(live, "rx", item.rx)}
          ry={patched(live, "ry", item.ry)}
          data-gf-id={gfId}
          clip-path={clipUrl}
          {...styleProps(
            live ? mergedStyle(item, live) : item.style,
            defs,
            penned(inside, live)
          )}
        >
          {title}
        </rect>
      );
    case "ellipse":
      return clipped(
        <ellipse
          cx={patched(live, "cx", item.cx)}
          cy={patched(live, "cy", item.cy)}
          rx={patched(live, "rx", item.rx)}
          ry={patched(live, "ry", item.ry)}
          data-gf-id={gfId}
          clip-path={clipUrl}
          {...styleProps(
            live ? mergedStyle(item, live) : item.style,
            defs,
            penned(inside, live)
          )}
        >
          {title}
        </ellipse>
      );
    case "path":
      return clipped(
        <path
          d={patched(live, "d", item.d)}
          data-gf-id={gfId}
          clip-path={clipUrl}
          {...styleProps(
            live ? mergedStyle(item, live) : item.style,
            defs,
            penned(inside, live)
          )}
        >
          {title}
        </path>
      );
    case "text":
      return (
        <text
          x={patched(live, "x", item.x)}
          y={patched(live, "y", item.y)}
          data-gf-id={gfId}
          font-size={
            item.fontSize !== undefined ? `${item.fontSize}px` : undefined
          }
          font-family={item.fontFamily}
          font-style={
            item.fontStyle as JSX.TextSVGAttributes<SVGTextElement>["font-style"]
          }
          font-weight={item.fontWeight}
          text-anchor={
            item.textAnchor as JSX.TextSVGAttributes<SVGTextElement>["text-anchor"]
          }
          dominant-baseline={
            item.dominantBaseline as JSX.TextSVGAttributes<SVGTextElement>["dominant-baseline"]
          }
          transform={
            item.rotate !== undefined
              ? `rotate(${item.rotate} ${item.x} ${item.y})`
              : undefined
          }
          {...styleProps(live ? mergedStyle(item, live) : item.style, defs)}
        >
          {title}
          {
            // Live text: the "text" slot overrides CONTENT reactively (the box
            // keeps its resolve-time measure).
            live?.text ? String(live.text()) : item.text
          }
        </text>
      );
    case "image":
      return (
        <image
          x={patched(live, "x", item.x)}
          y={patched(live, "y", item.y)}
          width={patched(live, "w", item.w)}
          height={patched(live, "h", item.h)}
          href={item.href}
          data-gf-id={gfId}
          preserveAspectRatio={
            item.preserveAspectRatio as JSX.ImageSVGAttributes<SVGImageElement>["preserveAspectRatio"]
          }
          {...styleProps(live ? mergedStyle(item, live) : item.style, defs)}
        >
          {title}
        </image>
      );
    case "group": {
      const children = item.children.map((c) => paintSVG(c, defs, interactive));
      // A filter refers to the `<filter>` def the render writes once
      // ({@link paintDocument}).
      const filter = DisplayList.filterAttribute(item.filter, defs.filterIds);
      return (
        <g transform={transformAttr(item.transform)} filter={filter}>
          {title}
          {children}
        </g>
      );
    }
    case "composite": {
      // A region composite (#1267), drawn with plain SVG masks and
      // `mix-blend-mode`, no `<feImage>`. `<feImage>` referencing live SVG
      // content has three independent browser pathologies: Chrome's GPU
      // raster path quantizes the reference at fractional page zoom and
      // clips the right/bottom of the composited image (issue #795); WebKit
      // aligns the referenced element's content bbox to the filter region's
      // origin rather than the element's own origin; and WebKit can
      // rasterize the filter before a data-URI `<image>` inside it has
      // decoded, then never invalidate to repaint once it has.
      //
      // It writes out the item's `compositePlan` (gofish-ir composite.ts):
      // defs, masks, and layers of `<use>`s. The composite is the hit
      // target, so its group carries its id, as every item does: a pointer
      // over a `<use>` targets the `<use>`, not the def it draws, so the defs
      // are painted with no ids. The items are in absolute pixels, as
      // everywhere else: drawing an image under a fractional translate that
      // its own fractional x cancels makes the browser resample it. A shape
      // is referenced by each mask that reads it, so it rasterizes once per
      // mask: the price of SVG's mask model. Its title is the group's first
      // child, as a primitive's is its element's.
      // gofish-ir's `render.ts` draws the same SVG.
      const { x, y, w, h } = item.bbox;
      const plan = DisplayList.compositePlan(item, `gf-comp-${defIdCounter++}`);
      const drawn = plan.layers.map((l) => {
        let out: JSX.Element = <use href={`#${l.use}`} />;
        for (const m of [...l.masks].reverse())
          out = <g mask={`url(#${m})`}>{out}</g>;
        return l.blendMode !== undefined ? (
          <g style={`mix-blend-mode:${l.blendMode}`}>{out}</g>
        ) : (
          out
        );
      });
      return (
        <g
          style="isolation:isolate"
          opacity={item.style?.opacity}
          data-gf-id={gfId}
        >
          {title}
          <defs>
            {plan.defs.map((d) => (
              <g id={d.id}>{d.items.map((c) => paintSVG(c, defs, false))}</g>
            ))}
            {plan.masks.map((m) => {
              const uses = m.uses.map((u) => (
                <use
                  href={`#${u}`}
                  filter={m.invert ? "brightness(0)" : undefined}
                />
              ));
              return m.invert ? (
                <mask
                  id={m.id}
                  maskUnits="userSpaceOnUse"
                  maskContentUnits="userSpaceOnUse"
                >
                  <rect x={x} y={y} width={w} height={h} fill="#fff" />
                  {uses}
                </mask>
              ) : (
                <mask
                  id={m.id}
                  maskUnits="userSpaceOnUse"
                  maskContentUnits="userSpaceOnUse"
                  style="mask-type:alpha"
                >
                  {uses}
                </mask>
              );
            })}
          </defs>
          {drawn}
        </g>
      );
    }
  }
}
