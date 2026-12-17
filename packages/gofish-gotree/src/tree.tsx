// gofish-gotree implements the GoTree grammar (Li et al., CHI 2020) on GoFish
// primitives. Paper: https://doi.org/10.1145/3313831.3376297 — source, editor,
// and gallery at https://github.com/BIT-VIS/gotree (https://bit-vis.github.io/gotree/).
// See README.md for the concept mapping and citation.
import { layer, rect } from "gofish-graphics";
import type { GoTreeSpec, TreeData, NodeFactory } from "./spec";
import { normalize } from "./data";
import { renderSubtree } from "./recursion";
import { collectEdges } from "./links";

const DEFAULT_NODE: NodeFactory = () => rect({ w: 12, h: 12, fill: "#4682b4" });

export function tree(spec: GoTreeSpec, data: TreeData): any {
  const root = normalize(data);
  const filledSpec: GoTreeSpec = { node: DEFAULT_NODE, ...spec };

  const nodeTree = renderSubtree(root, filledSpec);
  const edges = collectEdges(root, filledSpec);

  // The edges are `.relate()` clauses over the node tree's names: each one
  // reads the final positions of the two nodes it connects. Paint order puts
  // clauses after the tree, so edges draw on top of nodes (each edge carries
  // `zOrder(-1)`) — that's fine for thin connector strokes passing through
  // node bodies.
  // PROTOTYPE (proposals/point-nodes, not for merge): under a coord, the
  // nodes are laid out inside it and the links are drawn outside it, on
  // screen, between where the nodes are drawn (refs across a coordinate
  // space), so a straight link stays straight.
  if (filledSpec.coord !== undefined) {
    return layer([
      layer({ coord: filledSpec.coord as any }, [nodeTree]),
    ]).relate(() => edges);
  }
  return layer([nodeTree]).relate(() => edges);
}
