// Wuthering Tools+ — the /my-rankings tiles: at most four, each saying what it counts. The teams tile once read "Teams"
// with 3 / 3, one tap from /account's "Teams 46" (saved + stock): one word for two counts (batch 21 audit, account-06).
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import MyRankingsKpis from "./MyRankingsKpis.vue";
import type { AccountState } from "../account/accountState";

const account = {
  summary: { owned: 24, characters: 39, s6: 12, teams: 3, teamsFieldable: 3 },
  echoes: { equipped: 116, total: 258 },
} as unknown as AccountState;
const open = (props: Partial<InstanceType<typeof MyRankingsKpis>["$props"]> = {}) =>
  mount(MyRankingsKpis, { props: { account, strongest: { name: "Aemeath", damage: 8_107_358 }, maxed: 6, ...props }, global: { stubs: { RouterLink: { template: "<a><slot /></a>" } } } });

describe("MyRankingsKpis", () => {
  it("draws four tiles, the ranking's own answer first, and names the teams it counts", () => {
    const view = open();
    const tiles = view.findAll("[data-test-stat-tile]");
    expect(tiles).toHaveLength(4);
    expect(tiles[0]!.text()).toContain("8.11M");
    expect(tiles[0]!.text()).toContain("Aemeath");
    expect(tiles[1]!.text()).toContain("15 more are only opened in the calculator");
    expect(tiles[3]!.text()).toContain("Saved teams ready");
    view.unmount();
  });

  it("keeps the first tile's shape while nobody is ranked yet", () => {
    const view = open({ strongest: null, maxed: 0 });
    expect(view.get("[data-test-my-rankings-kpi-best]").text()).toContain("Ranking your roster");
    expect(view.text()).toContain("None at weapon R5 yet");
    view.unmount();
  });
});
