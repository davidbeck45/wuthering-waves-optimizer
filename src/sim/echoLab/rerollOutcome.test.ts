// Wuthering Tools+ Echo Lab — what a logged re-roll did (rerollOutcome.ts), on the public test account against the
// engine's own score of the same builds (`scoreBuild` on `withSlotRecord`), for an inventory echo and an inline one.
import { describe, expect, it } from "vitest";
import fixture from "./__fixtures__/echoLabAccount.json";
import { createLabSession, echoLines, prepareCharacter, scoreBuild, withLines, withSlotRecord, type LabAccount } from "./core";
import { rerollOutcome } from "./rerollOutcome";
import { echoLockSets } from "./rerollAdvice";

const account = (): LabAccount => JSON.parse(JSON.stringify(fixture));
const quiet = { yieldMs: 0 };
const T = 60_000;

describe("rerollOutcome", () => {
  it("scores an inventory echo's new lines on its wearer's build, as the engine does", async () => {
    const session = createLabSession(account());
    const lab = (await prepareCharacter(session, "Cartethyia"))!;
    const own = lab.slots[0]!;
    expect(own.fromInventory).toBe(true);
    const lines = echoLines(own.record).map((l) => ({ key: l.key, value: l.value }));
    // the HP% line re-rolled into Crit DMG 21 %
    const next = lines.map((l) => (l.key === "HP" ? { key: "CritDMG", value: 21 } : l));
    next.splice(next.findIndex((l) => l.key === "CritDMG"), 1, { key: "ATK", value: 11.6 });
    const result = await rerollOutcome(session, "Cartethyia", 0, next, quiet);
    const clone = withSlotRecord(session, lab, 0, withLines(own.record, next));
    const direct = await scoreBuild(session, lab, clone.characters, clone.echoes);
    expect(result.base).toBe(lab.base);
    expect(result.score).toBeCloseTo(direct, 6);
    expect(result.change).toBeCloseTo(direct / lab.base - 1, 9);
    expect(result.change).not.toBe(0);
  }, T);

  it("gives no change for the lines the echo has", async () => {
    const session = createLabSession(account());
    const lab = (await prepareCharacter(session, "Galbrena"))!;
    const lines = echoLines(lab.slots[2]!.record).map((l) => ({ key: l.key, value: l.value }));
    const result = await rerollOutcome(session, "Galbrena", 2, lines, quiet);
    expect(result.change).toBeCloseTo(0, 9);
  }, T);

  it("reads an inline echo (not in the inventory) the same way", async () => {
    // Cartethyia's slot 2 as inline data in the build (no inventory pointer)
    const a = account();
    const pointer = a.characters.Cartethyia.echoes[1].echoId;
    a.characters.Cartethyia.echoes[1] = { ...a.echoes.find((e: any) => e.echoId === pointer), echoId: null };
    const session = createLabSession(a);
    const lab = (await prepareCharacter(session, "Cartethyia"))!;
    const own = lab.slots[1]!;
    expect(own.fromInventory).toBe(false);
    const lines = echoLines(own.record).map((l) => ({ key: l.key, value: l.value }));
    const next = [{ key: "CritRate", value: 10.5 }, ...lines.slice(1)];
    const result = await rerollOutcome(session, "Cartethyia", 1, next, quiet);
    const clone = withSlotRecord(session, lab, 1, withLines(own.record, next));
    expect(result.score).toBeCloseTo(await scoreBuild(session, lab, clone.characters, clone.echoes), 6);
  }, T);

  it("with an Energy Regen need, reads the new lines on the advice's own scale (damage × the Energy Regen factor)", async () => {
    // an HP line re-rolled into Energy Regen: the static engine's damage barely moves, the need's deficit shrinks. The
    // advice (echoLockSets) scores every line set as damage × (1 − deficit); the measure has to be that same figure
    const session = createLabSession(account());
    const lab = (await prepareCharacter(session, "Cartethyia"))!;
    const lines = echoLines(lab.slots[0]!.record).map((l) => ({ key: l.key, value: l.value }));
    const next = lines.map((l) => (l.key === "HP_FLAT" ? { key: "EnergyRegen", value: 10.8 } : l));
    const erNeed = 125;
    const result = await rerollOutcome(session, "Cartethyia", 0, next, quiet, { erNeed });
    const sets = await echoLockSets(createLabSession(account()), "Cartethyia", 0, { erNeed }, quiet);
    expect(sets.base).toBeGreaterThan(0);
    expect(sets.base).toBeLessThan(lab.base);
    expect(result.base).toBeCloseTo(sets.base, 6);
    expect(result.erNeed).toBe(erNeed);
    expect(result.change).toBeCloseTo((await sets.scoreLines(next)) / sets.base - 1, 9);
    const damageOnly = await rerollOutcome(session, "Cartethyia", 0, next, quiet);
    expect(result.change - damageOnly.change).toBeGreaterThan(0.01);
    expect(damageOnly.erNeed).toBeNull();
  }, 120_000);

  it("says why a resonator or a slot cannot be read", async () => {
    const session = createLabSession(account());
    await expect(rerollOutcome(session, "Nobody", 0, [], quiet)).rejects.toThrow(/cannot be scored/);
  }, T);
});
