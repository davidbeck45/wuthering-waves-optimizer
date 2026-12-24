// @vitest-environment jsdom
// /inventory?tab=presets and /settings?section=…: a reload keeps the tab, Back goes to the tab before it, and the page's other
// query keys stay (home-12).
import { createApp, defineComponent, h, nextTick, ref, type Ref } from "vue";
import { RouterView, createMemoryHistory, createRouter, type Router } from "vue-router";
import { afterEach, describe, expect, it } from "vitest";
import { useSectionLink } from "./sectionLink";

const settle = async (): Promise<void> => {
  for (let i = 0; i < 4; i++) {
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
};
let stop: (() => void) | null = null;
afterEach(() => stop?.());

async function open(address: string): Promise<{ router: Router; tab: Ref<string> }> {
  let tab!: Ref<string>;
  const Page = defineComponent({
    setup() {
      tab = ref("echoes");
      useSectionLink(tab, "tab", ["echoes", "presets"]);
      return () => h("div");
    },
  });
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: "/inventory", component: Page }, { path: "/", component: { render: () => null } }] });
  await router.push(address);
  const app = createApp({ render: () => h(RouterView) });
  app.use(router);
  app.mount(document.createElement("div"));
  stop = () => app.unmount();
  await settle();
  return { router, tab };
}

describe("useSectionLink", () => {
  it("opens the tab the address names, and the first one for a name it does not know", async () => {
    expect((await open("/inventory?tab=presets")).tab.value).toBe("presets");
    stop?.();
    expect((await open("/inventory?tab=nothing")).tab.value).toBe("echoes");
  });

  it("writes the open tab beside the page's other keys, and Back returns to the tab before it", async () => {
    const { router, tab } = await open("/inventory?q=crit");
    tab.value = "presets";
    await settle();
    expect(router.currentRoute.value.fullPath).toBe("/inventory?q=crit&tab=presets");
    router.back();
    await settle();
    expect(router.currentRoute.value.fullPath).toBe("/inventory?q=crit");
    expect(tab.value).toBe("echoes");
  });

  it("gives the first tab the plain address, and leaves another page's address alone", async () => {
    const { router, tab } = await open("/inventory?tab=presets");
    tab.value = "echoes";
    await settle();
    expect(router.currentRoute.value.fullPath).toBe("/inventory");
    await router.push("/");
    tab.value = "presets";
    await settle();
    expect(router.currentRoute.value.fullPath).toBe("/");
  });

  it("keeps the open tab in the address when the page corrects another key in the same moment", async () => {
    const { router, tab } = await open("/inventory?page=99&tab=presets");
    tab.value = "echoes";
    await nextTick();
    void router.replace({ query: { page: "14", tab: "presets" } }); // built from the address before the tab's own entry
    await settle();
    expect(router.currentRoute.value.fullPath).toBe("/inventory?page=14");
    expect(tab.value).toBe("echoes");
  });
});
