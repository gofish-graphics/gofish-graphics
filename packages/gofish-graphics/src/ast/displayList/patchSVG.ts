// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * Changes what a painted `<svg>` shows without painting it again: an item
 * that stays keeps its element, and only the items that are new are painted
 * (by `paintSVG`, which alone paints). So a tooltip's box is drawn over a
 * chart of any size at the cost of the box.
 *
 * It tells items apart by identity: an item is never changed once it is
 * painted, so the same object is the same picture.
 */
import { createRoot, getOwner, onCleanup } from "solid-js";
import type { DisplayList } from "gofish-ir";
import { paintSVG } from "./paintSVG";

type Items = readonly DisplayList.PaintItem[];

/**
 * The function that makes `svg`, which `paintSVG(shown, interactive)` made,
 * show another list of items.
 *
 * Each item it paints is painted by itself, under a root of its own: its
 * element and its defs come and go together, and its live channels stop when
 * it goes. All of them stop with the owner this is called under, which owns
 * the first paint's live channels too. A first paint's item that goes leaves
 * its defs and its live channels to that owner.
 */
export function patchSVG(
  svg: SVGSVGElement,
  shown: Items,
  interactive: boolean
): (next: Items) => void {
  const owner = getOwner();
  /** The items painted here, each with its elements. An item of the first
   *  paint is one element, or one per row. */
  const added = new Map<
    DisplayList.PaintItem,
    { nodes: ChildNode[]; dispose: () => void }
  >();
  const paint = (item: DisplayList.PaintItem): ChildNode[] =>
    createRoot((dispose) => {
      const nodes = [...paintSVG([item], interactive).childNodes];
      added.set(item, { nodes, dispose });
      return nodes;
    }, owner);
  onCleanup(() => {
    for (const { dispose } of added.values()) dispose();
  });

  return (next) => {
    // What the two lists share at either end is not touched.
    const least = Math.min(shown.length, next.length);
    let head = 0;
    while (head < least && shown[head] === next[head]) head++;
    let tail = 0;
    while (tail < least - head && shown.at(-1 - tail) === next.at(-1 - tail))
      tail++;

    // The elements of the items between, found from the last one back, so
    // that a change at the end of a long list walks only that end.
    const between = new Map<DisplayList.PaintItem, ChildNode[]>();
    let at = svg.lastChild;
    let after: ChildNode | null = null;
    for (let i = shown.length - 1; i >= head; i--) {
      const nodes: ChildNode[] = [];
      for (
        let k = added.get(shown[i])?.nodes.length ?? elementsOf(shown[i]);
        k > 0 && at;
        k--
      ) {
        nodes.unshift(at);
        at = at.previousSibling as ChildNode | null;
      }
      if (i >= shown.length - tail) after = nodes[0];
      else between.set(shown[i], nodes);
    }

    const middle = next.slice(head, next.length - tail);
    const stays = new Set(middle);
    for (const [item, nodes] of between) {
      if (stays.has(item)) continue;
      for (const n of nodes) n.remove();
      added.get(item)?.dispose();
      added.delete(item);
    }
    for (const item of middle.reverse())
      for (const n of (between.get(item) ?? paint(item)).reverse()) {
        if (n.nextSibling !== after || n.parentNode !== svg)
          svg.insertBefore(n, after);
        after = n;
      }
    shown = next;
  };
}

const elementsOf = (item: DisplayList.PaintItem): number =>
  item.kind === "rows" ? item.rows.length : 1;
