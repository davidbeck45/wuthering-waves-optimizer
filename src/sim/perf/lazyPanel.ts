// Wuthering Tools+ — a plus panel loaded on first use (batch 21, perf-08), with a line in its place when its chunk
// cannot be fetched (offline, or a deploy since the page loaded). A stale chunk after a deploy also fires Vite's
// `vite:preloadError`, which perf/chunkReload.ts answers with one reload; this line is what stays when it does not.
import { defineAsyncComponent, h, type Component } from "vue";

export const PANEL_LOAD_ERROR = "This panel could not load. Reload the page to try again.";

const LoadError: Component = {
  name: "WtpPanelLoadError",
  render: () => h("p", { class: "wtp-panel-load-error", role: "status", "data-test-panel-load-error": "" }, PANEL_LOAD_ERROR),
};

export function lazyPanel(loader: () => Promise<Component | { default: Component }>): Component {
  return defineAsyncComponent({ loader, errorComponent: LoadError });
}
