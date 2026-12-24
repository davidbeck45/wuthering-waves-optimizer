import { describe, expect, it } from "vitest";
import { nextTick, watch } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";
import { reopenSection } from "./navigation";

const LABS = "/settings?section=labs";
const at = async (path: string) => {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: "/:page*", component: { render: () => null } }] });
  await router.push(path);
  return router;
};

describe("reopenSection", () => {
  it("lets the open Settings page hear the section it already has in its address", async () => {
    const router = await at(LABS);
    const heard: unknown[] = [];
    // what Ryan's SettingsView does
    watch(() => router.currentRoute.value.query.section, (key) => key && heard.push(key));
    await router.push(LABS);
    await nextTick();
    expect(heard).toEqual([]); // the press alone is no move
    await reopenSection(router, LABS);
    await nextTick();
    expect(heard).toEqual(["labs"]);
    expect(router.currentRoute.value.fullPath).toBe(LABS);
  });

  it("leaves every other address alone", async () => {
    const router = await at("/account?focus=Chisa");
    await reopenSection(router, "/account?focus=Chisa");
    await reopenSection(router, LABS);
    expect(router.currentRoute.value.fullPath).toBe("/account?focus=Chisa");
  });
});
