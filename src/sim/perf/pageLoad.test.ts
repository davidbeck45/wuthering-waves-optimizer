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

  it("a file missing on a page that is there is tried again by its own way, and only another page ends that", async () => {
    const { router, kit } = site("/");
    watchFailedPages(router, { titleOf: () => null });
    await router.push("/");
    const w = mount(PageLoadError, { global: { plugins: [router] } });
    const again = vi.fn(() => Promise.resolve());
    const missing = { path: "/", title: "Mornye", first: false, offline: false, times: 1, again };
    failedPage.value = missing;
    await router.replace("/?screen=optimizer");
    expect(failedPage.value, "the page changes its own address: the file is as missing as before").toBe(missing);
    expect(w.get("[data-test-page-load-error]").text()).toContain("Mornye could not load");
    const push = vi.spyOn(router, "push");
    await w.get("[data-test-page-load-again]").trigger("click");
    await flushPromises();
    expect([again.mock.calls.length, push.mock.calls.length]).toEqual([1, 0]);
    kit.ok = true;
    await router.push("/kit");
    expect(failedPage.value).toBeNull();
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

  it("says nothing while the guarded reload is on its way, and says it after all when that is called off", async () => {
    const { router } = site("/");
    let calledOff = (): void => undefined;
    watchFailedPages(router, { titleOf: () => null, reloading: () => true, otherwise: (say) => (calledOff = say) });
    await router.push("/kit").catch(() => {});
    expect(failedPage.value).toBeNull();
    calledOff();
    expect(failedPage.value).toMatchObject({ path: "/kit", times: 1 });
  });

  it("… unless the player is on another page by then", async () => {
    const { router } = site("/");
    router.addRoute({ path: "/today", component: Page });
    let calledOff = (): void => undefined;
    watchFailedPages(router, { titleOf: () => null, reloading: () => true, otherwise: (say) => (calledOff = say) });
    await router.push("/");
    await router.push("/kit").catch(() => {});
    await router.push("/today");
    calledOff();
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

describe("a panel whose file is lost while the guarded reload is on its way", () => {
  /** a page whose reload waits for its files; `refuse()` is the network failing them all */
  async function waiting() {
    vi.resetModules();
    const [guard, load, lazy] = await Promise.all([import("./chunkReload"), import("./pageLoad"), import("./lazyPanel")]);
    let refuse = (): void => undefined;
    const host = {
      addEventListener: () => undefined,
      sessionStorage: { getItem: () => null, setItem: () => undefined },
      document: { documentElement: document.createElement("html"), querySelectorAll: () => [{ href: "https://site.test/assets/Ask.js" }] },
      location: { reload: vi.fn(), assign: vi.fn(), pathname: "/", search: "" },
      fetch: () => new Promise((_, reject) => (refuse = () => reject(new TypeError("Failed to fetch")))),
    };
    expect(guard.reloadOnce(null, host)).toBe(true);
    return { ...load, ...lazy, refuse: () => (refuse(), flushPromises()) };
  }
  const quiet = { global: { config: { errorHandler: () => {}, warnHandler: () => {} } } };

  it("the shell's closes only once the reload is known not to come", async () => {
    const page = await waiting();
    const failed = vi.fn();
    mount(page.shellPanel(() => Promise.reject(gone()), failed), quiet);
    await flushPromises();
    expect(failed).not.toHaveBeenCalled();
    await page.refuse();
    expect(failed).toHaveBeenCalledWith(1);
  });

  it("one in the page has its line only then", async () => {
    const page = await waiting();
    const w = mount({ render: () => h("div", [h(page.lazyPanel(() => Promise.reject(gone())))]) }, quiet);
    await flushPromises();
    expect(w.text()).toBe("");
    await page.refuse();
    expect(w.text()).toBe(page.PANEL_LOAD_ERROR);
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
