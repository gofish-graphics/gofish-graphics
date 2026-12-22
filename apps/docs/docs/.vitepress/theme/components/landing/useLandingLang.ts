import { computed, onMounted, ref } from "vue";
import { DEFAULT_LANG, docsLang } from "../../docsLang";

// Match the prerendered links and code during hydration, then follow the
// saved preference and the language switcher.
export function useLandingLang() {
  const mounted = ref(false);
  onMounted(() => (mounted.value = true));
  return computed(() => (mounted.value ? docsLang.value : DEFAULT_LANG));
}
