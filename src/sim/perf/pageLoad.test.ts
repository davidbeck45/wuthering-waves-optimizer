import { afterEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { defineComponent, h, nextTick, ref } from "vue";
import { createMemoryHistory, createRouter, type Router } from "vue-router";
import PageLoadError from "./PageLoadError.vue";
import { dismissFailedPage, failedPage, loadFailureWords, panelFailureText, reloadTo, shellPanel, watchFailedPages } from "./pageLoad";

const Page = defineComponent({ render: () => h("main", "page") });
const gone = (): Error => new TypeError("Failed to fetch dynamically imported module: /assets/Kit.js");

/** a site whose /kit arrives or not, as `kit.ok` says at the time of the press */
function site(first: string): { router: Router; kit: { ok: boolean; asked: number } } {
  const kit = { ok: false, asked: 0 };
  const load = (): Promise<typeof Page> => {
    kit.asked++;
    return kit.ok ? Promise.resolve(Page) : Promise.reject(gone());
  };
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", component: Page },
      { path: "/kit", component: load },
    ],
  });
  void first;
  return { router, kit };
}
let online = true;
Object.defineProperty(navigator, "onLine", { configurable: true, get: () => online });

describe("a page that could not be loaded", () => {
  afterEach(() => {
    dismissFailedPage();
    online = true;
  });

  it("is named over an empty screen when it was the visit's first page, and opens once its file arrives", async () => {
    const { router, kit } = site("/kit");
    watchFailedPages(router, { titleOf: () => "Kit briefs" });
    const w = mount(PageLoadError, { global: { plugins: [router] } });
    await router.push("/kit").catch(() => {});
    await flushPromises();
    expect(failedPage.value).toMatchObject({ path: "/kit", first: true, offline: false, times: 1 });
    expect(w.get("[data-test-page-load-error=first]").text()).toContain("Kit briefs could not load");
    kit.ok = true;
    await w.get("[data-test-page-load-again]").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.path).toBe("/kit");
    expect(w.find("[data-test-page-load-error]").exists()).toBe(false);
  });

  it("leaves the page on screen alone and says so beside it, until it is dismissed", async () => {
    const { router } = site("/");
    watchFailedPages(router, { titleOf: () => null });
    await router.push("/");
    const w = mount(PageLoadError, { global: { plugins: [router] } });
    await router.push("/kit").catch(() => {});
    await flushPromises();
    expect(router.currentRoute.value.path).toBe("/");
    expect(w.get("[data-test-page-load-error=later]").text()).toContain("This page could not load.");
    await w.get("[data-test-page-load-dismiss]").trigger("click");
    expect(w.find("[data-test-page-load-error]").exists()).toBe(false);
  });

  it("opens the page by itself when the connection returns, and offers a reload when it fails again online", async () => {
    const { router, kit } = site("/");
    watchFailedPages(router, { titleOf: () => "Kit briefs" });
    await router.push("/");
    const w = mount(PageLoadError, { global: { plugins: [router] } });
    online = false;
    await router.push("/kit").catch(() => {});
    await flushPromises();
    expect(w.text()).toContain("You are offline");
    online = true;
    window.dispatchEvent(new Event("online"));
    await flushPromises();
    expect(kit.asked).toBe(2);
    expect(w.get("[data-test-page-load-again]").text()).toBe("Reload the page");
    w.unmount();
  });

  it("says nothing while the guarded reload is on its way", async () => {
    const { router } = site("/");
    watchFailedPages(router, { titleOf: () => null, reloading: () => true });
    await router.push("/kit").catch(() => {});
    expect(failedPage.value).toBeNull();
  });

  it("has words for each case", () => {
    expect(loadFailureWords({ offline: false, times: 1 })).toContain("try again");
    expect(loadFailureWords({ offline: false, times: 2 })).toContain("reload");
    expect(panelFailureText("Ask", 1, false)).toContain("offline");
    expect(panelFailureText("Ask", 2, true)).toContain("Reload the page");
  });
});

describe("reloadTo", () => {
  it("really loads again: the page that is open by reload (an address with a # would only scroll), another by its address", () => {
    const at = { assign: vi.fn(), reload: vi.fn(), pathname: "/whats-new", search: "" };
    reloadTo("/whats-new#december", at);
    expect(at.reload).toHaveBeenCalledTimes(1);
    expect(at.assign).not.toHaveBeenCalled();
    reloadTo("/kit?x=1", at);
    expect(at.assign).toHaveBeenCalledWith("/kit?x=1");
  });
});

describe("shellPanel", () => {
  it("closes a panel whose file did not arrive, and the next press loads it afresh", async () => {
    let ok = false;
    const open = ref(true);
    const failed = vi.fn(() => {
      open.value = false;
    });
    const Panel = shellPanel(() => (ok ? Promise.resolve(Page) : Promise.reject(gone())), failed);
    const Host = defineComponent({ setup: () => () => (open.value ? h(Panel) : h("i")) });
    const w = mount(Host, { global: { config: { errorHandler: () => {}, warnHandler: () => {} } } });
    await flushPromises();
    expect(failed).toHaveBeenLastCalledWith(1);
    expect(w.find("main").exists()).toBe(false);
    open.value = true;
    await nextTick();
    await flushPromises();
    expect(failed).toHaveBeenLastCalledWith(2);
    ok = true;
    open.value = true;
    await nextTick();
    await flushPromises();
    expect(w.find("main").exists()).toBe(true);
    expect(failed).toHaveBeenCalledTimes(2);
  });
});
