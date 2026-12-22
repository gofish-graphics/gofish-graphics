<script setup lang="ts">
/**
 * One taped, tilted picture card of the landing page: the picture of a gallery
 * example, captured at docs-build time, with a handwritten caption if it has
 * one, linking to the example's page in the reader's language. Sizes that
 * differ between the places are set in unified.css by context (.pile / .steps).
 */
import { computed } from "vue";
import GoFishImage from "../../../../../components/GoFishImage.vue";
import { exampleHref, useDocsLang } from "../../docsLang";
import { exampleImagePath } from "../../../storyImages";
import type { LandingCard } from "./landingCards";

const docsLang = useDocsLang();
const props = defineProps<{
  card: LandingCard;
  /** Lift the card on hover. */
  lift?: boolean;
  /** A variant of the linked example, such as the sorted stack. */
  source?: string;
}>();

const href = computed(() => exampleHref(docsLang.value, props.card.id));
// How far the card's bottom edge lifts off the sheet, hinged at its tape
// (landing.css, --gf-lift): 1 to 3.5 degrees, varied per card from its tilt
// and tape angle.
const liftRest = computed(() => {
  const { tilt, tape } = props.card;
  const spread = (Math.abs(tilt) * 1.7 + Math.abs(tape) * 0.9) % 2.5;
  return `${(1 + spread).toFixed(2)}deg`;
});
</script>

<template>
  <!-- The tilted root is the element a layout places; the link fills it. -->
  <div
    class="pic"
    :style="{
      '--tilt': `${card.tilt}deg`,
      '--tape-angle': `${card.tape}deg`,
      '--lift-rest': liftRest,
    }"
  >
    <a :href="href">
      <!-- the card and, behind it on the sheet, its shadow -->
      <span class="mount">
        <span class="shade" aria-hidden="true"></span>
        <span class="card" :class="{ lift }">
          <span class="tape" aria-hidden="true"></span>
          <GoFishImage
            :src="source ?? exampleImagePath(card.id)"
            :alt="card.alt"
            :style="{ aspectRatio: card.aspect }"
            loading="lazy"
          />
        </span>
      </span>
      <span v-if="card.caption" class="cap">{{ card.caption }}</span>
    </a>
  </div>
</template>
