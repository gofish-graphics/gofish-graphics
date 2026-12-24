import { line, ref, Curve } from "gofish-graphics";
import type { HierarchyNode } from "d3-hierarchy";
import type { LinkOptions, LinkSpec } from "./spec";
import { nodePath, toDatum } from "./data";
import { growthDirAtDepth, type FilledSpec } from "./recursion";

const DEFAULTS: Required<
  Pick<LinkOptions, "curve" | "stroke" | "strokeWidth">
> = {
  curve: Curve.linear(),
  stroke: "gray",
  strokeWidth: 1,
};

function resolveLinkOptions(
  link: LinkSpec | undefined,
  sourceNode: HierarchyNode<any>,
  targetNode: HierarchyNode<any>
): LinkOptions | null {
  if (link === "none") return null;
  if (!link) return {};
  if (typeof link === "function") {
    return link(toDatum(sourceNode), toDatum(targetNode));
  }
  return link;
}

function linkMark(
  opts: LinkOptions,
  sourcePath: string,
  targetPath: string,
  growthDir: "x" | "y" | undefined
): any {
  // The link runs along the tree's growth axis: it is the connector's `dir`,
  // so a bezier's control points and an orthogonal elbow fold on the axis
  // the tree grows along. Where there is none (a diagonal cascade, or a tree
  // under a coord, whose axes are not the screen's), `dir` is unset and the
  // link runs along the axis that separates its two ends more. A curve that
  // names its own axis (`Curve.orthogonal({ bend: "x" })`) keeps it.
  return line(
    {
      curve: opts.curve ?? DEFAULTS.curve,
      dir: growthDir,
      // The connector's default `fill` falls back to children[0].color ?? "black".
      // For a straight cartesian line that's invisible (fill area of a
      // zero-thickness line is zero), but under a polar coord transform the
      // line is resampled into an arc — and SVG fills the segment between
      // the arc and its implicit closing chord, producing wide filled bands.
      // Force fill: "none" so only the stroke renders.
      fill: "none",
      stroke: opts.stroke ?? DEFAULTS.stroke,
      strokeWidth: opts.strokeWidth ?? DEFAULTS.strokeWidth,
      opacity: opts.opacity,
    },
    [ref(sourcePath), ref(targetPath)]
  ).zOrder(-1);
}

export function collectEdges(
  root: HierarchyNode<any>,
  spec: FilledSpec
): any[] {
  const link = spec.link;
  if (link === "none") return [];
  const edges: any[] = [];
  root.each((node) => {
    if (!node.children) return;
    // The parent↔child combiner (and thus the growth axis) is resolved at the
    // parent's depth — matching how `renderSubtree` assembles that level.
    // The growth axis is an axis of the layout's frame. The links are drawn
    // on the screen (outside the coord, see `tree`), which is that frame
    // only when there is no coord; under one (θ or r) it names no screen
    // axis, so the link reads its axis from its two ends.
    const growthDir =
      spec.coord === undefined ? growthDirAtDepth(spec, node.depth) : undefined;
    for (const child of node.children) {
      const opts = resolveLinkOptions(link, node, child);
      if (opts === null) continue;
      edges.push(linkMark(opts, nodePath(node), nodePath(child), growthDir));
    }
  });
  return edges;
}
