/**
 * Check canvas marks against SVG ones. Each chart below is drawn
 * twice, with `renderer: "svg"` and with `"canvas"`, and then:
 *
 * - a pointer at some thousands of places finds the same datum in both, which
 *   for the SVG is what the browser says is under it;
 * - the two pictures are the same up to antialiasing.
 *
 * The same is checked of a mark's labels as one item, at several resolutions
 * of the screen, and that a font that loads late is drawn.
 *
 * It also checks which marks go on a canvas by default, that a canvas is
 * drawn again when the screen's resolution changes, and that an unmounted
 * chart stops listening for that. Pictures go to tests/tmp/canvas-live/.
 *
 * Usage: `pnpm --filter @gofish/tests canvas-live [name]`, in another browser
 * with `HARNESS_BROWSER=firefox` or `webkit`.
 */
import { mkdirSync, realpathSync, writeFileSync } from "fs";
import { join, resolve } from "path";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";
import type { Page } from "playwright";
import { HARNESS_DIR, withHarness } from "./capture-core.js";

const PORT = Number(process.env.CANVAS_LIVE_PORT) || 3007;
const OUT = join(import.meta.dirname, "../tmp/canvas-live");
const ROOT = `/@fs${realpathSync(resolve(HARNESS_DIR, "../.."))}`;
const LIB = `${ROOT}/packages/gofish-graphics/src/lib.ts`;
const LABELS = `${ROOT}/tests/scripts/labels-page.ts`;
const only = process.argv[2];

const BROWSER = process.env.HARNESS_BROWSER ?? "chromium";

/** How many places may differ: none in Chromium. Firefox and WebKit round the
 *  pointer or a shape's edge to a fraction of a pixel, so a place on an edge
 *  can fall on either side of it. */
const EDGES = BROWSER === "chromium" ? 0 : 20;

const failures: string[] = [];
const check = (label: string, ok: boolean, detail?: unknown) => {
  console.log(`  ${ok ? "ok  " : "FAIL"} ${label}`);
  if (!ok) {
    failures.push(label);
    if (detail !== undefined) console.log("       ", JSON.stringify(detail));
  }
};

/** The same for labels: Chromium rounds the pointer and the box of a text to a
 *  64th of a pixel, and there every place is on one of 700 labels or beside it.
 *  Where the edges of a label can be a little off (`APART`), a place where
 *  several labels end shows nothing, so there are few labels. */
const [HIT_LABELS, LABEL_EDGES] = BROWSER === "chromium" ? [700, 20] : [60, 5];

/** What of a kind of labels a browser may do otherwise than Chromium. */
type Apart = {
  /** How far the edges of a text's box may be from Chromium's, across and down,
   *  in pixels. */
  reach: [number, number];
  /** The most of the picture that may differ, as a share. */
  picture: number;
};

/**
 * No canvas lookup can match an SVG text in every browser, because the browsers
 * do not agree where one is hit. As measured on single texts:
 *
 * - Chromium: where the pixel right of and under the pointer meets the box of
 *   the text, as wide as its advance. The lookup does the same.
 * - Firefox: where the pixel around the pointer does, so the box begins and ends
 *   half a pixel later. Its box holds the ink of a slanted font too (for the bold
 *   italic below, 7.5 pixels past the end), and up to half of a halo's width.
 * - WebKit: where the pointer, rounded down to a pixel, is in the box, or else
 *   that pixel meets it and no text under it is there. Off one pixel per pixel
 *   its box is up to half a pixel lower or shorter too.
 *
 * A canvas in Firefox strokes a text a little otherwise than its SVG does: an
 * edge is up to 0.4 pixels off. A fill is equal to the pixel. So pictures of
 * many strokes over each other differ more there.
 */
const SAME: Apart = { reach: [0, 0], picture: 0.002 };
const APART: Record<string, Record<string, Apart>> = {
  firefox: {
    labels: { ...SAME, reach: [0.5, 0.5] },
    "labels with halos": { reach: [1.5, 1.5], picture: 0.02 },
    "turned labels": { reach: [1.5, 1.5], picture: 0.02 },
    "labels in other fonts and colors": { reach: [7.5, 0.5], picture: 0.1 },
  },
  webkit: Object.fromEntries(
    [
      "labels",
      "labels with halos",
      "turned labels",
      "labels in other fonts and colors",
    ].map((kind) => [kind, { ...SAME, reach: [1.5, 1.5] }])
  ),
};
const apartOf = (kind: string): Apart => APART[BROWSER]?.[kind] ?? SAME;

/** Each chart, as the code that makes it from the library `L`, rows `some` (n
 *  of them, in a random but fixed order) and the pointer `p`. */
const CHARTS: Record<string, string> = {
  dots: `L.chart(some(3000)).flow(at).mark(L.circle({ r: 3, fill: "k" }))`,
  "see-through dots": `L.chart(some(3000)).flow(at).mark(L.circle({ r: 5, fill: "k", fillOpacity: 0.3 }))`,
  bubbles: `L.chart(some(400)).flow(at).mark(L.ellipse({ w: 30, h: 18, fill: "k", stroke: "black", strokeWidth: 3, opacity: 0.6 }))`,
  rings: `L.chart(some(400)).flow(at).mark(L.ellipse({ w: 24, h: 40, fill: "none", stroke: "k", strokeWidth: 4 }))`,
  "dots in circles": `L.chart(some(400)).flow(at).mark(L.circle({ r: 10, fill: "none", stroke: "k", strokeWidth: 3 }))`,
  rects: `L.chart(some(800)).flow(at).mark(L.rect({ w: 13, h: 7, fill: "k", stroke: "white", strokeWidth: 1 }))`,
  "rounded rects": `L.chart(some(400)).flow(at).mark(L.rect({ w: 26, h: 20, rx: 9, ry: 5, fill: "k", stroke: "black", strokeWidth: 4, opacity: 0.7 }))`,
  line: `L.chart(some(500).sort((a, b) => a.t - b.t)).mark(L.line({ x: "t", y: "v", strokeWidth: 5 }))`,
  "dashed line": `L.chart(some(60).sort((a, b) => a.t - b.t)).mark(L.line({ x: "t", y: "v", strokeWidth: 6, strokeDasharray: "14 9" }))`,
  "curved lines": `L.chart(some(90).sort((a, b) => a.t - b.t)).flow(L.group({ by: "k" })).mark(L.line({ x: "t", y: "v", stroke: "k", strokeWidth: 6, curve: L.Curve.monotone() }))`,
  area: `L.chart(some(200).sort((a, b) => a.t - b.t)).mark(L.ribbon({ x: "t", h: "v", fill: "teal", stroke: "navy", strokeWidth: 3 }))`,
  "polar dots": `L.chart(some(1000), { coord: L.Coord.polar(), w: 280, h: 280 }).flow(at).mark(L.circle({ r: 4, fill: "k" }))`,
  "a blended area over dots": `L.layer([
    L.chart(some(1000)).flow(at).mark(L.circle({ r: 5, fill: "k" })),
    L.chart(some(20).sort((a, b) => a.t - b.t)).mark(L.ribbon({ x: "t", h: "v", fill: "gold", blendMode: "multiply" })),
    L.chart(some(100)).flow(at).mark(L.rect({ w: 12, h: 12, fill: "teal" })),
  ])`,
  "text over dots": `L.layer([
    L.chart(some(1000)).flow(at).mark(L.circle({ r: 5, fill: "k" })),
    L.chart([{ t: 50, v: 50, name: "over the dots" }]).flow(at).mark(L.text({ text: "name", font: { size: 40 }, fill: "black" })),
    L.chart(some(100)).flow(at).mark(L.rect({ w: 12, h: 12, fill: "gold" })),
  ])`,
};

/** Kinds of labels, as the options of `labels` (labels-page.ts). */
const LABEL_KINDS: Record<string, object> = {
  labels: {},
  "labels with halos": { halos: true },
  "turned labels": { turned: true, halos: true },
  "labels in other fonts and colors": {
    font: { size: 14.5, family: "serif", style: "italic", weight: 700 },
    styles: [
      { fill: "teal", fillOpacity: 0.5 },
      { fill: "none", stroke: "navy" },
      { fill: "gray", pointerEvents: "none" },
      { fill: "rgb(200, 90, 0)", opacity: 0.4 },
    ],
  },
};

/** What the charts are written with. It runs in the page, so it is a string:
 *  tsx would wrap a function's inner arrows in a `__name` helper the page does
 *  not have. */
const SETUP = `(async () => {
  const L = await import(${JSON.stringify(LIB)});
  const some = (n) => {
    let s = 7;
    const next = () => (s = (s * 16807) % 2147483647) / 2147483647;
    return Array.from({ length: n }, (_, i) => ({
      i, t: next() * 100, v: next() * 100, k: "abcd"[i % 4],
    }));
  };
  const at = L.scatter({ x: "t", y: "v" });
  const root = document.querySelector("#stories-root");
  window.__draw = async (code, renderer) => {
    root.innerHTML = "";
    const el = document.createElement("div");
    el.style.display = "inline-block";
    root.append(el);
    const p = L.pointer();
    // A read of the pointer in a live channel gives the chart hit tests and
    // changes nothing it draws.
    const probe = L.chart([{ a: 1 }]).mark(
      L.rect({ x: 0, y: 0, w: 1, h: 1, fill: L.live(() => (p.pos(), "white")) })
    );
    const spec = new Function("L", "some", "at", "return " + code)(L, some, at);
    const view = await L.layer([probe, spec]).render(el, {
      w: 500, h: 300, axes: true, renderer,
    });
    while (!el.querySelector("svg")) await new Promise((r) => setTimeout(r, 10));
    window.__view = view;
    window.__p = p;
  };
  /** The row under each of n places, as its number, -1 for none. */
  window.__probe = (n) => {
    const host = root.firstElementChild;
    const box = (host.querySelector("svg")).getBoundingClientRect();
    let s = 11;
    const next = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const out = [];
    for (let i = 0; i < n; i++) {
      const clientX = box.left + next() * box.width;
      const clientY = box.top + next() * box.height;
      const el = document.elementFromPoint(clientX, clientY);
      el.dispatchEvent(new PointerEvent("pointermove", { clientX, clientY, bubbles: true }));
      const d = window.__p.datum();
      const row = Array.isArray(d) ? (d.length === 1 ? d[0] : { i: "all " + d.length }) : d;
      out.push(row === undefined || row === null ? -1 : (row.i ?? row.name ?? -2));
    }
    return out;
  };
})()`;

const draw = (page: Page, code: string, renderer?: string) =>
  page.evaluate(
    `window.__draw(${JSON.stringify(code)}, ${JSON.stringify(renderer)})`
  );

const layers = (page: Page) =>
  page.evaluate(
    `[...document.querySelectorAll("#stories-root svg, #stories-root canvas")].map((e) => e.localName).join(" ")`
  );

const picture = async (page: Page, path: string): Promise<PNG> => {
  const png = await page
    .locator("#stories-root > div")
    .screenshot({ path: join(OUT, path) });
  return PNG.sync.read(png);
};

/** Check that two pictures are the same but for antialiasing, up to a share
 *  `most` of their pixels. */
const samePicture = (a: PNG, b: PNG, file: string, most: number): void => {
  const same = a.width === b.width && a.height === b.height;
  check("the same size", same, [a.width, a.height, b.width, b.height]);
  if (!same) return;
  const diff = new PNG({ width: a.width, height: a.height });
  const differ = pixelmatch(a.data, b.data, diff.data, a.width, a.height, {
    threshold: 0.1,
  });
  writeFileSync(join(OUT, `${file}-diff.png`), PNG.sync.write(diff));
  check(
    `the same picture (${differ} of ${a.width * a.height} pixels differ)`,
    differ < most * a.width * a.height
  );
};

mkdirSync(OUT, { recursive: true });
await withHarness(HARNESS_DIR, PORT, async (open) => {
  const { page } = await open(({ text }) => console.log(text), {
    deviceScaleFactor: 2,
  });
  await page.evaluate(SETUP);
  for (const [name, code] of Object.entries(CHARTS)) {
    if (only !== undefined && name !== only) continue;
    console.log(`# ${name}`);
    await draw(page, code, "svg");
    check("svg: one svg", (await layers(page)) === "svg");
    const file = name.replaceAll(" ", "-");
    const a = await picture(page, `${file}-svg.png`);
    const wanted = (await page.evaluate("window.__probe(4000)")) as unknown[];
    await draw(page, code, "canvas");
    const drawn = (await layers(page)) as string;
    check(`canvas: ${drawn}`, /^svg canvas/.test(drawn));
    const b = await picture(page, `${file}-canvas.png`);
    const got = (await page.evaluate("window.__probe(4000)")) as unknown[];
    const wrong = wanted.flatMap((w, i) => (w === got[i] ? [] : [[w, got[i]]]));
    const hit = wanted.filter((w) => w !== -1).length;
    check(
      `the same datum at 4000 places, ${hit} on a mark (${wrong.length} differ)`,
      wrong.length <= EDGES && hit > 0,
      wrong.slice(0, 10)
    );
    samePicture(a, b, file, 0.002);
  }

  for (const ratio of [1, 1.5, 2]) {
    const { page } = await open(({ text }) => console.log(text), {
      deviceScaleFactor: ratio,
    });
    await page.evaluate(
      `import(${JSON.stringify(LABELS)}).then((m) => void (window.__labels = m))`
    );
    /** Paint `n` labels, and give the layers there are. */
    const show = async (n: number, options: object, renderer?: string) => {
      await page.evaluate(`(() => {
        const { labels, mount } = window.__labels;
        window.__shown?.dispose();
        const size = [500, 300];
        window.__shown = mount(document.querySelector("#stories-root"),
          [labels(${n}, size, ${JSON.stringify(options)})], size, ${JSON.stringify(renderer)});
      })()`);
      return (await layers(page)) as string;
    };
    /** The label under each of 8000 places. A pointer in Firefox and in WebKit
     *  is at whole pixels. */
    const probe = () =>
      page.evaluate(`(() => {
        const box = document.querySelector("#stories-root svg").getBoundingClientRect();
        let s = 11;
        const next = () => (s = (s * 16807) % 2147483647) / 2147483647;
        window.__places = Array.from({ length: 8000 }, () => [
          box.left + next() * box.width, box.top + next() * box.height]
          .map((v) => ${BROWSER === "chromium" ? "v" : "Math.floor(v)"}));
        return window.__places.map(([x, y]) => window.__shown.under(x, y));
      })()`) as Promise<number[]>;
    /** Those of `wanted` the canvas shown does not have at their place, nor
     *  within `reach` of it, each with what is there. */
    const missed = (wanted: number[], [across, down]: Apart["reach"]) =>
      page.evaluate(`(() => {
        const { under } = window.__shown;
        const steps = (most) => Array.from({ length: 4 * most + 1 }, (_, i) => i / 2 - most);
        return ${JSON.stringify(wanted)}.flatMap((w, i) => {
          const [x, y] = window.__places[i];
          const got = under(x, y);
          return got === w || steps(${down}).some((dy) =>
            steps(${across}).some((dx) => under(x + dx, y + dy) === w))
            ? [] : [[w, got]];
        });
      })()`) as Promise<number[][]>;
    for (const [name, options] of Object.entries(LABEL_KINDS)) {
      if (only !== undefined && name !== only) continue;
      console.log(`# ${name}, ${ratio} pixels per pixel`);
      const file = `${name.replaceAll(" ", "-")}-${ratio}`;
      const { reach, picture: share } = apartOf(name);
      check("svg: one svg", (await show(700, options, "svg")) === "svg");
      const a = await picture(page, `${file}-svg.png`);
      if (HIT_LABELS !== 700) await show(HIT_LABELS, options, "svg");
      const wanted = await probe();
      check(
        "canvas: a canvas",
        (await show(700, options, "canvas")) === "svg canvas"
      );
      const b = await picture(page, `${file}-canvas.png`);
      if (HIT_LABELS !== 700) await show(HIT_LABELS, options, "canvas");
      const got = await probe();
      const wrong = await missed(wanted, reach);
      const exact = wanted.filter((w, i) => w !== got[i]).length;
      const hit = wanted.filter((w) => w !== -1).length;
      check(
        `the same label at 8000 places, ${hit} on one of ${HIT_LABELS} (${exact} differ, ${wrong.length} by more than ${reach.join(" by ")} pixels)`,
        wrong.length <= LABEL_EDGES && hit > 0,
        wrong.slice(0, 10)
      );
      samePicture(a, b, file, share);
    }
    if (only === undefined && ratio === 1) {
      console.log("# labels by default");
      check("4999: svg", (await show(4999, {})) === "svg");
      check("5000: canvas", (await show(5000, {})) === "svg canvas");
      check('5000, "svg"', (await show(5000, {}, "svg")) === "svg");

      console.log("# labels in a font that loads after they are drawn");
      const url = `${ROOT}/packages/gofish-graphics/src/assets/AndaleMono.ttf`;
      let load = () => {};
      const asked = new Promise<void>((r) => (load = r));
      await page.route("**/*.ttf", async (route) => {
        await asked;
        await route.continue();
      });
      await page.addStyleTag({
        content: `@font-face { font-family: Late; src: url("${url}") }`,
      });
      const late = { font: { size: 14, family: "Late, serif" } };
      await show(700, late, "canvas");
      const before = await probe();
      load();
      await page.waitForFunction(`document.fonts.status === "loaded"`);
      const loaded = await picture(page, "late-font-canvas.png");
      const after = await probe();
      await show(700, late, "svg");
      const wanted = await picture(page, "late-font-svg.png");
      samePicture(wanted, loaded, "late-font", 0.002);
      // A canvas drawn with the font there, which the kinds above check.
      await show(700, late, "canvas");
      const under = await probe();
      const apart = (rows: number[]) =>
        rows.filter((r, i) => r !== under[i]).length;
      check(
        `a pointer finds them in it (${apart(before)} places differ before, ${apart(after)} after)`,
        apart(after) === 0 && apart(before) > 100
      );
    }
  }
  if (only !== undefined) return;

  console.log("# by default");
  const dots = (n: number) =>
    `L.chart(some(${n})).flow(at).mark(L.circle({ r: 2 }))`;
  const line = (n: number) =>
    `L.chart(some(${n}).sort((a, b) => a.t - b.t)).mark(L.line({ x: "t", y: "v" }))`;
  for (const [of, code] of [
    ["dots", dots],
    ["line", line],
  ] as const) {
    await draw(page, code(4999));
    check(`4999 rows of ${of}: svg`, (await layers(page)) === "svg");
    await draw(page, code(5000));
    check(
      `5000 rows of ${of}: canvas`,
      /canvas/.test((await layers(page)) as string)
    );
    await draw(page, code(5000), "svg");
    check(`5000 rows of ${of}, renderer "svg"`, (await layers(page)) === "svg");
  }

  console.log("# resolution");
  // A headless page reports no change of resolution, so the page is given one.
  await page.evaluate(`(() => {
    const heard = new Set();
    window.matchMedia = () => ({
      addEventListener: (_, f) => heard.add(f),
      removeEventListener: (_, f) => heard.delete(f),
    });
    window.__zoom = (ratio) => {
      Object.defineProperty(window, "devicePixelRatio", { value: ratio, configurable: true });
      const all = [...heard];
      heard.clear();
      for (const f of all) f();
      return window.__canvas.width;
    };
  })()`);
  await draw(page, dots(5000));
  await page.evaluate(
    "void (window.__canvas = document.querySelector('#stories-root canvas'))"
  );
  const zoom = (ratio: number) =>
    page.evaluate(`window.__zoom(${ratio})`) as Promise<number>;
  const widths = [await zoom(2), await zoom(3), await zoom(1)];
  check(
    `drawn again as it changes (${widths})`,
    widths.join() === "1000,1500,500"
  );
  await page.evaluate("window.__view.unmount()");
  check("not once unmounted", (await zoom(2)) === widths[2]);
});

if (failures.length > 0) {
  console.error(`\n${failures.length} failed:\n  ${failures.join("\n  ")}`);
  process.exit(1);
}
console.log("\nall passed");
process.exit(0);
