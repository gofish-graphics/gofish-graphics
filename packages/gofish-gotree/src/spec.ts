import type { Curve, Mark } from "gofish-graphics";
import type { HierarchyNode } from "d3-hierarchy";

export type Alignment = "start" | "middle" | "end" | "baseline";

/**
 * A `Combiner` is a function that takes an array of GoFish AST children and
 * returns a composed AST. The `parentChild` slot receives `[parent, group]`;
 * `sibling` receives the full children list. Users can pass any function with
 * this shape — the `spread()` and `nest()` helpers (re-exported from
 * `gofish-gotree`) are ergonomic conveniences but not the only option.
 *
 * The optional `growthDir` tag records the axis along which the combiner
 * separates parent from child (its distribute/spread direction). Links read it
 * to bend/curve along the tree's actual growth axis; it's absent when the axis
 * is ambiguous (e.g. a diagonal cascade that distributes on both axes) or when
 * the combiner is a user-supplied plain function.
 */
export type Combiner = ((children: any[]) => any) & {
  growthDir?: "x" | "y";
};

/**
 * A depth-indexed combiner: picks a `Combiner` based on the depth of the subtree
 * being assembled. Used to express layouts that alternate their template by level
 * (H-tree, HV-drawing, slice-and-dice treemaps). Build one with `alternate(...)`
 * or `perDepth(...)`. It's a branded object (not a bare `(depth) => Combiner`)
 * so it stays distinguishable from a plain `Combiner` — both are unary functions.
 */
export type DepthCombiner = { atDepth: (depth: number) => Combiner };

/** Either a plain combiner (applied at every depth) or a depth-indexed one. */
export type CombinerSpec = Combiner | DepthCombiner;

export type HierarchyDatum = {
  data: any;
  depth: number;
  height: number;
  value?: number;
  width: number;
};

export type NodeFactory = (datum: HierarchyDatum) => Mark<any>;

export type LinkOptions = {
  // Screen-space path shape for the link (GoTree's `Link` element): a GoFish
  // curve, `Curve.linear()`, `Curve.bezier()`, `Curve.orthogonal()` or
  // `Curve.arc()` (GoTree's "straight" link → `linear`, "curve" → `bezier`).
  // An orthogonal or bezier link bends on the tree's growth axis, unless
  // its curve names another (`Curve.orthogonal({ bend })`).
  curve?: Curve.Curve;
  stroke?: string;
  strokeWidth?: number;
  opacity?: number;
};

export type LinkSpec =
  | "none"
  | LinkOptions
  // `null` draws no link there.
  | ((source: HierarchyDatum, target: HierarchyDatum) => LinkOptions | null);

export type GoTreeSpec = {
  node?: NodeFactory;
  link?: LinkSpec;
  /** Combiner for parent ↔ children-group. Called with `[parentMark, childGroup]`. May be depth-indexed. */
  parentChild?: CombinerSpec;
  /** Combiner for the sibling group. Called with the full children list. May be depth-indexed. */
  sibling?: CombinerSpec;
  coord?: unknown;
};

export type TreeData =
  | { name?: string; value?: number; children?: TreeData[]; [k: string]: any }
  | HierarchyNode<any>;
