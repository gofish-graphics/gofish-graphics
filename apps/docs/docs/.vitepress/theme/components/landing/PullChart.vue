<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref } from "vue";
import diagram from "./hero/composition.svg?raw";
const open = ref(false);
const drag = ref<number | null>(null);
const progress = ref(0);
const previous = ref(false);
const travel = ref(115);
let frame = 0;
let narrow: MediaQueryList;
function resize() {
  travel.value = narrow.matches ? 105 : 115;
}
onMounted(() => {
  previous.value =
    new URLSearchParams(location.search).get("zipper") === "smooth";
  narrow = window.matchMedia("(max-width: 330px)");
  resize();
  narrow.addEventListener("change", resize);
});
onBeforeUnmount(() => {
  cancelAnimationFrame(frame);
  narrow.removeEventListener("change", resize);
});

// Cards and teeth use the same progress, whether dragged or toggled.
function settle(fullDurationMs: number) {
  cancelAnimationFrame(frame);
  const start = progress.value;
  const end = Number(open.value);
  const duration = fullDurationMs * Math.abs(end - start);
  if (!duration || matchMedia("(prefers-reduced-motion: reduce)").matches) {
    progress.value = end;
    return;
  }
  const now = performance.now();
  function tick(time: number) {
    const t = Math.min(1, Math.max(0, (time - now) / duration));
    progress.value = start + (end - start) * t;
    if (t < 1) frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);
}
function ease(t: number) {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
}
const fan = computed(() => ease((progress.value - 0.17) / 0.4));
const axis = computed(() => -28 - 20 * ease(progress.value / 0.29));
const slider = computed(() => 131 + travel.value * progress.value);

// Trace the tilted, 50 × 62 sheets in the chart's own coordinates.
// While they overlap, softly limit the two rails to the center seam.
function rail(side: number) {
  const f = fan.value;
  const angle = (f * Math.PI) / 90;
  const slope = side * Math.tan(angle);
  const cx = (side < 0 ? 68 + 80 * f : 114 + 40 * f) + 31 * Math.sin(angle);
  const cy = 51 + (side < 0 ? -41.55 : 35.29) * f - side * 31 * Math.cos(angle);
  const middle = 52 - 4 * f;
  function edge(dx: number) {
    const d = side * (cy + slope * dx - middle) - 2.5;
    return middle + side * (2.5 + (d + Math.hypot(d, 1.4)) / 2);
  }
  const x0 = 75 + axis.value,
    end = slider.value + 5;
  const left = cx - 21,
    right = cx + 21;
  const y1 = edge(-21),
    y2 = edge(21);
  const lead = (left - x0) / 3,
    tail = (end - right) / 3;
  const tangent = (y2 - y1) / 42;
  const y0 = middle + side * (3 + f * 5);
  return [
    `M${x0} ${y0}`,
    `C${x0 + lead} ${y0} ${left - lead} ${y1 - lead * tangent} ${left} ${y1}`,
    `L${right} ${y2}`,
    `C${right + tail} ${y2 + tail * tangent} ${end - 6} ${52 + side * 5} ${end} ${52 + side * 1.5}`,
  ].join(" ");
}
const rails = computed(() =>
  [-1, 1].map((side) => ({ side, path: rail(side) }))
);

let gesture:
  | { id: number; start: number; initial: number; travel: number }
  | undefined;
let moved = false;
function down(e: PointerEvent) {
  if (!e.isPrimary || e.button !== 0) return;
  const button = e.currentTarget as HTMLButtonElement;
  cancelAnimationFrame(frame);
  moved = false;
  gesture = {
    id: e.pointerId,
    start: e.clientX,
    initial: progress.value,
    travel: (button.getBoundingClientRect().width * travel.value) / 270,
  };
  button.setPointerCapture(e.pointerId);
}
function move(e: PointerEvent) {
  if (!gesture || e.pointerId !== gesture.id) return;
  const dx = e.clientX - gesture.start;
  if (!moved && Math.abs(dx) < 4) return;
  moved = true;
  progress.value = drag.value = Math.min(
    1,
    Math.max(0, gesture.initial + dx / gesture.travel)
  );
}
function finish(e: PointerEvent) {
  if (!gesture || e.pointerId !== gesture.id) return;
  if (e.type === "pointerup" && drag.value !== null)
    open.value = drag.value >= 0.5;
  gesture = undefined;
  drag.value = null;
  settle(880);
}
function toggle(e: MouseEvent) {
  if (!moved || e.detail === 0) {
    open.value = !open.value;
    settle(500);
  }
  moved = false;
}
</script>
<template>
  <button
    type="button"
    class="sketch pull-chart"
    :class="{ dragging: drag !== null }"
    :aria-pressed="open"
    aria-label="Unzip the chart into axes, group spacing, bar spacing and individual bars"
    :style="{
      '--pull': progress,
      '--fan': fan,
      '--axes-x': axis,
      '--slider': (slider / 270) * 100 + '%',
    }"
    @pointerdown="down"
    @pointermove="move"
    @pointerup="finish"
    @pointercancel="finish"
    @lostpointercapture="finish"
    @click="toggle"
  >
    <svg
      v-if="!previous"
      class="edge-rails"
      viewBox="0 0 270 104"
      aria-hidden="true"
      fill="none"
    >
      <g v-for="{ side, path } in rails" :key="side">
        <path :d="path" />
        <path
          class="teeth"
          :d="path"
          :transform="`translate(0,${-side * 1.5})`"
        />
      </g>
    </svg>
    <span v-else class="zipper-rails" aria-hidden="true">
      <svg viewBox="0 0 220 20" preserveAspectRatio="none" fill="none">
        <path d="M0 3 Q80 3 148 1 T220 10" />
        <path d="M0 5 Q80 5 148 3 T220 12" class="teeth" />
        <path d="M0 16 Q80 16 148 18 T220 14" />
        <path d="M0 14 Q80 14 148 16 T220 12" class="teeth" />
      </svg>
    </span>
    <span class="grip" aria-hidden="true">
      <svg viewBox="0 0 46 36">
        <path
          d="M1 10Q1 7 5 8L17 12Q20 13 20 18T17 24L5 28Q1 29 1 26Z"
          fill="#25845b"
          stroke="#15593e"
        />
        <path
          d="M12 14L38 9Q44 8 44 14V22Q44 28 38 27L12 22Z M30 15H39V21H30Z"
          fill="#36a273"
          stroke="#15593e"
          fill-rule="evenodd"
        />
        <path
          d="M7 18H16"
          stroke="#e0f5db"
          stroke-width="4"
          stroke-linecap="round"
        />
      </svg>
    </span>
    <span class="drawing" aria-hidden="true" v-html="diagram"></span>
  </button>
</template>
<style scoped>
.pull-chart {
  position: relative;
  touch-action: pan-y;
  cursor: grab;
  user-select: none;
}
.pull-chart.dragging {
  cursor: grabbing;
}
.drawing {
  pointer-events: none;
  position: relative;
  display: block;
}
.drawing :deep(svg) {
  overflow: visible;
  display: block;
  width: 100%;
  height: auto;
}
/* Overlap adjacent easing windows so the bars start moving right
   before the groups finish fanning out, rounding the bend. */
.pull-chart {
  --origin-x: -28;
  --a: clamp(0, var(--pull) / 0.29, 1);

  --c: clamp(0, (var(--pull) - 0.4) / 0.43, 1);
  --d: clamp(0, (var(--pull) - 0.69) / 0.31, 1);
  --separate: calc(var(--a) * var(--a) * (3 - 2 * var(--a)));

  --peel: calc(var(--c) * var(--c) * (3 - 2 * var(--c)));
  --bars: calc(var(--d) * var(--d) * (3 - 2 * var(--d)));
}
.drawing :deep(.axes) {
  transform: translateX(calc(var(--axes-x) * 1px));
}
.drawing :deep(.outer),
.drawing :deep(.names) {
  transform: translateX(calc(var(--origin-x) * 1px));
}
.drawing :deep(.inner),
.drawing :deep(.front) {
  transform: translate(
      calc(
        var(--origin-x) * 1px * (1 - var(--fan)) + (var(--dx) + 4px) *
          var(--fan) + var(--lift, 0px) * var(--peel)
      ),
      calc((var(--dy) * 1.13 - 2px) * var(--fan))
    )
    rotate(calc(var(--tilt) * var(--fan)));
}
.drawing :deep(.outer) {
  opacity: var(--separate);
}
.drawing :deep(.inner) {
  opacity: var(--fan);
}
.drawing :deep(.front) {
  --lift: 51px;
}
.drawing :deep(.individual) {
  transform-box: fill-box;
  transform-origin: center;
  transform: translate(
      calc(var(--spread) * var(--bars)),
      calc(var(--stagger) * var(--bars))
    )
    rotate(calc(var(--twist) * var(--bars)));
}
.drawing :deep(rect[rx="4"]) {
  fill-opacity: calc(1 - 0.23 * var(--separate));
  stroke: #867458;
  filter: drop-shadow(1px 2px 2px rgb(55 35 15 / calc(0.17 * var(--separate))));
}
.drawing :deep(rect[rx="2"]) {
  fill-opacity: 0.4;
  stroke-width: 0.85;
  stroke-dasharray: 3 2;
}
.grip {
  position: absolute;
  top: 32.69%;
  left: var(--slider);
  width: 17%;
  filter: drop-shadow(1px 2px 1px #402e1940);
}
/* Each rail is a continuous curve, ending just inside the slider.
   Its facing edge follows the fan while the teeth keep their pitch. */
.zipper-rails {
  position: absolute;
  pointer-events: none;
  left: calc((75 + var(--axes-x)) * 100% / 270);
  right: calc(98% - var(--slider));
  top: calc((46 - 6 * var(--fan)) * 100% / 104);
  height: calc((10 + 10 * var(--fan)) * 100% / 104);
}
.zipper-rails svg {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
}
.edge-rails {
  position: absolute;
  inset: 0;
  width: 100%;
  overflow: visible;
  pointer-events: none;
}
.edge-rails path,
.zipper-rails path {
  stroke: #347658;
  vector-effect: non-scaling-stroke;
}
.edge-rails .teeth,
.zipper-rails .teeth {
  stroke-width: 2.5;
  stroke-dasharray: 2.5 2;
}
.grip svg {
  position: relative;
  display: block;
  width: 100%;
  overflow: visible;
}
.pull-chart:hover .grip {
  filter: brightness(1.1) drop-shadow(1px 2px 1px #402e1940);
}
</style>
