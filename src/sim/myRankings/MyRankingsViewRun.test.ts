// Wuthering Tools+ — /my-rankings when an option moves during a run. The palette's team-buff switch is not disabled
// while scoring (the toolbar's is): flipped off and on again, the run for "off" ended under the switch reading "on" and
// its numbers stood as Live (2026-11-05 hunt, M1). And a ranking that did not fully score says so on the page (H1).
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { autoTeamBuffs } from "../teamContext/autoTeamBuffs";
import { clearRankingMemory, savedRankings } from "./rankingCache";
import MyRankingsView from "./MyRankingsView.vue";
import type { RosterRanking } from "./rankRoster";

// eslint-disable-next-line no-unused-vars -- the parameters of a function type
const h = vi.hoisted(() => ({ runs: [] as Array<{ auto: boolean; finish: (r: unknown) => void; fail: (e: unknown) => void; progress?: (done: number, total: number, label: string, finished?: unknown) => void }> }));
vi.mock("./rankRoster", async (real) => ({
  ...(await real<typeof import("./rankRoster")>()),
  rankRoster: (_c: unknown, _e: unknown, _t: unknown, options: { autoTeamBuffs: boolean; onProgress?: (done: number, total: number, label: string, finished?: unknown) => void }) =>
    new Promise((finish, fail) => h.runs.push({ auto: options.autoTeamBuffs, finish, fail, progress: options.onProgress })),
}));
vi.mock("vue-router", async (real) => ({ ...(await real<typeof import("vue-router")>()), useRoute: () => ({ query: {} }) }));
vi.mock("../../composables/useDocumentTitle", () => ({ useDocumentTitle: () => undefined }));
vi.mock("../energy/EnergySummaryTile.vue", () => ({ default: { template: "<i></i>" } }));

const ranking = (tag: string, over: Partial<RosterRanking> = {}): RosterRanking =>
  ({ enemy: { enemyLevel: 100, enemyResist: 0.2 }, characters: [{ id: tag, errors: [], rotationsEvaluated: 1 }], teams: [], teamsSkipped: 0, computedAt: "2026-11-05T00:00:00.000Z", ...over }) as unknown as RosterRanking;

async function openPage(count = 1) {
  const pinia = createPinia();
  setActivePinia(pinia);
  const { useCharacterStore } = await import("../../stores/character");
  const store = useCharacterStore();
  store.characters = (count === 1 ? { Aemeath: { weapon: "EverbrightPolestar" } } : Object.fromEntries(Array.from({ length: count }, (_, i) => [`C${i}`, { weapon: "EverbrightPolestar" }]))) as never;
  const view = mount(MyRankingsView, {
    global: { plugins: [pinia], stubs: { Nav: true, RouterLink: true, MyRankingsInfo: true, MyRankingsToolbar: true, MyRankingsCharacters: { props: ["ranks", "pending"], template: `<ul :data-pending="pending"><li v-for="r in ranks" data-row>{{ r.id }}</li></ul>` }, MyRankingsTeams: true, MyRankingsEmpty: true } },
  });
  await flushPromises();
  return { view, rows: () => view.findAll("[data-row]").map((r) => r.text()) };
}

beforeEach(() => {
  h.runs.length = 0;
  sessionStorage.clear();
  localStorage.clear();
  clearRankingMemory();
  autoTeamBuffs.value = true;
});
afterEach(() => {
  autoTeamBuffs.value = true;
  clearRankingMemory();
});

describe("/my-rankings", () => {
  it("drops a run whose switch moved back meanwhile: the numbers on screen are the ones the switch reads", async () => {
    const page = await openPage();
    h.runs[0]!.finish(ranking("on"));
    await flushPromises();
    expect(page.rows()).toEqual(["on"]);

    autoTeamBuffs.value = false; // the palette: a run for "off" starts
    await flushPromises();
    expect(h.runs.at(-1)!.auto).toBe(false);
    autoTeamBuffs.value = true; // and back, while it scores: the cache holds "on"
    await flushPromises();
    h.runs.at(-1)!.finish(ranking("off"));
    await flushPromises();
    await nextTick();
    expect(page.rows()).not.toContain("off");

    // the old run took the one memory slot, and nothing is saved here (no IndexedDB): "on" scores again
    expect(h.runs.at(-1)!.auto).toBe(true);
    h.runs.at(-1)!.finish(ranking("on"));
    await flushPromises();
    expect(page.rows()).toEqual(["on"]);
    expect(page.view.find("[data-test-my-rankings-status]").attributes("data-status")).toBe("live");
    page.view.unmount();
  }, 30_000);

  it("says on the page when a ranking did not fully score, and that it is not kept", async () => {
    const page = await openPage();
    h.runs[0]!.finish(ranking("half", { incomplete: true }));
    await flushPromises();
    expect(page.view.find("[data-test-my-rankings-partial]").text()).toContain("This stays on this page only");
    expect(page.view.find("[data-test-my-rankings-status]").text()).toBe("Partly ranked");
    page.view.unmount();
  }, 30_000);

  it("says when a whole ranking was worked out, with no note", async () => {
    const page = await openPage();
    await flushPromises();
    h.runs[0]!.finish(ranking("whole"));
    await flushPromises();
    expect(page.view.find("[data-test-my-rankings-partial]").exists()).toBe(false);
    expect(page.view.find("[data-test-my-rankings-status]").text()).toMatch(/^Ranked /);
    page.view.unmount();
  }, 30_000);

  // 2026-12-06 (batch 21, perf-04): the placeholders were capped at eight, so on a roster of 24 every scored row was
  // added above eight that stayed, and pushed them down a phone row's height each time (CLS 0.14). One scored row
  // takes one placeholder's place.
  it("replaces one placeholder row with each scored character while it scores", async () => {
    const page = await openPage(12);
    const pending = () => Number(page.view.find("[data-pending]").attributes("data-pending"));
    expect(pending()).toBe(12);
    h.runs[0]!.progress!(1, 12, "C0", { kind: "character", rank: { id: "C0", errors: [], rotationsEvaluated: 1 } });
    await flushPromises();
    expect(page.rows()).toEqual(["C0"]);
    expect(pending()).toBe(11);
    expect(page.view.find("[data-test-my-rankings-status]").text()).toBe("Ranking 1 of 12");
    page.view.unmount();
  }, 30_000);

  // batch 31 audit, perf-04: "Rank again" emptied the table and closed what was open until the new figures were in
  it("keeps the last ranking on screen while it ranks again, says so, and swaps when the new one is whole", async () => {
    const page = await openPage(2);
    h.runs[0]!.finish(ranking("C0"));
    await flushPromises();
    await page.view.find("[data-test-my-rankings-compute]").trigger("click");
    await flushPromises();
    h.runs.at(-1)!.progress!(1, 2, "C0", { kind: "character", rank: { id: "C0", errors: [], rotationsEvaluated: 1 } });
    await flushPromises();
    expect(page.rows()).toEqual(["C0"]);
    expect(page.view.text()).toMatch(/Your last ranking, from [^,]+, until the new one is ready\./); // worked out on Nov 5
    expect(page.view.find("[data-test-my-rankings-status]").attributes("data-status")).toBe("scoring");
    h.runs.at(-1)!.finish(ranking("new"));
    await flushPromises();
    expect(page.rows()).toEqual(["new"]);
    page.view.unmount();
  }, 30_000);

  // batch 31, second check: the ranking on screen stayed whole when another tab changed the account
  it("a run for a changed account drops the resonators that are gone from the last ranking, and all of another account's", async () => {
    const two = { characters: [{ id: "C0", errors: [] }, { id: "C1", errors: [] }], teams: [] } as never;
    const page = await openPage(2);
    h.runs[0]!.finish(ranking("x", two));
    await flushPromises();
    expect(page.rows()).toEqual(["C0", "C1"]);
    const { useCharacterStore } = await import("../../stores/character");
    useCharacterStore().characters = { C1: { weapon: "EverbrightPolestar" } } as never; // the other tab
    await page.view.find("[data-test-my-rankings-compute]").trigger("click");
    await flushPromises();
    expect(page.rows()).toEqual(["C1"]);
    useCharacterStore().characters = { Z1: { weapon: "EverbrightPolestar" } } as never;
    await flushPromises();
    expect(page.rows()).toEqual([]);
    page.view.unmount();
  }, 30_000);

  it("says the figures are the last ranking's when the new one failed", async () => {
    const page = await openPage(1);
    h.runs[0]!.finish(ranking("Aemeath"));
    await flushPromises();
    await page.view.find("[data-test-my-rankings-compute]").trigger("click");
    await flushPromises();
    h.runs.at(-1)!.fail(new Error("lost"));
    await flushPromises();
    expect(page.rows()).toEqual(["Aemeath"]);
    expect(page.view.text()).toMatch(/Your last ranking, from [^,]+: the new one did not finish\./);
    page.view.unmount();
  }, 30_000);

  // the same on a page opened after the account changed: it was blank until the new ranking was whole
  it("opens on the last ranking this browser saved when the account changed since, without the resonators no longer set up", async () => {
    const last = { characters: [{ id: "C0", errors: [] }, { id: "C1", errors: [] }, { id: "Gone", errors: [] }], teams: [{ characterIds: ["C0", "Gone"] }] };
    const latest = vi.spyOn(savedRankings, "latest").mockResolvedValue({ value: { ...ranking("x"), ...last } as never, savedAt: 1, fingerprint: "v6:old:1:ia" });
    try {
      const page = await openPage(2);
      expect(page.rows()).toEqual(["C0", "C1"]);
      expect(page.view.find("[data-test-my-rankings-status]").attributes("data-status")).toBe("scoring");
      h.runs[0]!.finish(ranking("new"));
      await flushPromises();
      expect(page.rows()).toEqual(["new"]);
      page.view.unmount();
    } finally {
      latest.mockRestore();
    }
  }, 30_000);
});
