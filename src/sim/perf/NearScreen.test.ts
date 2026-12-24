// Wuthering Tools+ — NearScreen and lazyPanel (perf-08): a calculator hook mounts its panel only near the screen, and a
// panel whose chunk cannot load leaves a line instead of nothing.
import { afterEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { defineComponent, h } from "vue";
import NearScreen from "./NearScreen.vue";
import { PANEL_LOAD_ERROR, PANEL_OFFLINE, lazyPanel } from "./lazyPanel";

type Callback = (entries: Array<{ isIntersecting: boolean }>) => void;
const observers: Array<{ cb: Callback; options: IntersectionObserverInit; disconnected: boolean }> = [];
class FakeObserver {
  rec: (typeof observers)[number];
  constructor(cb: Callback, options: IntersectionObserverInit) {
    this.rec = { cb, options, disconnected: false };
    observers.push(this.rec);
  }
  observe() {}
  disconnect() {
    this.rec.disconnected = true;
  }
}
const Inner = defineComponent({ render: () => h("p", { "data-inner": "" }, "panel") });
/** an async component is mounted inside a parent, as on the page */
const host = (Panel: unknown) => mount(defineComponent({ render: () => h("div", [h(Panel as never)]) }));
const withSlot = (props = {}) => mount(NearScreen, { props, slots: { default: () => h(Inner) } });

afterEach(() => {
  observers.length = 0;
  vi.unstubAllGlobals();
});

describe("NearScreen", () => {
  it("holds room and renders nothing of the panel until it comes near the screen, then keeps it", async () => {
    vi.stubGlobal("IntersectionObserver", FakeObserver);
    const w = withSlot({ minHeight: "5rem" });
    expect(w.find("[data-inner]").exists()).toBe(false);
    expect(w.find("[data-test-near-screen-room]").attributes("style")).toContain("min-height: 5rem");
    expect(observers[0].options.rootMargin).toBe("300px 0px");
    observers[0].cb([{ isIntersecting: false }]);
    await w.vm.$nextTick();
    expect(w.find("[data-inner]").exists()).toBe(false);
    observers[0].cb([{ isIntersecting: true }]);
    await w.vm.$nextTick();
    expect(w.find("[data-inner]").exists()).toBe(true);
    expect(w.find("[data-test-near-screen-room]").exists()).toBe(false);
    expect(observers[0].disconnected).toBe(true);
  });

  it("renders at once in a browser without IntersectionObserver", async () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    const w = withSlot();
    await w.vm.$nextTick();
    expect(w.find("[data-inner]").exists()).toBe(true);
  });

  it("stops watching when it leaves the page before it was shown", () => {
    vi.stubGlobal("IntersectionObserver", FakeObserver);
    withSlot().unmount();
    expect(observers[0].disconnected).toBe(true);
  });
});

describe("lazyPanel", () => {
  it("shows the panel once its chunk has loaded", async () => {
    const Panel = lazyPanel(() => Promise.resolve(Inner));
    const w = host(Panel);
    await flushPromises();
    await flushPromises();
    expect(w.find("[data-inner]").exists()).toBe(true);
  });

  it("a chunk that cannot be fetched leaves a line saying so, not an empty hole", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const Panel = lazyPanel(() => Promise.reject(new TypeError("Failed to fetch dynamically imported module")));
    const w = host(Panel);
    await flushPromises();
    await flushPromises();
    expect(w.find("[data-test-panel-load-error]").text()).toBe(PANEL_LOAD_ERROR);
    warn.mockRestore();
    err.mockRestore();
  });

  it("without a signal the line says so, and the panel opens by itself once the connection is back", async () => {
    let online = false;
    const signal = vi.spyOn(navigator, "onLine", "get").mockImplementation(() => online);
    const loader = vi.fn(() => (online ? Promise.resolve(Inner) : Promise.reject(new TypeError("Failed to fetch dynamically imported module"))));
    const Panel = lazyPanel(loader);
    const w = host(Panel);
    expect(w.text(), "nothing is said while the file is on its way").toBe("");
    await flushPromises();
    expect(w.find("[data-test-panel-load-error]").text()).toBe(PANEL_OFFLINE);
    const second = host(Panel); // left and opened again meanwhile: the same wait, not a second question
    await flushPromises();
    expect(second.find("[data-test-panel-load-error]").text()).toBe(PANEL_OFFLINE);
    expect(loader).toHaveBeenCalledTimes(1);
    online = true;
    window.dispatchEvent(new Event("online"));
    await flushPromises();
    for (const at of [w, second]) {
      expect(at.find("[data-inner]").exists()).toBe(true);
      expect(at.find("[data-test-panel-load-error]").exists()).toBe(false);
    }
    expect(loader).toHaveBeenCalledTimes(2);
    signal.mockRestore();
  });

  it("back online and still refused, it offers a reload", async () => {
    const quiet = [vi.spyOn(console, "warn"), vi.spyOn(console, "error")].map((spy) => spy.mockImplementation(() => undefined));
    let online = false;
    const signal = vi.spyOn(navigator, "onLine", "get").mockImplementation(() => online);
    const w = host(lazyPanel(() => Promise.reject(new TypeError("Failed to fetch dynamically imported module"))));
    await flushPromises();
    online = true;
    window.dispatchEvent(new Event("online"));
    await flushPromises();
    expect(w.find("[data-test-panel-load-error]").text()).toBe(PANEL_LOAD_ERROR);
    signal.mockRestore();
    for (const spy of quiet) spy.mockRestore();
  });
});
