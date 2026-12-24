// The best-team card on My account: what it says with no team (states-09), and that the sentence about Teams' own enemies
// waits in the fold: on the card it pushed the page's one instruction off a phone's first screen (batch 36, account-09).
import { beforeEach, describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import AccountHero from "./AccountHero.vue";
import type { AccountKpis } from "./accountView";

const kpis = { bestTeam: null, strongest: null, fieldable: 0 } as unknown as AccountKpis;
const hero = (state: string) =>
  mount(AccountHero, {
    props: { kpis, status: { state, done: 0, total: 4 } as never, owned: [], cards: [] },
    global: { stubs: { RouterLink: { template: "<a><slot /></a>" }, CharacterAvatar: true, ExplainButton: true } },
  });

describe("My account's best team", () => {
  beforeEach(() => setActivePinia(createPinia()));

  it("with no team says what makes one, and never that the account has none of a stock team's", () => {
    const text = hero("done").text().replace(/\s+/g, " ");
    expect(text).toContain("No team of your own builds yet");
    expect(text).toContain("Three resonators with a weapon equipped make one.");
  });

  it("after a scoring that failed it does not say the account has no team", () => {
    const text = hero("error").text();
    expect(text).toContain("Your teams are not scored yet");
    expect(text).not.toContain("No team of your own builds");
  });

  it("keeps the enemy sentence in the fold, not on the card", () => {
    const line = hero("running").find("[data-test-account-hero-why] [data-test-account-hero-enemy]").text().replace(/\s+/g, " ");
    expect(line).toBe("Teams uses each team's own enemy, so a figure there can differ.");
  });
});
