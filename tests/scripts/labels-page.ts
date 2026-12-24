/**
 * The labels `canvas-live.ts` checks, as a page draws them: a mark's labels as
 * one item, painted by the painter of a chart, under the runtime that finds
 * what a pointer is on. This runs in the page.
 */
import type { DisplayList } from "gofish-ir";
import { createRoot } from "solid-js";
import {
  paintLayers,
  type Renderer,
} from "../../packages/gofish-graphics/src/ast/displayList/paintLayers";
import type { KeptFrame } from "../../packages/gofish-graphics/src/ast/keptFrame";
import { InteractionRuntime } from "../../packages/gofish-graphics/src/interaction/runtime";

const TEXTS = ["AVA To", "Lake Erie", "  two   spaces ", "gjpqy 12.5%", "Wye"];

/** `n` labels at random places of a chart of `size`. A third of them is drawn
 *  with a halo when `halos`, and a fifth is turned when `turned`. */
export function labels(
  n: number,
  size: readonly [number, number],
  {
    font = { size: 11, family: "sans-serif" },
    styles = [{ fill: "#222" }],
    halos = false,
    turned = false,
  }: {
    font?: DisplayList.LabelsItem["font"];
    styles?: DisplayList.RowStyle[];
    halos?: boolean;
    turned?: boolean;
  } = {}
): DisplayList.LabelsItem {
  let s = 7;
  const next = () => (s = (s * 16807) % 2147483647) / 2147483647;
  // Chromium keeps the place of a text in 64ths of a pixel, and a canvas in
  // full. A label on a 64th is drawn at the same place by both.
  const place = (length: number) => Math.round(next() * length * 64) / 64;
  const each = (f: (i: number) => number) =>
    Float64Array.from({ length: n }, (_, i) => f(i));
  const halo = {
    fill: "#a03",
    stroke: "white",
    strokeWidth: 3,
    paintOrder: "stroke",
    strokeLinejoin: "round",
  };
  const plain = styles.length;
  return {
    kind: "labels",
    x: each(() => place(size[0])),
    y: each(() => place(size[1])),
    text: Array.from({ length: n }, (_, i) => `${TEXTS[i % 5]} ${i}`),
    ...(turned && {
      rotate: each((i) => (i % 5 === 0 ? next() * 360 - 180 : 0)),
    }),
    font,
    styles: halos ? [...styles, halo] : styles,
    styleOf: Uint32Array.from({ length: n }, (_, i) =>
      halos && i % 3 === 0 ? plain : i % plain
    ),
    rows: Uint32Array.from({ length: n }, (_, i) => 2 * i),
    id: "labels",
    role: "node",
    datum: (row) => ({ row }),
  };
}

/** Paint `items` in `root`, in place of what is there. Gives the row under a
 *  point of the page, -1 for none, and what ends it. */
export function mount(
  root: Element,
  items: DisplayList.PaintItem[],
  size: readonly [number, number],
  renderer?: Renderer
) {
  root.innerHTML = "";
  const host = document.createElement("div");
  host.style.display = "inline-block";
  root.append(host);
  const { painted, dispose } = createRoot((dispose) => ({
    painted: paintLayers(items, { size, interactive: true, renderer }),
    dispose,
  }));
  host.append(painted.root);
  const runtime = new InteractionRuntime();
  let datum: unknown;
  runtime.registerInput({
    specReaders: [],
    events: ["pointermove"],
    needsFrame: true,
    onEvent: (_type, _event, hit) => void (datum = hit?.datum),
  });
  runtime.publishFrame({ items });
  runtime.attachFrame({ painted, retire() {} } as unknown as KeptFrame);
  runtime.attachHost(host);
  return {
    under(clientX: number, clientY: number): number {
      const el = document.elementFromPoint(clientX, clientY);
      el?.dispatchEvent(
        new PointerEvent("pointermove", { clientX, clientY, bubbles: true })
      );
      return (datum as { row: number } | undefined)?.row ?? -1;
    },
    dispose() {
      runtime.dispose();
      dispose();
    },
  };
}
