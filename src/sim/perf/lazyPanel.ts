// Wuthering Tools+ — a plus panel loaded on first use (batch 21, perf-08), with a line in its place when its chunk
// cannot be fetched (offline, or a deploy since the page loaded). A stale chunk after a deploy also fires Vite's
// `vite:preloadError`, which perf/chunkReload.ts answers with one reload; this line is what stays when it does not, and
// it waits until that is known. Without a signal the panel is not given up: its line says so and it opens by itself when
// the connection is back, as a page does (perf/pageLoad.ts). A tab that is open already cannot be opened again by hand.
import { defineAsyncComponent, defineComponent, h, ref, type Component, type VNode } from "vue";
import { dressed, ifCalledOff, reloadUnderWay } from "./chunkReload";
import { isOnline } from "./pageLoad";

export const PANEL_LOAD_ERROR = "This panel could not load. Reload the page to try again.";
export const PANEL_OFFLINE = "This panel could not load: you are offline. It opens by itself once you are connected.";

const line = (words: string): VNode => h("p", { class: "wtp-panel-load-error", role: "status", "data-test-panel-load-error": "" }, words);

const LoadError = defineComponent({
  name: "WtpPanelLoadError",
  setup() {
    const said = ref(!reloadUnderWay());
    ifCalledOff(() => (said.value = true));
    return () => (said.value ? line(PANEL_LOAD_ERROR) : null);
  },
});

export function lazyPanel(loader: () => Promise<Component | { default: Component }>): Component {
  const waits = ref(false);
  return defineAsyncComponent({
    loader: () => dressed(loader),
    errorComponent: LoadError,
    delay: 0, // the line of a panel that waits, and nothing while its file is only on the way
    loadingComponent: { name: "WtpPanelWaits", inheritAttrs: false, render: () => (waits.value ? line(PANEL_OFFLINE) : null) },
    onError(_error, again, fail) {
      if (isOnline()) return fail();
      waits.value = true;
      const back = (): void => {
        waits.value = false;
        again();
      };
      window.addEventListener("online", back, { once: true });
    },
  });
}
