// Wuthering Tools+ — the /my-rankings tiles. On a phone the teams tile was labelled "Teams" with 3 / 3, one tap from
// /account's "Teams 46" (saved + stock): the same word for two different counts (batch 21 audit, account-06 / copy-06).
import { mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import MyRankingsKpis from "./MyRankingsKpis.vue";
import type { AccountState } from "../account/accountState";

vi.mock("../persist/useSavedNote", async () => {
  const { computed } = await import("vue");
  return { useSavedNote: () => computed(() => ({ text: "", title: "" })) };
});

const account = {
  summary: { owned: 24, characters: 39, s6: 12, teams: 3, teamsFieldable: 3 },
  echoes: { equipped: 116, total: 258 },
} as unknown as AccountState;
const status = { state: "idle", done: 0, total: 0, label: "", computedAt: null, restored: false } as const;

describe("MyRankingsKpis", () => {
  it("names the phone's teams tile for what it counts: saved teams, not every team", () => {
    const view = mount(MyRankingsKpis, { props: { account, status }, global: { stubs: { RouterLink: true } } });
    // "Saved teams" was cut to "SAVED TE…" in the tile at 412 px and 130 % text: the noun goes to the line under it
    expect(view.get("[data-test-my-rankings-teams-label]").text()).toBe("Saved");
    expect(view.get("[data-test-my-rankings-teams-sub]").text()).toBe("teams you can field");
    view.unmount();
  });
});
