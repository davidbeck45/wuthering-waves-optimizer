// Wuthering Tools+ Echo Lab: a worn echo judged where it sits still names a better home (bestOwner.ts step 4). The
// test account has no worn echo that is worth more tuned elsewhere, so the potentials are stubbed: the rule under
// test is which of the two answers the row keeps, not the engine's figures.
import { describe, expect, it, vi } from "vitest";
import fixture from "./__fixtures__/echoLabAccount.json";
import { createLabSession, type LabAccount } from "./core";
import type { EchoPotentialResult, PotentialTarget } from "./echoPotential";

const upsides = vi.hoisted(() => ({ wearer: 0, other: 0 }));
vi.mock("./echoPotential", async (importOriginal) => {
  const real = await importOriginal<typeof import("./echoPotential")>();
  return {
    ...real,
    echoPotential: async (_s: unknown, echoId: string, target: PotentialTarget): Promise<EchoPotentialResult> => {
      const wearer = target.characterId === "Galbrena";
      const up = wearer ? upsides.wearer : upsides.other;
      return {
        echoId, characterId: target.characterId, name: target.characterId, slot: target.slot ?? 0, replacedEchoId: wearer ? echoId : "x",
        lines: 4, remaining: 1, method: "exact", outcomes: 1, scored: 1, seed: null, current: 0, pBeat: 0.6, pNew: null, expectedGain: up,
        expectedUpside: up, p10: 0, p50: up, p90: up, best: up, worst: 0, verdict: "tune",
        cost: { tuners: 10, exp: 0, approx: true, note: "" }, tunersPerUpgrade: null, assumptions: [],
      };
    },
  };
});

const { bestOwners } = await import("./bestOwner");
const account = fixture as unknown as LabAccount;
// Galbrena's Nimbus Wraith one line short; the swap rules opened so another character has a slot for it
const partial = (): LabAccount => {
  const next = JSON.parse(JSON.stringify(account)) as LabAccount;
  const echo = next.echoes.find((e) => e.echoId === "5vtv4cky74") as Record<string, unknown>;
  echo.echoSubStatsType5 = echo.echoSubStatsValue5 = null;
  return next;
};
const open = { echoIds: ["5vtv4cky74"], rules: { keepSetBonuses: false, erTolerance: null, keepHealingBonus: false } };

describe("a worn echo judged where it sits, and a better home elsewhere", () => {
  it("keeps the wearer's answer and names the other slot when the echo is worth more tuned there", async () => {
    upsides.wearer = 0.002;
    upsides.other = 0.012;
    const row = (await bestOwners(createLabSession(partial()), open, { yieldMs: 0 })).echoes[0];
    expect(row.legalOwners).toBeGreaterThan(0);
    expect(row.potential).toMatchObject({ characterId: "Galbrena", replacedEchoId: "5vtv4cky74" });
    expect(row.potentialElsewhere).toBeTruthy();
    expect(row.potentialElsewhere!.characterId).not.toBe("Galbrena");
    expect(row.potentialElsewhere!.expectedUpside).toBeCloseTo(0.012, 6);
  }, 60_000);

  it("names no other slot when the wearer's is the better place", async () => {
    upsides.wearer = 0.012;
    upsides.other = 0.002;
    const row = (await bestOwners(createLabSession(partial()), open, { yieldMs: 0 })).echoes[0];
    expect(row.potential).toMatchObject({ characterId: "Galbrena" });
    expect(row.potentialElsewhere ?? null).toBeNull();
  }, 60_000);
});
