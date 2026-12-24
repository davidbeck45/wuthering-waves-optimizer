// Wuthering Tools+ — the calculator's stat chips before the first figures are in (batch 36, last/guard3.md and last/calc4.md).
//
// A calculator that opens knows neither the kit nor the weapon yet, and its chips read "ATK 450" beside the resonator's
// name; when the resonator's file does not come (perf/PageLoadError.vue) that stood there for good. Until the figures of
// this calculator have stood once, the chips say "–", as the headline beside them does (heroSettling.ts). After that a
// switch to another resonator shows the new figures the moment they are there, as ever: held back with the headline they
// came half a second later.
import { ref, watch, type Ref } from "vue";

/** `loading`: the headline is still on its way. True from the first time it is not. */
export function useFiguresStood(loading: () => boolean): Ref<boolean> {
  const stood = ref(false);
  watch(loading, (on) => (stood.value ||= !on), { immediate: true, flush: "sync" });
  return stood;
}
