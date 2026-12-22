// Wuthering Tools+ — the Pull advisor's saved answer: its key moves with every input the damage reads, it is read back
// only for that key, the line another page shows says the right thing in each state, and Delete your data removes it.
import { describe, expect, it, vi } from "vitest";
import { createSavedResults } from "../persist/savedResults";
import { memoryResultStore } from "../persist/resultStore";
import { deleteAccountData } from "../storage/deleteAccount";
import { adviceKey, adviceLineText, adviceSlot, clearAdviceMemory, linesAtPityNow, poolPityNow, readSavedAdvice, writeSavedAdvice, type AdviceLine, type SavedAdvice } from "./advisorSaved";
import { MAX_PULLS_SINCE_LAST_FIVE } from "../../convene/simulateConvene";

const account = {
  characters: { Xuanling: { weapon: "AzureOath", sequence: 0, level: 90, echoes: { 0: { echoId: "e1" } } } },
  echoes: [{ echoId: "e1", mainStat: "critRate" }],
  teams: [],
  targets: [{ id: "b1|Xuanling" }, { id: "b2|Azure Oath" }],
};

const answer = (key: string): SavedAdvice => ({
  key,
  damage: [],
  lines: [],
  pricedAt: { pity: { 1: { pity: 10, guaranteed: false } }, budgetAstrite: null },
  scoredAt: 1_000,
});

describe("the advisor's key", () => {
  it("is the same for the same inputs, whatever the order of the targets", () => {
    expect(adviceKey(account)).toBe(adviceKey({ ...account, targets: [...account.targets].reverse() }));
  });

  it("moves with a build, an echo, a team and the banners", () => {
    const base = adviceKey(account);
    expect(adviceKey({ ...account, characters: { Xuanling: { ...account.characters.Xuanling, sequence: 1 } } })).not.toBe(base);
    expect(adviceKey({ ...account, echoes: [{ echoId: "e1", mainStat: "critDamage" }] })).not.toBe(base);
    expect(adviceKey({ ...account, teams: [{ id: "t", members: ["Xuanling"] }] })).not.toBe(base);
    expect(adviceKey({ ...account, targets: [{ id: "b1|Xuanling" }] })).not.toBe(base);
  });
});

describe("the saved answer", () => {
  it("is read back for its own key and never for another", async () => {
    const slot = adviceSlot(createSavedResults({ store: memoryResultStore(), build: "b1" }));
    clearAdviceMemory();
    const key = adviceKey(account);
    expect(await writeSavedAdvice(answer(key), slot)).toBe(true);
    clearAdviceMemory(); // a new tab: only the browser's copy
    expect((await readSavedAdvice(key, slot))?.scoredAt).toBe(1_000);
    expect(await readSavedAdvice(adviceKey({ ...account, targets: [] }), slot)).toBeNull();
  });

  it("is gone after Delete your data: the browser's copy and this tab's", async () => {
    const results = createSavedResults({ store: memoryResultStore(), build: "b1" });
    const slot = adviceSlot(results);
    const key = adviceKey(account);
    await writeSavedAdvice(answer(key), slot);
    expect(await readSavedAdvice(key, slot)).not.toBeNull();
    deleteAccountData({ local: null, session: null, teams: null, results, dropBackups: vi.fn() });
    await new Promise((r) => setTimeout(r, 0));
    expect(await readSavedAdvice(key, slot)).toBeNull();
  });
});

const line = (over: Partial<AdviceLine>): AdviceLine => ({
  targetId: "b|x",
  bannerId: "b",
  itemName: "Xuanling",
  kind: "resonator",
  status: "ok",
  characterKey: "Xuanling",
  characterName: "Xuanling",
  current: "S0",
  rank: 1,
  gain: 0.07,
  perThousand: 0.8123,
  ...over,
});

describe("the line another page shows", () => {
  it("says what the next copy adds, and what it costs per 1,000 Astrite", () => {
    expect(adviceLineText(line({}))).toBe("+7.0% to Xuanling's damage · 0.81% per 1,000 Astrite");
    expect(adviceLineText(line({ kind: "weapon", itemName: "Azure Oath", gain: 0.0712, perThousand: 1.2 }))).toBe("+7.1% to Xuanling's damage · 1.20% per 1,000 Astrite");
  });

  it("says in words when the next copy adds no damage to the resonator's own rotation", () => {
    expect(adviceLineText(line({ characterName: "Suisui", gain: 0.0001, perThousand: 0.001 }))).toBe("adds no damage to Suisui's own rotation");
  });

  it("says why there is no figure", () => {
    expect(adviceLineText(line({ status: "maxed", gain: null, perThousand: null }))).toBe("adds nothing: you have S6");
    expect(adviceLineText(line({ status: "maxed", kind: "weapon", gain: null, perThousand: null }))).toBe("adds nothing: Xuanling has it at R5");
    expect(adviceLineText(line({ status: "not-set-up" }))).toBe("not set up in your calculator");
    expect(adviceLineText(line({ status: "not-owned", itemName: "Hiyuki", characterName: "Hiyuki" }))).toBe("Hiyuki isn't on your account");
    expect(adviceLineText(line({ status: "not-owned", kind: "weapon", characterName: "Hiyuki" }))).toBe("you don't have Hiyuki");
    expect(adviceLineText(line({ status: "error" }))).toBe("couldn't be scored");
  });
});

describe("linesAtPityNow: a saved per-1,000 figure is shown only at the pity it was priced at", () => {
  const line = (targetId: string, perThousand: number | null): AdviceLine => ({
    targetId, bannerId: targetId.split("|")[0]!, itemName: targetId.split("|")[1]!, kind: "resonator", status: "ok",
    characterKey: "c", characterName: "C", current: "S0", rank: 1, gain: 0.07, perThousand,
  });
  const targets = [{ id: "b1|C", poolType: 1 }, { id: "b2|W", poolType: 2 }];
  const saved = {
    lines: [line("b1|C", 0.81), line("b2|W", 0.4), line("b3|gone", 0.2)],
    pricedAt: { pity: { 1: { pity: 10, guaranteed: false }, 2: { pity: 0, guaranteed: false } }, budgetAstrite: null },
  };

  it("keeps it while the pity is the same, drops only the per-1,000 part (never the gain) when it moved", () => {
    const same = linesAtPityNow(saved, targets, (t) => saved.pricedAt.pity[t as 1 | 2]);
    expect(same.map((l) => l.perThousand)).toEqual([0.81, 0.4, null]);
    const moved = linesAtPityNow(saved, targets, (t) => (t === 1 ? { pity: 55, guaranteed: false } : { pity: 0, guaranteed: false }));
    expect(moved.map((l) => l.perThousand)).toEqual([null, 0.4, null]);
    expect(moved[0]!.gain).toBe(0.07);
    expect(adviceLineText(moved[0]!)).toBe("+7.0% to C's damage");
    const lost5050 = linesAtPityNow(saved, targets, (t) => (t === 1 ? { pity: 10, guaranteed: true } : { pity: 0, guaranteed: false }));
    expect(lost5050[0]!.perThousand).toBeNull();
  });

  it("reads the pity the way the Advisor tab does: typed, else the history's, else 0 on a coin flip, capped", () => {
    const pools = [{ poolType: 1, pity5: 33, guaranteed: null }];
    expect(poolPityNow(1, pools, {})).toEqual({ pity: 33, guaranteed: false });
    expect(poolPityNow(1, pools, { "1": { pity: 5, guaranteed: true } })).toEqual({ pity: 5, guaranteed: true });
    expect(poolPityNow(2, pools, {})).toEqual({ pity: 0, guaranteed: false });
    expect(poolPityNow(1, [{ poolType: 1, pity5: 120, guaranteed: true }], {}).pity).toBe(MAX_PULLS_SINCE_LAST_FIVE);
  });
});
