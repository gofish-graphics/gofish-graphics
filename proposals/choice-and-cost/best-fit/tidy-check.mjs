// Two subtrees of a tidy tree touch and push apart. Are the siblings between them where equal gaps, stretched to fill, put them?
import { readdirSync } from "node:fs";
const p = new URL("../../../node_modules/.pnpm/", import.meta.url).pathname;
const d = readdirSync(p).find((x) => x.startsWith("d3-hierarchy@3"));
const { hierarchy, tree } = await import(
  p + d + "/node_modules/d3-hierarchy/src/index.js"
);
let ok = 0,
  N = 0,
  pushed = 0;
const R = (n) => Math.floor(Math.random() * n);
for (; N < 1000; N++) {
  const a = 1 + R(9),
    b = 1 + R(9),
    m = R(6),
    kids = (n) => Array.from({ length: n }, () => ({}));
  const h = tree()
    .nodeSize([1, 1])
    .separation(() => 1)(
    hierarchy({
      children: [{ children: kids(a) }, ...kids(m), { children: kids(b) }],
    })
  );
  const x = h.children.map((c) => c.x - h.children[0].x),
    room = Math.max(m + 1, (a - 1) / 2 + 1 + (b - 1) / 2),
    scale = (room - (m + 1)) / (m + 1);
  pushed += scale > 0;
  ok += x.every((v, i) => Math.abs(v - i * (1 + scale)) < 1e-9);
}
console.log(
  "d3 tidy tree: siblings between two touching subtrees = gaps of 1 stretched to fill",
  { N, ok, pushed }
);
