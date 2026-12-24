// Wuthering Tools+: whether Ryan's bottom bar on a phone is slid away, so the live line can drop with it. The shared
// class for that (`wt-plus-bar`, phone.css § 16) hangs on `html:has(.nav-bottom-bar--tucked)`: from the first element
// with the class on, the browser asks that question again for every element the calculator redraws, and its own answer
// to an edit came a fifth of a second later on a slow phone (batch 36, second check). This watches one attribute.
import { onBeforeUnmount, shallowRef, watch, type Ref } from "vue";

/** True while a bar in `target` stands over a bottom bar that is slid away. */
export function useNavTucked(target: Ref<HTMLElement | null>): Ref<boolean> {
  const tucked = shallowRef(false);
  let observer: MutationObserver | null = null;
  const stop = (): void => {
    observer?.disconnect();
    observer = null;
  };
  watch(
    target,
    (el) => {
      stop();
      const nav = el && document.querySelector(".nav-bottom-bar");
      const read = (): void => void (tucked.value = !!nav && nav.classList.contains("nav-bottom-bar--tucked"));
      read();
      if (!nav) return;
      observer = new MutationObserver(read);
      observer.observe(nav, { attributes: true, attributeFilter: ["class"] });
    },
    { immediate: true, flush: "post" },
  );
  onBeforeUnmount(stop);
  return tucked;
}
