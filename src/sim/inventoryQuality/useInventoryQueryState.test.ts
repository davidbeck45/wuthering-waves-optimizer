// @vitest-environment jsdom
import { flushPromises, mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import { computed, defineComponent, h, ref, type Ref } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";
import { INVENTORY_FLAGS, inventoryQueryFor, parseInventoryQuery, useInventoryQueryState, type InventoryQueryValues } from "./useInventoryQueryState";

const LIMITS = {
  sets: ["FreezingFrost", "MoltenRift"],
  mainStats: ["CritRate", "ATK%"],
  substats: ["CritRate", "CritDMG", "ATK"],
  costs: [1, 3, 4],
  cvMax: 50,
  rvMax: 300,
};

const plain = (): InventoryQueryValues => ({
  q: "",
  set: null,
  cost: null,
  main: null,
  sub: [],
  flags: Object.fromEntries(INVENTORY_FLAGS.map((f) => [f, false])) as InventoryQueryValues["flags"],
  cvMin: 0,
  cvMax: 50,
  rvMin: 0,
  rvMax: 300,
  page: 1,
  fresh: false,
  feed: false,
});

describe("inventory query state", () => {
  it("leaves the plain inventory with a plain address", () => {
    expect(inventoryQueryFor(plain(), LIMITS)).toEqual({});
    expect(parseInventoryQuery({}, LIMITS)).toEqual({});
  });

  it("round-trips every filter and the page", () => {
    const v = plain();
    v.q = "drake";
    v.set = "MoltenRift";
    v.cost = 4;
    v.main = "CritRate";
    v.sub = ["CritRate", "CritDMG"];
    v.flags.locked = true;
    v.flags.unfinished = true;
    v.cvMin = 20;
    v.rvMax = 200;
    v.page = 3;
    v.fresh = true;
    v.feed = true;
    const query = inventoryQueryFor(v, LIMITS);
    expect(query).toEqual({ q: "drake", set: "MoltenRift", cost: "4", main: "CritRate", sub: "CritRate,CritDMG", only: "locked,unfinished", cv: "20-50", rv: "0-200", page: "3", new: "1", feed: "1" });
    const back = parseInventoryQuery(query, LIMITS);
    expect(back).toEqual({ q: "drake", set: "MoltenRift", cost: 4, main: "CritRate", sub: ["CritRate", "CritDMG"], flags: v.flags, cvMin: 20, cvMax: 50, rvMin: 0, rvMax: 200, page: 3, fresh: true, feed: true });
  });

  it("drops what the inventory does not have, so a shared link opens the plain inventory", () => {
    const back = parseInventoryQuery(
      { set: "GoneSet", cost: "2", main: "Nope", sub: "Nope,ATK", only: "locked,bogus", cv: "40-90", rv: "x", page: "0" },
      LIMITS,
    );
    expect(back.set).toBeUndefined();
    expect(back.cost).toBeUndefined();
    expect(back.main).toBeUndefined();
    expect(back.sub).toEqual(["ATK"]);
    expect(back.flags?.locked).toBe(true);
    expect(Object.values(back.flags ?? {}).filter(Boolean)).toHaveLength(1);
    expect(back.cvMin).toBeUndefined();
    expect(back.rvMin).toBeUndefined();
    expect(back.page).toBeUndefined();
  });

  it("ignores a range that is the whole range, a reversed one and a page that is not a whole number", () => {
    expect(parseInventoryQuery({ cv: "0-50", rv: "200-100", page: "2.5" }, LIMITS)).toEqual({});
  });

  it("takes the first of a repeated key", () => {
    expect(parseInventoryQuery({ q: ["a", "b"] }, LIMITS)).toEqual({ q: "a" });
  });
});

describe("opening the inventory", () => {
  it("a page the list no longer has becomes its last one, also when the list gets shorter later", async () => {
    // "New" narrows the list only once the backup is read
    const page = ref(1);
    const totalPages = ref(14);
    const flags = Object.fromEntries(INVENTORY_FLAGS.map((f) => [f, ref(false)])) as Record<(typeof INVENTORY_FLAGS)[number], Ref<boolean>>;
    const Page = defineComponent({
      setup() {
        useInventoryQueryState(
          { q: ref(""), set: ref(null), cost: ref(null), main: ref(null), sub: ref([]), cvMin: ref(0), cvMax: ref(50), rvMin: ref(0), rvMax: ref(200), page, fresh: ref(false), feed: ref(false), ...flags },
          { sets: ref([]), mainStats: ref([]), substats: [], cvMax: 50, rvMax: 200, shown: ref([1]), all: ref([1]), totalPages },
        );
        return () => null;
      },
    });
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: "/inventory", component: Page }] });
    await router.push("/inventory?new=1&page=3");
    mount(Page, { global: { plugins: [router] } });
    await flushPromises();
    expect(page.value).toBe(3);
    totalPages.value = 1;
    await flushPromises();
    expect([page.value, router.currentRoute.value.query]).toEqual([1, { new: "1" }]);
  });

  it("a link without New and Feed candidates turns them off, though they were left on: the link says what is shown", async () => {
    // these two live longer than the page (useInventoryQuality.ts), the other filters do not
    const fresh = ref(true);
    const feed = ref(true);
    const flags = Object.fromEntries(INVENTORY_FLAGS.map((f) => [f, ref(false)])) as Record<(typeof INVENTORY_FLAGS)[number], Ref<boolean>>;
    const set = ref<string | null>(null);
    const Page = defineComponent({
      setup() {
        const all = ref([{ set: "MoltenRift", isNew: false }, { set: "Other", isNew: true }]);
        const shown = computed(() => all.value.filter((e) => (!set.value || e.set === set.value) && (!fresh.value || e.isNew)));
        useInventoryQueryState(
          { q: ref(""), set, cost: ref(null), main: ref(null), sub: ref([]), cvMin: ref(0), cvMax: ref(50), rvMin: ref(0), rvMax: ref(200), page: ref(1), fresh, feed, ...flags },
          { sets: ref(["MoltenRift"]), mainStats: ref([]), substats: [], cvMax: 50, rvMax: 200, shown, all, totalPages: ref(1) },
        );
        return () => h("p", shown.value.length);
      },
    });
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: "/inventory", component: Page }] });
    await router.push("/inventory?set=MoltenRift");
    const page = mount(Page, { global: { plugins: [router] } });
    await flushPromises();
    expect([page.text(), fresh.value, feed.value, router.currentRoute.value.query]).toEqual(["1", false, false, { set: "MoltenRift" }]);
    page.unmount();
    set.value = null;
    await router.push("/inventory?new=1&feed=1");
    mount(Page, { global: { plugins: [router] } });
    await flushPromises();
    expect([fresh.value, feed.value, router.currentRoute.value.query]).toEqual([true, true, { new: "1", feed: "1" }]);
  });
});
