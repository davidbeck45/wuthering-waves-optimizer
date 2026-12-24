// Wuthering Tools+ — a plus panel loaded on first use (batch 21, perf-08), with a line in its place when its chunk
// cannot be fetched (offline, or a deploy since the page loaded). A stale chunk after a deploy also fires Vite's
// `vite:preloadError`, which perf/chunkReload.ts answers with one reload; this line is what stays when it does not, and
// it waits until that is known.
import { defineAsyncComponent, defineComponent, h, ref, type Component } from "vue";
import { dressed, ifCalledOff, reloadUnderWay } from "./chunkReload";

export const PANEL_LOAD_ERROR = "This panel could not load. Reload the page to try again.";
/** a reload would only show the browser's own offline page */
export const PANEL_OFFLINE = "This panel could not load: you are offline. Open it again once you are connected.";

const LoadError = defineComponent({
  name: "WtpPanelLoadError",
  setup() {
    const said = ref(!reloadUnderWay());
    ifCalledOff(() => (said.value = true));
    const words = navigator.onLine === false ? PANEL_OFFLINE : PANEL_LOAD_ERROR;
    return () => (said.value ? h("p", { class: "wtp-panel-load-error", role: "status", "data-test-panel-load-error": "" }, words) : null);
  },
});

export function lazyPanel(loader: () => Promise<Component | { default: Component }>): Component {
  return defineAsyncComponent({ loader: () => dressed(loader), errorComponent: LoadError });
}
