// Wuthering Tools+ (batch 31, perf-14): the text a list filters by, a moment behind the text in its search box. The first
// letter in /inventory's search redrew the whole list before the box showed it (150 to 190 ms at CPU 4x); the box now
// takes the letter at once and the list follows when typing pauses. Only typing waits: a cleared box, a pasted name or a
// search that comes with a link (a change of more than one letter) counts at once.
import { getCurrentScope, onScopeDispose, readonly, ref, watch, type Ref } from "vue";

export const SETTLE_MS = 120;

export function useSettledText(text: Ref<string>, ms = SETTLE_MS): Readonly<Ref<string>> {
  const settled = ref(text.value);
  let timer: ReturnType<typeof setTimeout> | undefined;
  watch(
    text,
    (now, before) => {
      clearTimeout(timer);
      if (!now || Math.abs(now.length - before.length) > 1) settled.value = now;
      else timer = setTimeout(() => (settled.value = text.value), ms);
    },
    { flush: "sync" },
  );
  if (getCurrentScope()) onScopeDispose(() => clearTimeout(timer));
  return readonly(settled);
}
