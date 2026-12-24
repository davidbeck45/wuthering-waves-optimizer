// @vitest-environment jsdom
// Wuthering Tools+: the inventory's Echo Lab bar answers "is the echo I just added any good?", and says when echoes
// read from screenshots still wait in the importer (batch 31).
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick, reactive, ref } from "vue";

const h = vi.hoisted(() => ({ q: null as any, since: null as any }));
vi.mock("./useInventoryQuality", () => ({ useInventoryQuality: () => h.q, setFeedOnly: () => undefined, setInventorySort: () => undefined, setNewOnly: () => undefined }));
vi.mock("./useNewSince", () => ({ useNewSince: () => h.since }));

import { useInventoryStore } from "../../stores/inventory";
import { clearRows, items } from "../echoScan/batchSession";
import InventoryQualityBar from "./InventoryQualityBar.vue";

const row = (echoId: string, over: object): any => ({ echoId, echo: "Cruisewing", lines: 5, verdict: "keep", reason: "upgrade", best: { characterId: "Qiuyuan", gain: 0.117 }, wornBy: [], upgradeFor: ["Qiuyuan"], ...over });

function mountBar(): { inventory: any; view: ReturnType<typeof mount> } {
  const inventory = useInventoryStore() as any;
  inventory.echoes = [{ echoId: "old" }];
  const view = mount(InventoryQualityBar, { global: { stubs: { RouterLink: { template: "<a><slot /></a>" }, EchoLabPopover: true } } });
  return { inventory, view };
}

beforeEach(() => {
  setActivePinia(createPinia());
  clearRows();
  h.since = ref(null);
  h.q = {
    lab: { echoCount: ref(1), builtCount: ref(1), pass: ref({}), passStatus: reactive({ running: false, progress: null, error: null }) },
    judged: ref(true),
    stale: ref(false),
    verdicts: ref(new Map([["old", row("old", {})]])),
    characters: ref(new Map([["Qiuyuan", {}]])),
    progress: ref({ rateable: 0, rated: 0 }),
    ratingFailed: ref(false),
    view: reactive({ sort: "default", feedOnly: false, newOnly: false }),
    activate: () => () => undefined,
  };
});

describe("the inventory's Echo Lab bar", () => {
  it("says what the echo just added is good for, once it is judged", async () => {
    const { inventory, view } = mountBar();
    expect(view.find("[data-test-inventory-quality-added]").exists()).toBe(false);
    inventory.echoes.push({ echoId: "new" });
    await nextTick();
    expect(view.find("[data-test-inventory-quality-added]").exists()).toBe(false);
    h.q.verdicts.value = new Map([...h.q.verdicts.value, ["new", row("new", {})]]);
    await nextTick();
    expect(view.get("[data-test-inventory-quality-added]").text()).toMatch(/^Equip\s*Cruisewing, just added: best for Qiuyuan, \+11\.7% damage\./);
  });

  it("says nothing about one echo when a whole account arrives", async () => {
    const { inventory, view } = mountBar();
    const many = Array.from({ length: 30 }, (_, i) => `n${i}`);
    h.q.verdicts.value = new Map(many.map((id) => [id, row(id, {})]));
    inventory.echoes = many.map((echoId) => ({ echoId }));
    await nextTick();
    expect(view.find("[data-test-inventory-quality-added]").exists()).toBe(false);
  });

  it("offers New to an inventory with no build to judge it against, without the sort and Feed that need one", () => {
    h.since.value = { ids: new Set(["old"]), levelled: 0, at: Date.UTC(2026, 11, 8, 12) };
    h.q.characters.value = new Map();
    const { view } = mountBar();
    expect(view.get("[data-test-new-since-count]").text()).toBe("1");
    expect(view.find("[data-test-inventory-quality-sort]").exists()).toBe(false);
    expect(view.find("[data-test-inventory-quality-feed]").exists()).toBe(false);
  });

  it("says when echoes read from screenshots are not in the inventory yet", async () => {
    const { view } = mountBar();
    expect(view.find("[data-test-inventory-quality-waiting]").exists()).toBe(false);
    items.value = [{ id: "a", record: {}, include: true } as any];
    await nextTick();
    expect(view.get("[data-test-inventory-quality-waiting]").text()).toContain("1 echo read from your screenshots is not in your inventory yet");
  });
});
