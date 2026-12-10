/** SVG markup helpers both the string backend (`render.ts`) and the def
 *  writers (`filter.ts`) use. */
import { ATTRIBUTE_NAME } from "./schema.js";

/** `s` escaped for an SVG attribute value or text. */
export const esc = (s: string): string =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** `attrs` as SVG attribute markup, each with a leading space; an
 *  undefined value is left out. A name that is not an attribute name
 *  ({@link ATTRIBUTE_NAME}) is refused, so no document writes markup of its
 *  own through one. */
export const attrMarkup = (
  attrs: Record<string, string | number | undefined>
): string =>
  Object.entries(attrs)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => {
      if (!ATTRIBUTE_NAME.test(k))
        throw new Error(
          `[gofish] not an SVG attribute name: ${JSON.stringify(k)}`
        );
      return ` ${k}="${esc(String(v))}"`;
    })
    .join("");

/** `key(value)`, computed once per value object. Display items are not
 *  changed after they are lowered, so an object's key never goes stale. */
export function memoKey<T extends object>(
  key: (value: T) => string
): (value: T) => string {
  const keys = new WeakMap<T, string>();
  return (value) => {
    let k = keys.get(value);
    if (k === undefined) keys.set(value, (k = key(value)));
    return k;
  };
}
