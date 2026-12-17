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
  // reads the final positions of the two nodes it connects. Each edge
  // carries `zOrder(-1)`, so it paints under the nodes.
  //
  // Under a coord the nodes are laid out inside it and the edges are drawn
  // outside it, on the screen, between where the nodes are drawn (a ref
  // across a coordinate space reads the drawn mark). So a straight link is a
  // straight chord, as in every GoTree picture, not an arc through the space.
  if (filledSpec.coord !== undefined) {
    return layer([
      layer({ coord: filledSpec.coord as any }, [nodeTree]),
    ]).relate(() => edges);
  }
  return layer([nodeTree]).relate(() => edges);
}
