/**
 * Construction and the layout core are synchronous: a node tree built from
 * existing nodes is there in the call that builds it, and a function called
 * from inside a node's layout step can build an arrangement with the public
 * operators and lay it out on the spot, with no `await` anywhere.
 *
 * Run: `tsx src/tests/syncLayout.test.ts` (wired as `pnpm test:sync-layout`).
 */
import { Rect } from "../ast/shapes/rect";
import { spread, Constraint } from "../lib";
import { layer as layerMark } from "../ast/marks/chart";
import { layer } from "../ast/graphicalOperators/layer";
import { GoFishNode, placeUnplacedChild } from "../ast/_node";
import { LayerContext, resolveMarkResult } from "../ast/marks/markResult";
import { resolveReferences } from "../ast/_ref";
import { toDisplayList } from "../ast/displayList/toDisplayList";
import { isThenable, now } from "../util";
import { value as v } from "../ast/data";
import type { GoFishAST } from "../ast/_ast";
import type { MarkChild } from "../ast/types";
import { check, items, report } from "./testHelpers";

declare const process: { exit(code: number): never };

const box = (w: number, h: number, fill: string) =>
  Rect({ w, h, fill }) as GoFishNode;

/** Resolve what a mark position holds, in the call. */
const build = (m: MarkChild): GoFishNode =>
  now(resolveMarkResult(m, new LayerContext()), "build");

/**
 * A node whose arrangement is a user function of its children, called in
 * its layout step: `body(children)` returns an arrangement built with the
 * ordinary operators, which is resolved, made a child of this node, and laid
 * out in the room this node is given, in that call. A test of the engine, not
 * the API a user would write (`layout(children, body)`).
 */
function userLayout(
  children: GoFishNode[],
  body: (children: GoFishNode[]) => MarkChild
): GoFishNode {
  const calls: string[] = [];
  const node: GoFishNode = new GoFishNode(
    {
      type: "user-layout",
      // The arrangement does not exist before layout, so this node reports
      // the type its children have side by side: none on either axis
      // (pixel sizes only, which is what this test lays out).
      resolveUnderlyingSpace: (spaces) => spaces[0],
      layout: (size, scales, _children, self) => {
        calls.push("layout");
        // 1. Build: the public operators over existing nodes, resolved now.
        const arranged = build(body(children));
        // 2. What a render root does for a fresh tree, for this subtree:
        //    the session, the axis-scope hooks (spread installs its
        //    constraints here), refs, and the type walk.
        arranged.setRenderSession(self.getRenderSession());
        arranged.resolveAliases();
        resolveReferences(arranged);
        arranged.resolveUnderlyingSpace();
        arranged.resolveEmbedding();
        self.children = [arranged];
        arranged.parent = self;
        // 3. Lay it out, here, in this node's room.
        const placed = arranged.layout(size, scales);
        placeUnplacedChild(placed);
        return {
          intrinsicDims: placed.dims.map(({ min, size }) => ({ min, size })),
          transform: { translate: [undefined, undefined] },
        } as any;
      },
    },
    children as GoFishAST[]
  );
  (node as any).__calls = calls;
  return node;
}

async function main() {
  console.log("# construction from nodes is synchronous");
  {
    const a = box(20, 10, "red");
    const b = box(30, 10, "blue");
    // The node-level operator over nodes returns the node.
    const direct = layer([a, b]);
    check("layer([a, b]) is a node, not a promise", direct instanceof GoFishNode);
    // The public combinator is a mark; resolving it over nodes is a node too.
    const c = box(20, 10, "red");
    const d = box(30, 10, "blue");
    const m = spread({ dir: "x", spacing: 5 }, [c, d]);
    const r = resolveMarkResult(m, new LayerContext());
    check("spread({ dir }, [a, b]) resolves in the call", !isThenable(r));
    check("…to a node", r instanceof GoFishNode);
    // `.relate()` with constraints only, on a public layer, also in the call.
    const e = box(10, 10, "green");
    const f = box(10, 10, "green");
    const rel = resolveMarkResult(
      layerMark([e.name("e") as any, f.name("f") as any]).relate(
        ({ e, f }: any) => [Constraint.distribute({ dir: "y" }, [e, f])]
      ),
      new LayerContext()
    );
    check("layer([...]).relate(...) resolves in the call", !isThenable(rel));
  }

  console.log("# a function called inside a node's layout step lays out a spread");
  {
    const a = box(20, 10, "red");
    const b = box(30, 10, "blue");
    let bodyCalls = 0;
    const node = userLayout([a, b], ([x, y]) => {
      bodyCalls++;
      return spread({ dir: "x", spacing: 5 }, [x, y]);
    });
    const dl = await toDisplayList(node, { w: 200, h: 100 });
    const rects = items(dl).filter((i) => i.kind === "rect");
    const red = rects.find((i) => (i as any).style?.fill === "red");
    const blue = rects.find((i) => (i as any).style?.fill === "blue");
    check("the body ran once, in layout", bodyCalls === 1, bodyCalls);
    check("both children are drawn", red !== undefined && blue !== undefined, {
      rects,
    });
    check(
      "the spread placed them side by side, 5 px apart",
      red !== undefined &&
        blue !== undefined &&
        Math.abs(blue.x! - (red.x! + red.w!) - 5) < 1e-6,
      { red, blue }
    );
    check(
      "the spread aligned them (same y)",
      red !== undefined && blue !== undefined && red.y === blue.y,
      { red, blue }
    );
  }

  console.log("# the body can nest operators: a column of a row and a bar");
  {
    const a = box(20, 10, "red");
    const b = box(30, 10, "blue");
    const c = box(50, 4, "black");
    const node = userLayout([a, b, c], ([x, y, z]) =>
      spread({ dir: "y", spacing: 0 }, [spread({ dir: "x" }, [x, y]), z])
    );
    const dl = await toDisplayList(node, { w: 200, h: 100 });
    const rects = items(dl).filter((i) => i.kind === "rect");
    const red = rects.find((i) => (i as any).style?.fill === "red");
    const black = rects.find((i) => (i as any).style?.fill === "black");
    check(
      "the bar sits right against the row",
      red !== undefined &&
        black !== undefined &&
        (Math.abs(black.y! + black.h! - red.y!) < 1e-6 ||
          Math.abs(red.y! + red.h! - black.y!) < 1e-6),
      { red, black }
    );
  }

  console.log("# data-sized children: the arrangement maps their data");
  {
    // Bars of data heights 10 and 30 under the user layout, in a 100 px
    // tall render: the arrangement is new, but the children's keyed
    // domain was built from the root, which already held them.
    const a = Rect({ w: 20, h: v(10), fill: "red" }) as GoFishNode;
    const b = Rect({ w: 20, h: v(30), fill: "blue" }) as GoFishNode;
    const node = userLayout([a, b], ([x, y]) =>
      spread({ dir: "x", spacing: 5, alignment: "start" }, [x, y])
    );
    const dl = await toDisplayList(node, { w: 200, h: 100 });
    const rects = items(dl).filter((i) => i.kind === "rect");
    const red = rects.find((i) => (i as any).style?.fill === "red");
    const blue = rects.find((i) => (i as any).style?.fill === "blue");
    check(
      "the taller bar is three times the shorter",
      red !== undefined &&
        blue !== undefined &&
        Math.abs(blue.h! - 3 * red.h!) < 1e-6,
      { red, blue }
    );
  }

  report();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
