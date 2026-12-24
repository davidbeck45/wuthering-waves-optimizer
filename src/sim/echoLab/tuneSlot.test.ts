// Wuthering Tools+ Echo Lab — a slot read for "when to stop tuning" (tuneSlot.ts), against the engine on the public test
// account: the chance counted off the line model is the one the engine gives outcome by outcome.
import { describe, expect, it } from "vitest";
import fixture from "./__fixtures__/echoLabAccount.json";
import { createLabSession, prepareCharacter, scoreBuild, withLines, withSlotRecord, type LabAccount } from "./core";
import { runJob } from "./pass";
import { enumerateOutcomes, remainingTypes } from "./rolls";
import { slotGoal, stateOf, winChance } from "./stopRule";
import { newEchoChance, tuneCost, tuneSlot } from "./tuneSlot";

const T = 60000;
const account = (): LabAccount => JSON.parse(JSON.stringify(fixture)) as LabAccount;

describe("a slot read for tuning", () => {
  it("counts the chance of the last line as the engine scores it", async () => {
    const session = createLabSession(account());
    const slot = await tuneSlot(session, "Galbrena", 1);
    expect(slot.lines).toHaveLength(5);
    const goal = slotGoal(slot.model, slot.base);
    const four = slot.lines.slice(0, 4);
    const lab = (await prepareCharacter(session, "Galbrena"))!;
    let truth = 0;
    for (const o of enumerateOutcomes(remainingTypes(four.map((l) => l.key)), 1)) {
      const clone = withSlotRecord(session, lab, 1, withLines(lab.slots[1]!.record, [...four, ...o.lines]));
      if ((await scoreBuild(session, lab, clone.characters, clone.echoes)) > lab.base * (1 + 1e-6)) truth += o.p;
    }
    expect(truth).toBeGreaterThan(0);
    expect(Math.abs(winChance(goal, stateOf(goal, four)) - truth)).toBeLessThan(0.03);
    expect(slot.pNew).toBeGreaterThan(0);
    expect(slot.pNew).toBeLessThan(1);
  }, T);

  it("answers from the session the second time, and gives the cost as a question of its own", async () => {
    const session = createLabSession(account());
    const slot = await runJob(session, { kind: "tuneSlot", characterId: "Galbrena", slot: 1 });
    const runs = session.scorings;
    const cost = (await tuneCost(session, "Galbrena", 1))!;
    expect(await tuneSlot(session, "Galbrena", 1)).toEqual(slot);
    expect(session.scorings).toBe(runs);
    expect(cost.early.tuners).toBeLessThan(cost.toTheEnd.tuners);
    expect(cost.early.echoes).toBeGreaterThan(cost.toTheEnd.echoes);
  }, T);

  it("holds an echo with a better main stat against a new one like it, not against the kind worn", async () => {
    const session = createLabSession(account());
    const lab = (await prepareCharacter(session, "Galbrena"))!;
    const worn = await newEchoChance(session, lab, 1);
    const own = lab.slots[1]!.record;
    expect(await newEchoChance(session, lab, 1, own)).toBe(worn);
    // the same echo with a main stat that adds nothing: a new one of the kind worn is the better start
    const spare = { ...withLines(own, []), echoId: "spare-hp", stat: "HP" };
    const wide = createLabSession({ ...account(), echoes: [...account().echoes, spare] });
    expect(await newEchoChance(wide, (await prepareCharacter(wide, "Galbrena"))!, 1, spare)).toBe(worn);
  }, T);

  it("says why a slot cannot be read", async () => {
    await expect(tuneSlot(createLabSession(account()), "Nobody", 0)).rejects.toThrow("can't be scored");
  }, T);
});
