import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import type { BestOwnerResult } from "./bestOwner";
import EchoLabTune from "./EchoLabTune.vue";

describe("Tune or Feed", () => {
  it("counts the unfinished echoes nobody can slot as well, as the tile and the tab do", () => {
    const echo = (echoId: string, lines: number) => ({ echoId, echo: null, set: null, cost: 1, main: "ATK", rank: 5, lines, potential: null });
    const result = { echoes: [echo("a", 3), echo("b", 4), echo("c", 5)], characters: [] } as unknown as BestOwnerResult;
    const w = mount(EchoLabTune, { props: { result }, global: { stubs: { RouterLink: true } } });
    expect(w.get("[data-test-echo-lab-tune-count]").text()).toBe("2");
    expect(w.get("[data-test-echo-lab-tune-noslot]").text()).toContain("2 partly tuned echoes");
  });
});
