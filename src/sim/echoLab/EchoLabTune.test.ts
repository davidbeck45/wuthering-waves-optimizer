import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import type { BestOwnerResult } from "./bestOwner";
import EchoLabTune from "./EchoLabTune.vue";

describe("the odds of an unfinished echo", () => {
  it("lists the unfinished echoes nobody can slot as well, so the list has as many as the tile counts", () => {
    const echo = (echoId: string, lines: number) => ({ echoId, echo: null, set: null, cost: 1, main: "ATK", rank: 5, lines, potential: null });
    const result = { echoes: [echo("a", 3), echo("b", 4), echo("c", 5)], characters: [] } as unknown as BestOwnerResult;
    const w = mount(EchoLabTune, { props: { result }, global: { stubs: { RouterLink: true } } });
    expect(w.get("[data-test-echo-lab-tune-noslot]").text()).toContain("2 partly tuned echoes");
  });

  it("writes a small chance with the places it needs, so a Gamble never stands beside 0%", () => {
    const potential = { characterId: "Zani", slot: 3, replacedEchoId: "worn", pBeat: 0.0038, pNew: 0.0046, verdict: "gamble", expectedGain: -0.1, expectedUpside: 0, p10: -0.1, p50: -0.1, p90: 0, current: -0.1, cost: { tuners: 40, exp: 1, note: "" } };
    const result = { echoes: [{ echoId: "a", echo: null, set: null, cost: 1, main: "ATK", rank: 5, lines: 1, subs: [], potential, potentialElsewhere: null }], characters: [] } as unknown as BestOwnerResult;
    const w = mount(EchoLabTune, { props: { result }, global: { stubs: { RouterLink: true } } });
    expect(w.get("[data-test-echo-lab-tune-pbeat]").text()).toBe("0.38%");
    expect(w.get("[data-test-echo-lab-tune-new]").text()).toBe("A new echo: 0.46%");
  });
});
