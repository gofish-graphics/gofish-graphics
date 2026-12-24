/**
 * Tests for the display-list IR schema + validator.
 *
 * Runnable as a script: `pnpm --filter gofish-ir test`. Plain assertions +
 * console.log, matching the gofish-graphics / frontend-schema convention.
 */

import {
  allExamples,
  validate,
  isDisplayListDocument,
  DISPLAY_LIST_JSON_SCHEMA,
  displayListToSVG,
  paintItems,
  exampleBars,
  type DisplayItem,
  type DisplayListDocument,
} from "../display-list/index.js";

declare const process: { exit(code: number): never };

let passed = 0;
let failed = 0;

function check(name: string, ok: boolean, detail?: string): void {
  if (ok) {
    passed += 1;
    console.log(`  ok  ${name}`);
  } else {
    failed += 1;
    console.error(`  FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

// ---------------------------------------------------------------------------
// Canonical examples accept
// ---------------------------------------------------------------------------

console.log("\n# Display-list examples validate");
allExamples.forEach((doc, i) => {
  const r = validate(doc);
  check(
    `example[${i}] accepts`,
    r.valid,
    r.valid ? undefined : JSON.stringify(r.errors)
  );
  check(`example[${i}] type guard`, isDisplayListDocument(doc));
});

// ---------------------------------------------------------------------------
// Rejections
// ---------------------------------------------------------------------------

console.log("\n# Invalid documents reject");

const reject = (name: string, doc: unknown) =>
  check(name, !validate(doc).valid);

reject("non-object", 42);
reject("missing ir tag", {
  irVersion: 0,
  viewport: { w: 1, h: 1 },
  items: [],
} as unknown);
reject("wrong ir tag", {
  irVersion: 0,
  ir: "gofish-frontend",
  viewport: { w: 1, h: 1 },
  items: [],
} as unknown);
reject("bad irVersion", {
  irVersion: 1,
  ir: "gofish-display-list",
  viewport: { w: 1, h: 1 },
  items: [],
} as unknown);
reject("missing viewport", {
  irVersion: 0,
  ir: "gofish-display-list",
  items: [],
} as unknown);
reject("items not array", {
  irVersion: 0,
  ir: "gofish-display-list",
  viewport: { w: 1, h: 1 },
  items: {},
} as unknown);
reject("unknown item kind", {
  irVersion: 0,
  ir: "gofish-display-list",
  viewport: { w: 1, h: 1 },
  items: [{ kind: "blob", x: 0, y: 0 }],
} as unknown);
reject("rect missing numeric field", {
  irVersion: 0,
  ir: "gofish-display-list",
  viewport: { w: 1, h: 1 },
  items: [{ kind: "rect", x: 0, y: 0, w: 10 }],
} as unknown);
reject("path missing d", {
  irVersion: 0,
  ir: "gofish-display-list",
  viewport: { w: 1, h: 1 },
  items: [{ kind: "path" }],
} as unknown);
reject("bad role", {
  irVersion: 0,
  ir: "gofish-display-list",
  viewport: { w: 1, h: 1 },
  items: [{ kind: "rect", x: 0, y: 0, w: 1, h: 1, role: "thing" }],
} as unknown);

// An empty (but well-formed) document is valid.
const empty: DisplayListDocument = {
  irVersion: 0,
  ir: "gofish-display-list",
  viewport: { w: 100, h: 100 },
  items: [],
};
check("empty document accepts", validate(empty).valid);

// ---------------------------------------------------------------------------
// JSON Schema artifact shape
// ---------------------------------------------------------------------------

console.log("\n# JSON Schema artifact");
check(
  "schema $id is the display-list id",
  DISPLAY_LIST_JSON_SCHEMA.$id ===
    "https://gofish.graphics/schema/display-list/v0.json"
);
check(
  "schema requires the core fields",
  JSON.stringify(DISPLAY_LIST_JSON_SCHEMA.required) ===
    JSON.stringify(["irVersion", "ir", "viewport", "items"])
);

// ---------------------------------------------------------------------------
// The SVG writer
// ---------------------------------------------------------------------------

console.log("\n# SVG writer");
const svg = displayListToSVG(exampleBars);
check("emits an <svg> root", svg.startsWith("<svg") && svg.endsWith("</svg>"));
check(
  "carries the viewport as width/height/viewBox",
  svg.includes('width="200"') &&
    svg.includes('height="120"') &&
    svg.includes('viewBox="0 0 200 120"')
);
check("emits a <rect> for a rect item", svg.includes("<rect "));
check("emits resolved fill", svg.includes('fill="#4190c5"'));
check(
  "emits a <text> for a text item",
  svg.includes("<text ") && svg.includes(">A</text>")
);
check(
  "every item appears (3 primitives → 3 tags)",
  (svg.match(/<(rect|ellipse|path|text|image)\b/g) ?? []).length ===
    exampleBars.items.length
);

// ---------------------------------------------------------------------------
// A filter cannot write markup of its own
// ---------------------------------------------------------------------------

console.log("\n# filter primitives are only SVG filter elements and names");
{
  const filtered = (primitives: unknown): DisplayListDocument =>
    ({
      irVersion: 0,
      ir: "gofish-display-list",
      viewport: { w: 10, h: 10 },
      items: [
        {
          kind: "group",
          transform: {},
          filter: {
            region: { x: 0, y: 0, w: 10, h: 10 },
            primitives,
          },
          children: [{ kind: "rect", x: 0, y: 0, w: 5, h: 5 }],
        },
      ],
    }) as unknown as DisplayListDocument;
  const badName = filtered([
    {
      tag: "feFlood",
      attrs: { 'x="1"/><script>alert(1)</script><x y': "1" },
    },
  ]);
  const badTag = filtered([
    { tag: "feFlood/><script>alert(1)</script><feFlood", attrs: {} },
  ]);
  const notFilter = filtered([{ tag: "foreignObject" }]);
  const refused = (doc: DisplayListDocument): string => {
    try {
      return displayListToSVG(doc);
    } catch (e) {
      return `refused: ${String(e)}`;
    }
  };
  for (const [name, doc] of [
    ["an attribute name with markup", badName],
    ["a tag with markup", badTag],
    ["an element that is no filter primitive", notFilter],
  ] as const) {
    check(`${name} is invalid`, !validate(doc).valid);
    const out = refused(doc);
    check(`${name} is refused by the writer`, out.startsWith("refused:"), out);
  }
  const ok = filtered([
    { tag: "feGaussianBlur", attrs: { in: "SourceGraphic", stdDeviation: 2 } },
  ]);
  check("a plain blur validates", validate(ok).valid);
  // The validator takes the keys the JSON schema takes, and no other: a
  // filter that still says it is CSS is not one.
  const withKeys = (filter: unknown) =>
    ({
      ...ok,
      items: [{ ...(ok as any).items[0], filter }],
    }) as unknown as DisplayListDocument;
  check(
    "a filter with a key past region and primitives is invalid",
    !validate(
      withKeys({
        kind: "css",
        value: "url(#x)",
        region: { x: 0, y: 0, w: 10, h: 10 },
        primitives: [],
      })
    ).valid
  );
  check(
    "and so is a primitive with a key past tag, attrs and children",
    !validate(
      withKeys({
        region: { x: 0, y: 0, w: 10, h: 10 },
        primitives: [{ tag: "feFlood", style: "x" }],
      })
    ).valid
  );
  check(
    "and is written",
    refused(ok).includes(
      '<feGaussianBlur in="SourceGraphic" stdDeviation="2"/>'
    )
  );
}

// ---------------------------------------------------------------------------
// A document's values cannot write markup of their own
// ---------------------------------------------------------------------------

console.log("\n# every value is escaped where it is written");
{
  // Closes an attribute, an element and a comment, and opens a script. Each
  // field takes it, the ones typed as numbers too, as untyped code or a
  // document nobody validated can hold it there.
  const evil = `"'><script>alert(1)</script><x onload="alert(1)" & -->`;
  const strings = <T extends object>(like: T): T =>
    Object.fromEntries(Object.keys(like).map((k) => [k, evil])) as T;
  const style = strings({
    fill: 0,
    stroke: 0,
    strokeWidth: 0,
    opacity: 0,
    fillOpacity: 0,
    mixBlendMode: 0,
    strokeDasharray: 0,
    paintOrder: 0,
    strokeLinejoin: 0,
    pointerEvents: 0,
  });
  const base = { id: evil, title: evil, style };
  const box = strings({ x: 0, y: 0, w: 0, h: 0 });
  const rect = { ...base, kind: "rect", ...box, rx: evil, ry: evil };
  const items: Record<string, unknown> = {
    rect,
    ellipse: {
      ...base,
      kind: "ellipse",
      cx: evil,
      cy: evil,
      rx: evil,
      ry: evil,
    },
    path: { ...base, kind: "path", d: evil },
    text: {
      ...base,
      kind: "text",
      ...strings({
        x: 0,
        y: 0,
        text: 0,
        fontSize: 0,
        fontFamily: 0,
        fontStyle: 0,
        fontWeight: 0,
        textAnchor: 0,
        dominantBaseline: 0,
        rotate: 0,
      }),
    },
    image: {
      ...base,
      kind: "image",
      ...box,
      href: evil,
      preserveAspectRatio: evil,
    },
    group: {
      ...base,
      kind: "group",
      transform: { translate: [evil, evil], scale: [evil, evil] },
      filter: {
        region: box,
        primitives: [{ tag: "feFlood", attrs: { "flood-color": evil } }],
      },
      children: [rect],
    },
    composite: {
      ...base,
      kind: "composite",
      operator: "exclude",
      blendMode: evil,
      bbox: box,
      operands: [{ paint: [rect] }, { paint: [rect] }],
    },
    pattern: {
      kind: "path",
      d: "M0 0",
      style: {
        fill: {
          kind: "pattern",
          unit: [rect],
          w: evil,
          h: evil,
          origin: [evil, evil],
          angle: evil,
          background: evil,
        },
      },
    },
    "an unknown kind": { ...base, kind: evil },
  };
  /** `svg`'s tags, its attribute values taken out. A value ends at the next
   *  quote, as a parser reads it. */
  const tags = (svg: string) =>
    svg.replace(/="[^"]*"/g, "").match(/<[^>]*>/g) ?? [];
  let n = 0;
  for (const [name, item] of Object.entries(items))
    for (const interactive of [false, true]) {
      const { markup } = paintItems([item as DisplayItem], {
        nextId: (kind) => `${kind}-${n++}`,
        interactive,
      });
      const bad = tags(markup).filter(
        (t) =>
          !/^<\/?[A-Za-z]+( [A-Za-z:-]+)*\/?>$/.test(t) ||
          /script|onload|<x/.test(t)
      );
      check(
        `${name}${interactive ? ", live" : ""}`,
        bad.length === 0 && !markup.includes("<script"),
        `${bad.join(" ")} in ${markup}`
      );
    }
  const sized = displayListToSVG({
    ...exampleBars,
    viewport: { w: evil, h: evil } as never,
  });
  check("a viewport", !sized.includes("<script"), sized.slice(0, 300));

  const markupOf = (item: DisplayItem) =>
    paintItems([item], { nextId: (kind) => `${kind}-${n++}` }).markup;
  const blended = (mixBlendMode: string) =>
    markupOf({ kind: "path", d: "M0 0", style: { mixBlendMode } });
  check(
    "a blend mode is written as one declaration",
    blended("multiply") ===
      '<path d="M0 0" style="mix-blend-mode: multiply;"/>',
    blended("multiply")
  );
  check(
    "and cannot declare a property of its own",
    blended("normal; background: url(//evil)") === '<path d="M0 0"/>',
    blended("normal; background: url(//evil)")
  );
  const group = markupOf({
    kind: "group",
    transform: { translate: [1, 2] },
    style: { opacity: 0.2 },
    children: [],
  });
  check(
    "a group's style is written",
    group === '<g transform="translate(1 2)" opacity="0.2"></g>',
    group
  );
  const text = markupOf({ kind: "text", x: 1, y: 2, text: 'a & "b" <c>\r\nd' });
  check(
    "text keeps every character, a carriage return too",
    text === '<text x="1" y="2">a &amp; &quot;b&quot; &lt;c&gt;&#13;\nd</text>',
    text
  );
}

console.log("\n# what a live chart's markup holds");
{
  const rect = (id: string): DisplayItem => ({
    kind: "rect",
    id,
    title: id,
    x: 0,
    y: 0,
    w: 1,
    h: 1,
  });
  check(
    "a caller can write other path data",
    paintItems([{ kind: "path", d: "M0 0" }], {
      nextId: (kind) => kind,
      pathData: (item) => (item.d === "M0 0" ? "" : item.d),
    }).markup === '<path d=""/>'
  );
  const { markup } = paintItems(
    [
      rect("a"),
      {
        kind: "composite",
        id: "c",
        title: "c",
        operator: "union",
        bbox: { x: 0, y: 0, w: 1, h: 1 },
        operands: [{ paint: [rect("in")] }],
      },
    ],
    {
      nextId: (kind) => kind,
      interactive: true,
      slot: (item) => (item.id === "a" ? 7 : undefined),
    }
  );
  check(
    "each item's id, and no title of its own",
    markup.startsWith(
      '<rect x="0" y="0" width="1" height="1" data-gf-id="a" data-gf-slot="7"/>'
    ) &&
      markup.includes('<g style="isolation:isolate" data-gf-id="c"><defs>') &&
      !markup.includes("<title>a") &&
      !markup.includes("<title>c"),
    markup
  );
  check("no id inside a def", !markup.includes('"in"'), markup);
}

// ---------------------------------------------------------------------------

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
