// "Worth a look" on My account (batch 36, account-11): one line for each thing on a phone, and the room of the last
// visit kept until the rows have arrived, so nothing under the block moves.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { nextTick } from "vue";
import { createPinia, setActivePinia } from "pinia";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import { setBeta } from "../beta/useBeta";
import AccountLook from "./AccountLook.vue";

vi.mock("../buffConflicts/useBuffConflicts", async () => {
  const { computed } = await import("vue");
  const views = [{ conflict: { characterId: "Sigrika" } }, { conflict: { characterId: "Sigrika" } }];
  return { useBuffConflicts: () => ({ counted: computed(() => views) }) };
});

const look = (kept?: { width: number; height: number }) => mount(AccountLook, { props: { kept }, global: { stubs: { SyncNotice: true, BuffConflictNotices: true, BackupStatus: true } } });

describe("Worth a look", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    setActivePinia(createPinia());
    useTeamRotationsStore().teams = [{ id: "a", name: "wuwa_calc A" }, { id: "b", name: "mine" }] as never;
  });
  afterEach(() => vi.useRealTimers());

  it("says each thing in one line, and opens the notice behind it", async () => {
    const block = look();
    expect(block.findAll(".look__title").map((t) => t.text())).toEqual(["1 saved team is behind", "Two buffs clash on Sigrika", "No copy outside this browser"]);
    const line = block.find('[data-test-account-look="sync"]');
    expect(line.attributes("aria-expanded")).toBe("false");
    await line.trigger("click");
    expect(line.attributes("aria-expanded")).toBe("true");
    expect(block.findAll(".look--open")).toHaveLength(1);
  });

  it("names what the first line is about where the notice counts on its own: with the teams that keep up by themselves, and once nothing is behind", async () => {
    const title = () => look().findAll(".look__title")[0]!.text();
    setBeta("followTeams", true);
    expect(title()).toBe("Your saved teams and your account");
    setBeta("followTeams", false);
    expect(title()).toBe("1 saved team is behind");
    useTeamRotationsStore().teams = [{ id: "b", name: "mine" }] as never; // synced a moment ago: the notice tells
    expect(title()).toBe("Your saved teams and your account");
  });

  it("keeps the last visit's room at the same width until the rows hold still, then remembers today's", async () => {
    const width = window.innerWidth;
    const block = look({ width, height: 150 });
    expect(block.html()).toContain("min-height: 150px");
    vi.advanceTimersByTime(3000);
    await nextTick();
    expect(block.html()).not.toContain("min-height");
    expect(block.emitted("update:kept")).toEqual([[{ width, height: 0 }]]);
    // a phone turned sideways: another height, so none is kept
    expect(look({ width: width + 1, height: 150 }).html()).not.toContain("min-height");
  });

  it("does not remember a height with a row open", async () => {
    const block = look();
    await block.find('[data-test-account-look="sync"]').trigger("click");
    vi.advanceTimersByTime(3000);
    expect(block.emitted("update:kept")).toBeUndefined();
  });
});
