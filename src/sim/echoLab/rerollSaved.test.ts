// Wuthering Tools+ Echo Lab — what one resonator's re-roll advice rests on (the saved copy's key, rerollSaved.ts), shown
// on the public test account: an edit anywhere else on the account leaves the advice identical, an edit to the
// resonator's own record or to an echo they wear changes the key. And the slimmed copy reads the same on every page.
import { describe, expect, it } from "vitest";
import fixture from "./__fixtures__/echoLabAccount.json";
import { createLabSession, type LabAccount } from "./core";
import { rerollAdvice, type RerollAdviceResult } from "./rerollAdvice";
import { isSavedReroll, REROLL_SAVED_SCHEMA, rerollCharacterFingerprint, rerollSavedKey, savedRerollId, slimAdvice } from "./rerollSaved";
import { critKeepCheck, spendPlan, transducerRows } from "./transducerRank";
import { pickRerollFirst, planChips } from "./rerollPick";
import { adviceFor } from "./rerollLogStore";

const account = fixture as unknown as LabAccount;
const clone = (): LabAccount => JSON.parse(JSON.stringify(account));
const quiet = { yieldMs: 0 };
const WHO = "Galbrena";
const SLOT = 2;

/** an echo's first substat value, nudged (the record stays a valid echo) */
function nudgeEcho(a: LabAccount, echoId: string): void {
  const echo = a.echoes.find((e) => e.echoId === echoId);
  if (!echo) throw new Error(`no echo ${echoId} in the fixture`);
  const n = [1, 2, 3, 4, 5].find((i) => echo[`echoSubStatsType${i}`]);
  if (!n) throw new Error(`echo ${echoId} has no substat`);
  echo[`echoSubStatsValue${n}`] = Number(echo[`echoSubStatsValue${n}`]) + 0.1;
}

/** edits elsewhere on the account: none of them is read by Galbrena's advice */
// eslint-disable-next-line no-unused-vars -- the parameter of a function type
const ELSEWHERE: Array<[string, (a: LabAccount) => void]> = [
  [
    "another resonator's record (Cartethyia's talents, team-buff panel and weapon rank)",
    (a) => {
      const c = a.characters.Cartethyia;
      c.talents = { basic: 1, skill: 1, forte: 1, liberation: 1, intro: 1 };
      c.teamBuffs = { ...(c.teamBuffs ?? {}), selectedCharacter1: "Galbrena" };
      c.weapons = { ...(c.weapons ?? {}), [c.weapon]: { weaponLevel: "90", refinement: "5" } };
    },
  ],
  ["an echo another resonator wears (Cartethyia's slot 0)", (a) => nudgeEcho(a, "xtbwqikno2")],
  ["a spare echo nobody wears", (a) => nudgeEcho(a, "wuioo3uzo9")],
  ["a saved team with Galbrena in it", (a) => (a.teams = [{ id: "t-test", name: "Test team", characters: ["Galbrena", "Cartethyia", "Zani"] }])],
  ["the inventory's equipped map", (a) => delete (a.equipped as Record<string, unknown>).labstale001],
];

const adviceOn = (a: LabAccount, options = {}): Promise<RerollAdviceResult> => rerollAdvice(createLabSession(a), WHO, SLOT, options, quiet);
/** the advice without the run's cost counter (a memo hit reports 0 engine runs) */
const figures = (a: RerollAdviceResult): unknown => ({ ...a, scorings: 0 });

describe("What one resonator's re-roll advice rests on", () => {
  it(
    "is the same advice after an edit anywhere else on the account, and the saved copy's key does not move",
    async () => {
      const base = await adviceOn(clone());
      const key = rerollSavedKey(account, WHO, SLOT, {});
      for (const [what, edit] of ELSEWHERE) {
        const changed = clone();
        edit(changed);
        expect(rerollSavedKey(changed, WHO, SLOT, {}), what).toBe(key);
        expect(figures(await adviceOn(changed)), what).toEqual(figures(base));
      }
    },
    240_000,
  );

  it(
    "changes the key when the resonator's own record or an echo they wear changes, and the advice with it",
    async () => {
      const base = await adviceOn(clone());
      const key = rerollSavedKey(account, WHO, SLOT, {});
      // the echo in the slot itself
      const own = clone();
      nudgeEcho(own, "5vtv4cky74");
      expect(rerollSavedKey(own, WHO, SLOT, {})).not.toBe(key);
      expect(figures(await adviceOn(own))).not.toEqual(figures(base));
      // another of their echoes (the set and their stats around the slot)
      const other = clone();
      nudgeEcho(other, "9819cdpsri");
      expect(rerollSavedKey(other, WHO, SLOT, {})).not.toBe(key);
      // their own record
      const talents = clone();
      talents.characters[WHO].talents = { basic: 1, skill: 1, forte: 1, liberation: 1, intro: 1 };
      expect(rerollSavedKey(talents, WHO, SLOT, {})).not.toBe(key);
      // a slot pointing at another echo
      const moved = clone();
      moved.characters[WHO].echoes[SLOT] = { ...moved.characters[WHO].echoes[SLOT], echoId: "wuioo3uzo9" };
      expect(rerollSavedKey(moved, WHO, SLOT, {})).not.toBe(key);
    },
    120_000,
  );

  it("keeps the key through a filter set in the optimizer panel (nothing scored reads it)", () => {
    const panel = clone();
    panel.characters[WHO].optimizer = { ...(panel.characters[WHO].optimizer ?? {}), minStats: { CritRate: 70 } };
    expect(rerollCharacterFingerprint(panel, WHO)).toBe(rerollCharacterFingerprint(account, WHO));
  });

  it("keys every option the job is sent with: the ER need, keeping unknown Energy Regen, a line coming back", () => {
    const keys = [{}, { erNeed: 120 }, { erNeed: 130 }, { keepUnknownEr: true }, { canRepeat: false }, { keepUnknownEr: true, canRepeat: false }].map((o) =>
      rerollSavedKey(account, WHO, SLOT, o),
    );
    expect(new Set(keys).size).toBe(keys.length);
    // property order and an undefined field are the same question
    expect(rerollSavedKey(account, WHO, SLOT, { keepUnknownEr: true, canRepeat: false })).toBe(rerollSavedKey(account, WHO, SLOT, { canRepeat: false, keepUnknownEr: true, erNeed: undefined }));
    // another slot or resonator is another record
    expect(rerollSavedKey(account, WHO, 1, {})).not.toBe(keys[0]);
    expect(savedRerollId(keys[0])).not.toBe(savedRerollId(keys[1]));
  });
});

describe("The slimmed saved copy", () => {
  it(
    "reads the same on the Transducers tab, its spend plan and crit check, the Re-roll tab's chips and pick, and the re-roll log's advice of the time for every way to lock",
    async () => {
      const session = createLabSession(clone());
      const full: RerollAdviceResult[] = [];
      for (const [id, slot] of [
        ["Galbrena", 0],
        ["Galbrena", 2],
        ["Galbrena", 3],
        ["Zani", 1],
        ["Cartethyia", 4],
      ] as const) {
        try {
          full.push(await rerollAdvice(session, id, slot, { keepUnknownEr: true }, quiet));
        } catch {
          /* an echo of fewer than five lines: not one the tabs read */
        }
      }
      expect(full.length).toBeGreaterThanOrEqual(3);
      // through JSON, as the store hands it back
      const slim = full.map((a) => JSON.parse(JSON.stringify(slimAdvice(a))) as RerollAdviceResult);
      // every way to lock is kept: the re-roll log's sheet reads the plan for exactly the lines the player kept
      for (const a of slim) expect(a.allPlans.length).toBe(31);
      for (let i = 0; i < full.length; i++) {
        for (let mask = 0; mask < 31; mask++) {
          // 0 to 4 lines kept: the 31 ways to lock (keeping all five is no re-roll)
          const kept = full[i].lines.map((l) => l.field).filter((_, b) => mask & (1 << b));
          expect(adviceFor(slim[i], kept)).not.toBeNull();
          expect(adviceFor(slim[i], kept)).toEqual(adviceFor(full[i], kept));
        }
      }
      // every figure a page prints, with each row's advice named by its echo (the advice object itself is the copy)
      const read = (v: unknown): unknown => JSON.parse(JSON.stringify(v, (k, x) => (k === "advice" ? `${x.characterId}|${x.slot}` : x)));
      expect(transducerRows(slim).length).toBeGreaterThan(0);
      expect(read(transducerRows(slim))).toEqual(read(transducerRows(full)));
      expect(read(transducerRows(slim, { cost: 1, keep: 2 }, "percent"))).toEqual(read(transducerRows(full, { cost: 1, keep: 2 }, "percent")));
      for (const have of [0, 1, 5, 40]) expect(read(spendPlan(slim, have))).toEqual(read(spendPlan(full, have)));
      expect(read(critKeepCheck(slim))).toEqual(read(critKeepCheck(full)));
      // the Re-roll tab and the calculator panel read lines, plans and the recommended plan
      expect(pickRerollFirst(slim)?.slot).toBe(pickRerollFirst(full)?.slot);
      for (let i = 0; i < full.length; i++) {
        expect([...planChips(slim[i].lines, slim[i].recommended)]).toEqual([...planChips(full[i].lines, full[i].recommended)]);
        expect(slim[i]).toEqual(JSON.parse(JSON.stringify(full[i])));
      }
      const bytes = (v: unknown): number => JSON.stringify(v).length;
      const fullBytes = full.reduce((n, a) => n + bytes(a), 0) / full.length;
      const slimBytes = slim.reduce((n, a) => n + bytes({ v: 1, key: "x".repeat(60), advice: a }), 0) / slim.length;
      // 2026-11-28 on the fixture: about 21.1 KB an advice; the record adds only its key
      expect(slimBytes).toBeLessThan(fullBytes + 200);
    },
    240_000,
  );

  it("reads a torn or foreign record as a miss", () => {
    const advice = {
      characterId: WHO,
      slot: SLOT,
      base: 1,
      lines: [1, 2, 3, 4, 5].map((field) => ({ field, key: "ATK", worth: 0 })),
      plans: [{ lockedFields: [1], rerolledFields: [2, 3, 4, 5], bestOf: [0], expectedGain: 0 }],
      allPlans: [],
      assumptions: [],
      recommended: null,
    };
    const good = { v: REROLL_SAVED_SCHEMA, key: "k", advice };
    expect(isSavedReroll(good)).toBe(true);
    expect(isSavedReroll({ ...good, v: REROLL_SAVED_SCHEMA + 1 })).toBe(false);
    expect(isSavedReroll({ ...good, key: undefined })).toBe(false);
    expect(isSavedReroll({ ...good, advice: { ...advice, lines: advice.lines.slice(0, 3) } })).toBe(false);
    expect(isSavedReroll({ ...good, advice: { ...advice, plans: [{}] } })).toBe(false);
    expect(isSavedReroll({ ...good, advice: { ...advice, recommended: 3 } })).toBe(false);
    expect(isSavedReroll({ ...good, advice: null })).toBe(false);
    expect(isSavedReroll("{")).toBe(false);
  });
});
