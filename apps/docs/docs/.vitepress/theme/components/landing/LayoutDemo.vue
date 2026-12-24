<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from "vue";
import layout from "./hero/layouts.json";
const index = ref(19);
const slider = ref<HTMLInputElement>();
const current = computed(() => layout.frames[index.value]);
const extent = layout.frames.at(-1)!.width - layout.frames[0].width;
const last = layout.frames.length - 1;
let animation = 0;
let target: number | undefined;
let drag: { id: number; x: number; start: number; travel: number } | undefined;
let moved = false;

function stop() {
  cancelAnimationFrame(animation);
  target = undefined;
}
onBeforeUnmount(stop);

function toggle() {
  const start = index.value;
  const end = (target ?? start) > last / 2 ? 0 : last;
  stop();
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    index.value = end;
    return;
  }
  target = end;
  const now = performance.now();
  function tick(time: number) {
    const t = Math.min(1, Math.max(0, (time - now) / 500));
    index.value = Math.round(start + (end - start) * t * t * (3 - 2 * t));
    if (t < 1) animation = requestAnimationFrame(tick);
    else target = undefined;
  }
  animation = requestAnimationFrame(tick);
}

// Measure from the press rather than jumping the thumb on a track click.
function down(e: PointerEvent) {
  if (!e.isPrimary || e.button !== 0) return;
  const surface = e.currentTarget as HTMLElement;
  cancelAnimationFrame(animation);
  moved = false;
  drag = {
    id: e.pointerId,
    x: e.clientX,
    start: index.value,
    travel: (surface.getBoundingClientRect().width * extent) / 270,
  };
  slider.value?.focus({ preventScroll: true });
  surface.setPointerCapture(e.pointerId);
}
function move(e: PointerEvent) {
  if (!drag || drag.id !== e.pointerId) return;
  const dx = e.clientX - drag.x;
  if (!moved && Math.abs(dx) < 4) return;
  moved = true;
  target = undefined;
  index.value = Math.max(
    0,
    Math.min(last, Math.round(drag.start + (dx * last) / drag.travel))
  );
}
function finish(e: PointerEvent) {
  if (drag?.id !== e.pointerId) return;
  drag = undefined;
  if (e.type === "pointercancel") stop();
}
function click(e: MouseEvent) {
  if (!moved || !e.detail) toggle();
  moved = false;
}
</script>
<template>
  <div
    class="sketch resize-demo"
    title="Click to switch widths or drag to resize"
    @pointerdown.prevent="down"
    @pointermove="move"
    @pointerup="finish"
    @pointercancel="finish"
    @lostpointercapture="finish"
    @click="click"
  >
    <span
      class="handle demo-grip"
      aria-hidden="true"
      :style="{ left: ((current.width + 6) / 270) * 100 + '%' }"
    >
      <svg viewBox="0 0 30 24">
        <path
          d="M4 12H26M10 6L4 12 10 18M20 6L26 12 20 18"
          stroke="white"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2.5"
          fill="none"
        />
      </svg>
    </span>
    <svg viewBox="0 0 270 104" aria-hidden="true">
      <rect
        x="4"
        y="6"
        width="231"
        height="92"
        fill="none"
        stroke="#a29885"
        stroke-dasharray="4 4"
        rx="5"
      />
      <g transform="translate(8 10)">
        <rect
          x="-4"
          y="-4"
          :width="current.width + 8"
          height="92"
          rx="5"
          fill="#fffaf0"
          stroke="#493e34"
          stroke-width="1.6"
        />
        <g v-for="([x, y, w, h], i) in current.tiles" :key="layout.labels[i]">
          <rect
            :x="x"
            :y="y"
            :width="w"
            :height="h"
            :fill="layout.palette[i]"
            stroke="#fffaf0"
            stroke-width="2"
          />
          <text
            :x="x + w / 2"
            :y="y + h / 2"
            text-anchor="middle"
            dy=".34em"
            :transform="
              w < 32 ? `rotate(-90 ${x + w / 2} ${y + h / 2})` : undefined
            "
            :font-size="Math.min(14, w < 32 ? w * 0.68 : w * 0.38)"
            font-weight="600"
            :fill="layout.labelColors[i]"
          >
            {{ layout.labels[i] }}
          </text>
        </g>
      </g>
    </svg>
    <input
      ref="slider"
      v-model.number="index"
      type="range"
      min="0"
      :max="last"
      aria-label="Resize the treemap while keeping each tile’s share of the area"
      :aria-valuetext="current.width + ' pixels wide'"
      @input="stop"
      @keydown.space.prevent="toggle"
      @keydown.enter.prevent="toggle"
    />
  </div>
</template>
<style scoped>
.resize-demo {
  position: relative;
  cursor: ew-resize;
  touch-action: pan-y;
}
.resize-demo > svg {
  position: relative;
  display: block;
  width: 100%;
  overflow: visible;
  user-select: none;
}
.resize-demo input {
  position: absolute;
  inset: 0;
  width: 100%;
  opacity: 0;
  pointer-events: none;
  margin: 0;
  height: 100%;
  appearance: none;
}
.resize-demo:has(input:focus-visible) .handle {
  outline: 2px solid #352919;
  outline-offset: 2px;
}
</style>
