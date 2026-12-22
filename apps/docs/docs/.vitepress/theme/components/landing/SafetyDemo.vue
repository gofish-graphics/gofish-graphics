<script setup lang="ts">
import { ref } from "vue";
import safety from "./hero/safety.json";
const [stacked, grouped] = safety;
const fix = "Group the morning and afternoon temperatures side by side";
const reason =
  "Compare 12°C and 24°C on the same baseline. Their sum is not a temperature reading.";
const repaired = ref(false);
</script>
<template>
  <div class="sketch repairs">
    <button
      type="button"
      :aria-label="fix"
      :aria-pressed="repaired"
      :title="repaired ? reason + ' Click to undo.' : fix"
      @click="repaired = !repaired"
    >
      <svg viewBox="0 0 270 104" aria-hidden="true">
        <g class="change" :class="{ hiddenState: repaired }" v-html="stacked" />
        <g
          class="change"
          :class="{ hiddenState: !repaired }"
          v-html="grouped"
        />
      </svg>
      <span class="action demo-grip" aria-hidden="true">
        <svg viewBox="2 2 16 16">
          <path
            v-if="repaired"
            d="m8 5-3 3 3 3 M5 8h6a3.5 3.5 0 0 1 0 7H8"
            stroke="white"
            fill="none"
            stroke-width="1.6"
            stroke-linecap="round"
          />
          <path
            v-else
            d="M14.5 6.5a4 4 0 0 1-5 5L6 15a1.45 1.45 0 0 1-2-2l3.6-3.6a4 4 0 0 1 5-5L10 7l2 2Z"
            fill="white"
          />
        </svg>
      </span>
      <span class="visually-hidden" aria-live="polite">{{
        repaired ? reason : ""
      }}</span>
    </button>
  </div>
</template>
<style scoped>
.repairs button {
  display: block;
  position: relative;
  width: 100%;
  cursor: pointer;
}
.repairs svg {
  display: block;
  width: 100%;
}
.change {
  transition:
    opacity 0.28s,
    transform 0.32s;
  transform-box: fill-box;
  transform-origin: center;
}
.hiddenState {
  opacity: 0;
  transform: scale(0.8);
}
.repairs .action {
  right: 10%;
  padding: 0 2%;
  border-radius: 7px;
  transition: transform 0.2s;
}
.repairs button:active .action {
  transform: translateY(2px);
}
.repairs button:focus-visible .action {
  outline: 2px solid #352919;
  outline-offset: 2px;
}
</style>
