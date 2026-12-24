// The unseen marker of someone new (batch 36): the day a first resonator was set up, /account said "30 new things in the
// latest update" to a player who had never been here.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { WHATS_NEW_SEEN_KEY } from "./whatsNew";

const visit = async (characters: Record<string, unknown>) => {
  vi.resetModules();
  const { setActivePinia: activate, createPinia: create } = await import("pinia");
  activate(create());
  const { useCharacterStore } = await import("../../stores/character");
  const store = useCharacterStore();
  store.characters = characters as never;
  const { useWhatsNew } = await import("./useWhatsNew");
  return { store, news: useWhatsNew() };
};

describe("useWhatsNew", () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
  });

  it("a first visit has nothing new, and its first resonator does not change that", async () => {
    const { store, news } = await visit({});
    expect(news.count.value).toBe(0);
    store.characters = { Chisa: { weapon: "Kumokiri" } } as never;
    expect(news.count.value).toBe(0);
    expect(localStorage.getItem(WHATS_NEW_SEEN_KEY)).toContain('"v":1');
  }, 20_000);

  it("an account that has never opened the page still gets the newest day", async () => {
    const { news } = await visit({ Chisa: { weapon: "Kumokiri" } });
    expect(news.count.value).toBeGreaterThan(0);
    expect(localStorage.getItem(WHATS_NEW_SEEN_KEY)).toBeNull();
  }, 20_000);
});
