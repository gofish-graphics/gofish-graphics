<script setup lang="ts">
import { ref, watch, onMounted, onBeforeUnmount } from "vue";
import frames from "./hero/countries.json";

const names = ["Chart", "Map", "Diagram"];
const notes = [
  "Compare population estimates for 2023.",
  "Find the same five countries on a Mercator map.",
  "Lines show shared borders. Circle area shows population.",
];
const view = ref(0);
const playing = ref(false);
const visible = ref(false);
const figure = ref<HTMLElement>();
let observer: IntersectionObserver;
let motion: MediaQueryList;
function preference() {
  playing.value = !motion.matches;
}
function visibility() {
  visible.value = !document.hidden && onscreen;
}
let onscreen = false;
onMounted(() => {
  motion = matchMedia("(prefers-reduced-motion: reduce)");
  preference();
  motion.addEventListener("change", preference);
  observer = new IntersectionObserver(([entry]) => {
    onscreen = entry.isIntersecting;
    visibility();
  });
  observer.observe(figure.value!);
  document.addEventListener("visibilitychange", visibility);
});
onBeforeUnmount(() => {
  observer.disconnect();
  motion.removeEventListener("change", preference);
  document.removeEventListener("visibilitychange", visibility);
});
watch([playing, visible], ([play, inView], _, cleanup) => {
  if (!play || !inView) return;
  const timer = setInterval(() => (view.value = (view.value + 1) % 3), 3100);
  cleanup(() => clearInterval(timer));
});
</script>

<template>
  <figure
    ref="figure"
    class="pic demo-figure"
    style="--tilt: 1deg; --lift-rest: 1deg; --drop-delay: 180ms"
  >
    <div class="mount">
      <span class="shade" aria-hidden="true"></span>
      <div class="card">
        <span class="tape" aria-hidden="true"></span>
        <svg
          class="demo-frame"
          viewBox="0 0 560 345"
          role="img"
          :aria-label="
            notes[view] + ' ' + frames[0].marks.map((m) => m.name).join(', ')
          "
        >
          <g
            v-for="(frame, i) in frames"
            :key="i"
            class="scene"
            :class="{ shown: view === i }"
            v-html="frame.background"
          />
          <g
            v-for="(m, i) in frames[view].marks"
            :key="m.name"
            :style="{ '--delay': i * 40 + 'ms' }"
          >
            <rect
              class="body"
              :fill="frames[0].marks[i].fill"
              :stroke="view === 1 ? 'white' : 'none'"
              stroke-width="2"
              :style="{
                x: m.x + 'px',
                y: m.y + 'px',
                width: m.w + 'px',
                height: m.h + 'px',
                rx: (view ? m.w / 2 : 3) + 'px',
              }"
            />
            <text
              class="name"
              text-anchor="middle"
              :style="{ transform: `translate(${m.tx}px,${m.ty}px)` }"
            >
              {{ m.name }}
            </text>
          </g>
        </svg>
        <div class="controls">
          <button
            v-for="(name, i) in names"
            :key="name"
            :aria-pressed="view === i"
            @click="
              playing = false;
              view = i;
            "
          >
            {{ name }}
          </button>
          <button
            class="play"
            :aria-label="playing ? 'Pause animation' : 'Play animation'"
            @click="playing = !playing"
          >
            {{ playing ? "Ⅱ" : "▶" }}
          </button>
        </div>
        <div class="frame-note">{{ notes[view] }}</div>
      </div>
    </div>
  </figure>
</template>
<style scoped>
.demo-figure {
  min-width: 0;
  margin: 0;
}
.demo-frame {
  display: block;
  width: 100%;
  height: auto;
}
.scene {
  opacity: 0;
  transition: opacity 0.25s;
}
.shown {
  opacity: 1;
  transition: opacity 0.3s 0.54s;
}
.body,
.name {
  transition: all 0.72s cubic-bezier(0.65, 0, 0.22, 1) var(--delay);
}
.name {
  font: 18px system-ui;
  fill: #362d29;
  paint-order: stroke;
  stroke: #fffefa;
  stroke-width: 4px;
}
.controls {
  display: flex;
  gap: 5px;
  justify-content: center;
  margin-top: 6px;
}
.controls button {
  font-size: 14px;
  padding: 6px 11px;
  border-radius: 5px;
  border: 1px solid var(--line);
}
.controls button[aria-pressed="true"] {
  background: var(--accent-deep);
  color: white;
}
.controls .play {
  border: none;
  width: 36px;
}
.frame-note {
  margin: 10px auto 0;
  text-align: center;
  font:
    17px/1.35 "Architects Daughter",
    cursive;
  color: var(--graphite);
  min-height: 46px;
  text-wrap: balance;
}
@media (max-width: 480px) {
  .controls button {
    padding: 5px 7px;
    font-size: 13px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .demo-frame * {
    transition: none;
  }
}
</style>
