<script setup lang="ts">
import { h, computed, ref, onMounted, onBeforeUnmount, watch } from "vue";
import { withBase } from "vitepress";
import { useLandingLang } from "./useLandingLang";
import { examplesHref } from "../../docsLang";
import { HERO, MIGRATION, SPECTRUM } from "./landingCards";
import { changes } from "./sequence";
import PictureCard from "./PictureCard.vue";
import HeroDemo from "./HeroDemo.vue";
import PullChart from "./PullChart.vue";
import LayoutDemo from "./LayoutDemo.vue";
import SafetyDemo from "./SafetyDemo.vue";
import sorted from "./hero/sorted.svg";
import "./landing.css";
import "./unified.css";

const docsLang = useLandingLang();
const GFONTS_ID = "gofish-landing-fonts";
const GFONTS_HREF =
  "https://fonts.googleapis.com/css2?family=Architects+Daughter&family=Fraunces:ital,opsz,wght@0,9..144,400..900;1,9..144,400..700&family=Spline+Sans+Mono:wght@400;500&family=Spline+Sans:wght@400;500;600&display=swap";

function injectFonts(): void {
  if (document.getElementById(GFONTS_ID)) return;
  // The site-wide preconnects to fonts.googleapis.com / fonts.gstatic.com are
  // already emitted by config.mts; we only need the stylesheet link here.
  const sheet = document.createElement("link");
  sheet.id = GFONTS_ID;
  sheet.rel = "stylesheet";
  sheet.href = GFONTS_HREF;
  document.head.append(sheet);
}

// Reuse the original landing page's syntax colors. Each run is already
// bounded by the edit, so punctuation outside an edit stays unhighlighted.
function CodeRun({ run }: { run: string }) {
  const added = run.startsWith("+");
  const source = added ? run.slice(1) : run;
  const tokens = source.split(/("[^"]*"|\b\d+(?:\.\d+)?|\b\w+(?=[(:=]))/g);
  const children = tokens.map((token, i) => {
    if (i % 2 === 0) return token;
    const kind = token.startsWith('"')
      ? "str"
      : /^\d/.test(token)
        ? "num"
        : tokens[i + 1].startsWith("(")
          ? "kw"
          : "field";
    return h("span", { class: "tok-" + kind }, token);
  });
  return added ? h("ins", children) : children;
}

const steps = [
  [
    "1. Compare lakes",
    "Spread the lakes across the page. Each bar shows the total number of fish caught in one lake.",
  ],
  [
    "2. Split each bar by species",
    "Color each species and sort the segments by count within each lake. The largest sits on top.",
  ],
  [
    "3. Connect matching species",
    "Widen the gaps and connect each species across lakes. Ribbons cross where two species change rank.",
  ],
  ["4. Wrap the ribbons around a circle", "Add a clock coordinate transform."],
];
const solar = ref(false);

const page = ref<HTMLElement>();
const python = computed(() => docsLang.value === "python");
const installation = computed(() =>
  python.value
    ? "pip install --pre gofish-graphics"
    : "npm install gofish-graphics@nightly"
);
const language = computed(() => (python.value ? "Python" : "JavaScript"));
const guide = computed(() => withBase("/" + docsLang.value + "/get-started"));
const galleryUrl = computed(
  () => `https://gofish.graphics/${docsLang.value}/examples/`
);
const prompt = computed(
  () =>
    `Use GoFish for ${language.value} to visualize a key concept or dataset in my project. Choose a layout and coordinate system that fit what you’re showing. Use GoFish’s composition and layout operators to arrange the graphic, avoiding manually calculated positions and sizes. Use at least one annotation, pattern, or effect to highlight a key detail. Explore the gallery for ideas.`
);
const copied = ref(-1);
let timeout: ReturnType<typeof setTimeout>;
async function copy(index: number, event: MouseEvent) {
  const el = (event.currentTarget as HTMLElement).previousElementSibling!;
  try {
    await navigator.clipboard.writeText(
      index ? `${prompt.value}\n${galleryUrl.value}` : installation.value
    );
    copied.value = index;
    clearTimeout(timeout);
    timeout = setTimeout(() => (copied.value = -1), 1800);
  } catch {
    const selection = window.getSelection();
    selection?.selectAllChildren(el);
  }
}
watch(docsLang, () => (copied.value = -1));
// A mix of tall, wide and square cards in each loose stack.
const byId = new Map([...HERO, MIGRATION].map((card) => [card.id, card]));
const piles = [
  ["flower-chart", "croissant", "chartaccent-sub-saharan-africa"],
  ["bottle-fill-chart", "bubble-treemap"],
  ["pulley-diagram", "bird-migration-a-static", "python-tutor-memory-diagram"],
].map((ids) => ids.map((id) => byId.get(id)!));
let reveal: IntersectionObserver;
onMounted(() => {
  document.documentElement.classList.add("landing-page", "unified-page");
  solar.value = new URLSearchParams(location.search).get("demo") === "planets";
  injectFonts();
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    reveal = new IntersectionObserver(
      (entries) => {
        let count = 0;
        for (const e of entries)
          if (e.isIntersecting) {
            const card = e.target as HTMLElement;
            card.style.setProperty("--drop-delay", count++ * 75 + "ms");
            card.classList.remove("waiting");
            reveal.unobserve(card);
          }
      },
      { rootMargin: "0px 0px -4% 0px" }
    );
    page.value?.querySelectorAll(".pic:not(.demo-figure)").forEach((card) => {
      card.classList.add("waiting");
      reveal.observe(card);
    });
  }
});
onBeforeUnmount(() => {
  document.documentElement.classList.remove("landing-page", "unified-page");
  reveal?.disconnect();
  clearTimeout(timeout);
});
</script>
<template>
  <div ref="page" class="landing unified">
    <div class="sheet">
      <section class="intro">
        <div>
          <div class="hero-brand">
            <img
              :src="withBase('/gofish-logo.png')"
              alt=""
              width="76"
              height="60"
            />
            GoFish
          </div>
          <h1>A unified language for charts, maps, and diagrams.</h1>
          <p>
            GoFish is a simple yet powerful language for designing
            visualizations. It's built on a core set of ideas that apply to all
            kinds of graphics and will change the way you think about
            visualization design.
          </p>

          <div class="actions">
            <a class="btn btn-primary" href="#get-started">Get started ↓</a
            ><a class="btn btn-secondary" :href="examplesHref(docsLang)"
              >Example Gallery</a
            >
          </div>
        </div>
        <HeroDemo :solar="solar" />
      </section>
      <section class="sampler" aria-labelledby="examples">
        <header>
          <h2 id="examples">A few things you can make with GoFish</h2>
        </header>
        <div class="piles">
          <div v-for="(pile, i) in piles" :key="i" class="pile">
            <PictureCard
              v-for="card in pile"
              :key="card.id"
              :card="card"
              lift
            />
          </div>
        </div>
        <a class="btn btn-primary" :href="examplesHref(docsLang)"
          >See more examples →</a
        >
      </section>

      <section class="columns" aria-labelledby="why">
        <h2 id="why">A new way to think about visualization</h2>
        <div>
          <PullChart />
          <h3>Recursive composition</h3>
          <p>
            Create reusable components to make glyphs, annotations, and custom
            chart types. Compose them like UI components. A chart you built for
            a dashboard can become a marker on a map.
          </p>
        </div>
        <div>
          <LayoutDemo />
          <h3>Declarative layout</h3>
          <p>
            Describe how the pieces fit together and let GoFish calculate their
            positions. The same layout rules adapt to different screen sizes and
            work in polar space and geographic projections.
          </p>
        </div>
        <div>
          <SafetyDemo />
          <h3>Type safety</h3>
          <p>
            It’s 12°C in the morning and 24°C in the afternoon. That doesn’t
            make it 36°C. GoFish helps catch mistakes like stacking temperatures
            in a bar chart.
          </p>
        </div>
      </section>
      <section class="walkthrough">
        <h2>A little code goes a long way</h2>
        <p>
          Start with a bar chart. Stack the bars by species, connect the
          segments with ribbons, then wrap the chart around a circle. Each step
          adds a little to the code you already have.
        </p>
        <div class="steps">
          <article v-for="(card, i) in SPECTRUM" :key="card.id">
            <PictureCard
              :card="{ ...card, caption: undefined }"
              :source="i === 1 ? sorted : undefined"
              lift
            />
            <h3>{{ steps[i][0] }}</h3>
            <p>{{ steps[i][1] }}</p>
            <pre
              :aria-label="language + ' step ' + (i + 1)"
            ><code><span class="line" v-for="(line,j) in changes[python?1:0][i]" :key="j"><CodeRun v-for="(run,k) in line" :key="k" :run="run" />{{'\n'}}</span></code></pre>
          </article>
        </div>
      </section>
      <section id="get-started">
        <header class="quickstart-heading">
          <h2>Get started</h2>
          <a class="guide" :href="guide">Read the {{ language }} guide →</a>
        </header>
        <div class="quickstart">
          <div v-for="(content, i) in [installation, prompt]" :key="i">
            <h3>{{ i ? "2. Ask your coding agent" : "1. Install GoFish" }}</h3>
            <pre
              :class="{ install: i === 0 }"
            ><code>{{ content }}<template v-if="i">{{ '\n' }}<a :href="galleryUrl">{{ galleryUrl }}</a></template></code></pre>
            <button aria-live="polite" @click="copy(i, $event)">
              <svg
                aria-hidden="true"
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                stroke-width="1.5"
              >
                <rect x="5" y="5" width="9" height="10" rx="1.5" />
                <path
                  d="M10 3V2a1 1 0 0 0-1-1H2a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h1"
                />
              </svg>
              {{
                copied === i ? "Copied!" : i ? "Copy prompt" : "Copy command"
              }}
            </button>
          </div>
        </div>
        <div class="band-foot">
          <span>made with</span
          ><img
            class="foot-logo"
            :src="withBase('/gofish-logo.png')"
            alt="GoFish"
            width="43"
            height="34"
          /><span>in Somerville, Massachusetts</span>
        </div>
      </section>
    </div>
  </div>
</template>
