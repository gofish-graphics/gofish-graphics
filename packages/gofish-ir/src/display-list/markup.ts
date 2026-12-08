/** SVG markup helpers both the string backend (`render.ts`) and the def
 *  writers (`filter.ts`) use. */

/** `s` escaped for an SVG attribute value or text. */
export const esc = (s: string): string =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** `attrs` as SVG attribute markup, each with a leading space; an
 *  undefined value is left out. */
export const attrMarkup = (
  attrs: Record<string, string | number | undefined>
): string =>
  Object.entries(attrs)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => ` ${k}="${esc(String(v))}"`)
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
