import { computed, onMounted, ref } from "vue";
import { useRoute, withBase } from "vitepress";

// Shared documentation-language state. The source of truth is the
// `<html data-docs-lang>` attribute, set before first paint by the inline
// script in config.mts — so the toggle and hero render correctly with no
// flash. This module keeps a reactive mirror of that attribute and persists
// explicit choices.
export type DocsLang = "js" | "python";

// The language a route falls back to when it is neither under /js/ nor /python/
// and the reader has expressed no saved preference. The pre-paint inline script
// in config.mts hardcodes this same literal (it can't import this module) — keep
// the two in sync.
export const DEFAULT_LANG: DocsLang = "js";

const STORAGE_KEY = "gofish-docs-lang";
const ATTR = "data-docs-lang";

function fromAttr(): DocsLang {
  if (typeof document !== "undefined") {
    const v = document.documentElement.getAttribute(ATTR);
    if (v === "js" || v === "python") return v;
  }
  return DEFAULT_LANG;
}

const docsLang = ref<DocsLang>(fromAttr());

function preference(): DocsLang | null {
  if (typeof localStorage === "undefined") return null;
  const v = localStorage.getItem(STORAGE_KEY);
  return v === "js" || v === "python" ? v : null;
}

// The language of the section a route is in, if it is in one.
function sectionLang(path: string): DocsLang | null {
  if (path.startsWith("/python/") || path === "/python") return "python";
  if (path.startsWith("/js/") || path === "/js") return "js";
  return null;
}

// Effective language for a route: a `/js/` or `/python/` section wins; the
// home page (and anything else) falls back to the saved preference.
export function effectiveLang(path: string): DocsLang {
  return sectionLang(path) ?? preference() ?? DEFAULT_LANG;
}

// The language for a component to render. The prerendered HTML cannot know the
// saved preference, and Vue does not repair attributes that differ from it
// during hydration, so render what the route alone implies until mounted, then
// follow the preference and the language switcher.
export function useDocsLang() {
  const route = useRoute();
  const mounted = ref(false);
  onMounted(() => (mounted.value = true));
  return computed(() =>
    mounted.value ? docsLang.value : (sectionLang(route.path) ?? DEFAULT_LANG)
  );
}

function writeAttr(lang: DocsLang): void {
  if (typeof document !== "undefined") {
    document.documentElement.setAttribute(ATTR, lang);
  }
}

// Keep the mirror + the <html> attribute in step with the current route.
export function syncDocsLang(path: string): void {
  const l = effectiveLang(path);
  docsLang.value = l;
  writeAttr(l);
}

// Persist an explicit choice made via the language toggle.
export function setDocsLang(lang: DocsLang): void {
  docsLang.value = lang;
  writeAttr(lang);
  if (typeof localStorage !== "undefined") {
    localStorage.setItem(STORAGE_KEY, lang);
  }
}

// Links into a language's examples. Through `withBase`: VitePress adds the
// site base only to markdown links and its own components (VPLink, VPButton),
// not to a plain `<a href>` or `router.go()`.
export function examplesHref(lang: DocsLang): string {
  return withBase(`/${lang}/examples/`);
}
export function exampleHref(lang: DocsLang, id: string): string {
  return withBase(`/${lang}/examples/${id}`);
}
