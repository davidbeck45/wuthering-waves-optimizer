// Wuthering Tools+ — BootHold: the loading frame stays over the empty layout until the first page has arrived.
import { describe, expect, it } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { defineComponent, h } from "vue";
import { createMemoryHistory, createRouter, type RouteRecordRaw } from "vue-router";
import BootHold from "./BootHold.vue";
import { SKELETON, withAppShell } from "./appShell";

const Page = defineComponent({ render: () => h("main", { "data-page": "" }, "page") });

/** a router whose first page arrives when `arrive()` is called, as a lazy route's chunk does */
function slowRouter(extra: RouteRecordRaw[] = []) {
  let arrive!: () => void;
  let fail!: (error: Error) => void;
  const chunk = new Promise<typeof Page>((resolve, reject) => {
    arrive = () => resolve(Page);
    fail = reject;
  });
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: "/", component: () => chunk }, ...extra] });
  router.onError(() => {}); // a failed chunk is reported to the app's own handler; here it must not be an unhandled rejection
  return { router, arrive, fail };
}

describe("BootHold", () => {
  it("draws index.html's skeleton from the mount until the first page's chunk has arrived, then goes for good", async () => {
    const { router, arrive } = slowRouter([{ path: "/next", component: Page }]);
    void router.push("/");
    const wrapper = mount(BootHold, { global: { plugins: [router] } });
    await flushPromises();
    const hold = wrapper.find("[data-test-boot-hold]");
    expect(hold.exists(), "the frame is up while the chunk is on its way").toBe(true);
    expect(hold.classes()).toContain("wt-boot-hold");
    // the same markup the page started with (compared as the browser parses it: it writes data-wt-boot as data-wt-boot="")
    const parsed = document.createElement("div");
    parsed.innerHTML = SKELETON;
    expect(hold.element.innerHTML).toBe(parsed.innerHTML);
    expect(hold.find("#wt-boot [data-wt-boot-slow]").exists(), "with its way out after 20 s").toBe(true);
    // counted from the page's start: this copy is given what index.html's copy had left, never a fresh 20 s
    const left = parseFloat((hold.element as HTMLElement).style.getPropertyValue("--wtb-slow-at"));
    expect(left).toBeGreaterThanOrEqual(0);
    expect(left).toBeLessThan(20);

    arrive();
    await flushPromises();
    expect(wrapper.find("[data-test-boot-hold]").exists(), "gone once the first navigation has ended").toBe(false);

    await router.push("/next"); // a later page's chunk has the route progress bar, not this frame
    await flushPromises();
    expect(wrapper.find("[data-test-boot-hold]").exists()).toBe(false);
  });

  it("a first page that fails to load does not leave the frame over the error", async () => {
    const { router, fail } = slowRouter();
    router.push("/").catch(() => {});
    const wrapper = mount(BootHold, { global: { plugins: [router] } });
    await flushPromises();
    expect(wrapper.find("[data-test-boot-hold]").exists()).toBe(true);
    fail(new Error("Failed to fetch dynamically imported module"));
    await flushPromises();
    expect(wrapper.find("[data-test-boot-hold]").exists()).toBe(false);
  });

  it("a first address that redirects holds the frame until the page it lands on has arrived", async () => {
    const { router, arrive } = slowRouter([{ path: "/old", redirect: "/" }]);
    void router.push("/old");
    const wrapper = mount(BootHold, { global: { plugins: [router] } });
    await flushPromises();
    expect(wrapper.find("[data-test-boot-hold]").exists()).toBe(true);
    arrive();
    await flushPromises();
    expect(wrapper.find("[data-test-boot-hold]").exists()).toBe(false);
    expect(router.currentRoute.value.path).toBe("/");
  });

  it("index.html carries the frame's layer and starts the layout where the v3 chrome will be", () => {
    const html = withAppShell('<html><head><meta charset="UTF-8"></head><body><div id="wt-app"></div></body></html>');
    // over the page column, under everything the shell has ready (the nav's own layer is z 50, the Ask button z 55):
    // a control that shows during a slow start can be pressed, and none is hidden behind the frame and still pressable
    expect(html).toContain(".wt-boot-hold{position:fixed;inset:0;z-index:45;overflow:hidden;background:oklch(var(--b1))}");
    // the phone header is 3.5rem (NavPhoneHeader h-14); from 1024 px there is no top bar and a 4rem rail (NavRail w-16).
    // The classic UI keeps Ryan's 80 px start.
    expect(html).toContain('html:not([data-wt-boot="classic"]){--nav-h:3.5rem}');
    expect(html).toContain('@media (min-width:1024px){html:not([data-wt-boot="classic"]){--nav-h:0px;--nav-rail-w:4rem}}');
  });
});
