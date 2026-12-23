/** SVG markup helpers the writer (`render.ts`) and the def writers
 *  (`filter.ts`) use. */
import { ATTRIBUTE_NAME } from "./schema.js";

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  // A parser reads a bare carriage return as a newline.
  "\r": "&#13;",
};

/** `s` escaped for a double-quoted SVG attribute value or text. */
export const esc = (s: string): string =>
  /[&<>"\r]/.test(s) ? s.replace(/[&<>"\r]/g, (c) => ESCAPES[c]) : s;

/** ` name="value"`, or nothing for a value that is undefined or null. Every
 *  value an item holds is written through here, a number too: what an
 *  untyped caller or a parsed document put in a field typed as a number may
 *  be a string, and it is escaped like one. `name` is the writer's own. */
export const attr = (name: string, value: unknown): string =>
  value === undefined || value === null
    ? ""
    : ` ${name}="${typeof value === "number" ? value : esc(String(value))}"`;

/** `attrs` as SVG attribute markup, each with a leading space; an
 *  undefined value is left out. A name that is not an attribute name
 *  ({@link ATTRIBUTE_NAME}) is refused, so no document writes markup of its
 *  own through one. */
export const attrMarkup = (
  attrs: Record<string, string | number | undefined>
): string =>
  Object.entries(attrs)
    .map(([k, v]) => {
      if (!ATTRIBUTE_NAME.test(k))
        throw new Error(
          `[gofish] not an SVG attribute name: ${JSON.stringify(k)}`
        );
      return attr(k, v);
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
