// <gofish-wiki> AUTO-GENERATED — see covers: in the essay; run `pnpm --filter docs sync-backlinks`
// @wiki Rendering — /internals/core/rendering
// </gofish-wiki>

/**
 * An `<svg>` that can be given other items to show without being painted
 * again: an item that stays keeps its elements, and only the items that are
 * new are painted (`paintSVG.ts`, which alone paints). So a tooltip's box is
 * drawn over a chart of any size at the cost of the box.
 *
 * It tells items apart by identity: an item is never changed once it is
 * painted, so the same object is the same picture.
 */
import { getOwner, onCleanup, runWithOwner } from "solid-js";
import type { DisplayList } from "gofish-ir";
import { elementsOf, paintSheet, type Sheet } from "./paintSVG";

type Item = DisplayList.PaintItem;

/**
 * `shown` as a new `<svg>`, and the function that makes it show another list
 * of items.
 *
 * The items that are new in a list are painted together, as a sheet. An item
 * that goes takes its elements, its live channels, and the defs that no other
 * item of its sheet needs. What is left stops with the owner this is called
 * under.
 */
export function patchableSVG(
  shown: readonly Item[],
  interactive: boolean
): { svg: SVGSVGElement; patch: (next: readonly Item[]) => void } {
  const owner = getOwner();
  const first = paintSheet(shown, interactive);
  const { svg } = first;
  /** The sheet of each item painted after the first ones. */
  const later = new Map<Item, Sheet>();
  const sheetOf = (item: Item): Sheet => later.get(item) ?? first;
  onCleanup(() => {
    for (const { dispose } of new Set([first, ...later.values()])) dispose();
  });

  /** Paint `items`, their defs in the `<svg>`, before every item, and give
   *  the elements of each. */
  const paint = (items: readonly Item[]): Map<Item, ChildNode[]> => {
    const sheet = runWithOwner(owner, () => paintSheet(items, interactive))!;
    const nodes = [...sheet.svg.childNodes];
    const count = items.reduce((n, item) => n + elementsOf(item), 0);
    svg.prepend(...nodes.splice(0, nodes.length - count));
    let at = 0;
    return new Map(
      items.map((item) => {
        later.set(item, sheet);
        return [item, nodes.slice(at, (at += elementsOf(item)))];
      })
    );
  };

  const patch = (next: readonly Item[]): void => {
    // What the two lists share at either end is not touched.
    const least = Math.min(shown.length, next.length);
    let head = 0;
    while (head < least && shown[head] === next[head]) head++;
    let tail = 0;
    while (tail < least - head && shown.at(-1 - tail) === next.at(-1 - tail))
      tail++;

    // The elements of the items between, found from the last one back, so
    // that a change at the end of a long list walks only that end.
    let at = svg.lastChild;
    let after: ChildNode | null = null;
    const back = () => {
      const node = at!;
      at = node.previousSibling as ChildNode | null;
      return node;
    };
    for (let i = shown.length - 1; i >= shown.length - tail; i--)
      for (let k = elementsOf(shown[i]); k > 0; k--) after = back();
    const gone = new Map<Item, ChildNode[]>();
    for (let i = shown.length - 1 - tail; i >= head; i--)
      gone.set(
        shown[i],
        Array.from({ length: elementsOf(shown[i]) }, back).reverse()
      );

    const middle = next.slice(head, next.length - tail);
    const nodes = new Map<Item, ChildNode[]>();
    for (const item of middle) {
      const stays = gone.get(item);
      if (stays === undefined) continue;
      nodes.set(item, stays);
      gone.delete(item);
    }
    shown = next;
    const thinned = new Set<Sheet>();
    for (const [item, elements] of gone) {
      const sheet = sheetOf(item);
      sheet.remove(elements);
      thinned.add(sheet);
      later.delete(item);
    }
    const fresh = middle.filter((item) => !nodes.has(item));
    if (fresh.length > 0)
      for (const [item, elements] of paint(fresh)) nodes.set(item, elements);
    for (const sheet of thinned)
      sheet.dropDefs(() => next.filter((item) => sheetOf(item) === sheet));
    for (const item of middle.reverse())
      for (const n of nodes.get(item)!.reverse()) {
        if (n.nextSibling !== after || n.parentNode !== svg)
          svg.insertBefore(n, after);
        after = n;
      }
  };
  return { svg, patch };
}
