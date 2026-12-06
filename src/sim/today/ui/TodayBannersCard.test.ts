// Wuthering Tools+ — Today's Banners card reads the Pull advisor's saved answer under the account as it is now, and drops
// it when another tab's account is adopted into this one (the stores are replaced wholesale), not only when the banners
// change (batch 21, journeys J4).
import { describe, expect, it, vi } from "vitest";
import { reactive, ref, shallowRef } from "vue";
import { flushPromises, mount } from "@vue/test-utils";

const charStore = reactive<{ characters: Record<string, unknown> }>({ characters: { a: { name: "A" } } });
vi.mock("../../../stores/character", () => ({ useCharacterStore: () => charStore }));
vi.mock("../../../stores/inventory", () => ({ useInventoryStore: () => reactive({ echoes: [] }) }));
vi.mock("../../../stores/teamRotations", () => ({ useTeamRotationsStore: () => reactive({ teams: [] }) }));
vi.mock("../../convene/ui/useConvene", () => ({
  useConveneHistory: () => ({ pity: ref(null) }),
  useConvenePrefs: () => ref({ manualPity: {} }),
}));
vi.mock("../../convene/advisor", () => ({
  advisorTargets: (banners: { id: string; fiveStars: { name: string }[] }[]) =>
    banners.flatMap((b) => b.fiveStars.map((f) => ({ id: `${b.id}|${f.name}`, poolType: 1 }))),
}));
vi.mock("../../convene/advisorSaved", async (orig) => {
  const real = await orig<typeof import("../../convene/advisorSaved")>();
  return {
    ...real,
    // the key is the account's first character name: account "A" has a saved answer, account "B" has none
    // (with the target ids as the card hands them over: an id holds "|" itself)
    adviceKey: (i: { characters: Record<string, { name: string }>; targets: { id: string }[] }) => `k:${Object.values(i.characters)[0]?.name}:${i.targets.map((t) => t.id).join(",")}`,
    readSavedAdvice: (key: string) =>
      Promise.resolve(
        key === "k:A:b1|Cartethyia,b1|Lucilla"
          ? {
              key,
              damage: [],
              scoredAt: Date.now(),
              pricedAt: { pity: { 1: { pity: 0, guaranteed: false } }, budgetAstrite: null },
              lines: [{ targetId: "b1|Cartethyia", bannerId: "b1", itemName: "Cartethyia", kind: "resonator", status: "ok", characterKey: "c", characterName: "Cartethyia", current: "S0", rank: 1, gain: 0.07, perThousand: 0.8 }],
            }
          : null,
      ),
  };
});

import { TODAY_KEY } from "../useToday";
import TodayBannersCard from "./TodayBannersCard.vue";

describe("TodayBannersCard and the saved Pull advisor answer", () => {
  it("drops the old account's line when the account is replaced, with the banners unchanged", async () => {
    const now = Date.now();
    const live = shallowRef([{ id: "b1", type: "resonator", title: "", label: "Phase", endMs: now + 5 * 86_400_000, fiveStars: [{ name: "Cartethyia", key: "c" }, { name: "Lucilla", key: "l" }] }]);
    const model = { liveBanners: live, now: ref(now), bannerFeed: { load: vi.fn(), feedLoading: ref(false) }, timeMode: ref("local"), offsetHours: ref(0) };
    const w = mount(TodayBannersCard, {
      global: { provide: { [TODAY_KEY as symbol]: model }, stubs: { RouterLink: { template: "<a><slot /></a>" }, ConveneItemIcon: true } },
    });
    await flushPromises();
    expect(w.find("[data-test-today-banner-pull]").text()).toContain("to Cartethyia's damage");

    // another tab imported a different account; crossTabSync replaces the store's characters wholesale
    charStore.characters = { b: { name: "B" } };
    await flushPromises();
    expect(w.find("[data-test-today-banner-pull]").exists()).toBe(false);
    expect(w.find("[data-test-today-banners-advisor]").text()).toContain("Worth pulling?");
  });
});
