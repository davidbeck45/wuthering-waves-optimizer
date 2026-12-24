// Wuthering Tools+ — /today's reads of what the account's pages saved (accountReads.ts, accountFingerprint.ts)
import { describe, expect, it } from "vitest";
import type { InvestItem } from "../account/investPlan";
import { isSetUp } from "../myRankings/rankRoster";
import { CHECK_KEY } from "../endgame/useToa";
import { changeText, earlierLineOf, investByOf, investLineOf, readToaCheck, stillAhead, TOA_CHECK_KEY, toaLineOf, topItems } from "./accountReads";
import { isSetUpCharacter } from "./accountFingerprint";

const item = (id: string, gain: number, team: number | null, over: Partial<InvestItem> = {}): InvestItem =>
  ({
    id,
    characterId: id.split(":")[0],
    kind: "sequence",
    label: "S3",
    from: "S2",
    to: "S3",
    rotation: "r",
    base: 1,
    avgDamage: 1,
    gain,
    team: team == null ? null : { teamId: "t", teamName: "T", characterIds: [], base: 1, avgDamage: 1, gain: team },
    teamNote: null,
    ...over,
  }) as InvestItem;

const SAVED_AT = Date.UTC(2026, 11, 6, 3, 0);

describe("investLineOf: the 'For your account' card's state", () => {
  it("shows nothing at all for an account with no set-up character", () => {
    expect(investLineOf(0, undefined)).toEqual({ state: "none" });
    expect(investLineOf(0, { plan: { items: [item("Aemeath:s", 0.1, 0.05)] }, savedAt: SAVED_AT })).toEqual({ state: "none" });
  });
  it("is reading until the saved read answers", () => {
    expect(investLineOf(3, undefined)).toEqual({ state: "reading" });
  });
  it("a plan saved for this account: the top three by team gain, with when it was worked out", () => {
    const items = [item("A:s", 0.2, 0.01), item("B:s", 0.05, 0.04), item("C:s", 0.3, null), item("D:s", 0.01, 0.03), item("E:s", 0.01, 0.002)];
    const line = investLineOf(5, { plan: { items }, savedAt: SAVED_AT });
    expect(line.state).toBe("ok");
    if (line.state !== "ok") return;
    expect(line.savedAt).toBe(SAVED_AT);
    expect(line.rows.map((r) => [r.characterId, r.gain, r.scope])).toEqual([
      ["B", 0.04, "team"],
      ["D", 0.03, "team"],
      ["A", 0.01, "team"],
    ]);
    expect(line.rows[0].to).toBe("/account?focus=B");
  });
  it("by own damage when /account ranks that way", () => {
    const items = [item("A:s", 0.2, 0.01), item("B:s", 0.05, 0.04), item("C:s", 0.3, null)];
    const line = investLineOf(3, { plan: { items }, savedAt: SAVED_AT }, "own");
    expect(line.state === "ok" && line.rows.map((r) => r.characterId)).toEqual(["C", "A", "B"]);
  });
  it("items without a team figure come after the team ones, by their own gain", () => {
    const rows = topItems([item("A:s", 0.5, null), item("B:s", 0.01, 0.02)]);
    expect(rows.map((r) => [r.characterId, r.scope])).toEqual([
      ["B", "team"],
      ["A", "own"],
    ]);
  });
  it("no plan saved for the account as it is now (never worked out, or before a change): the way in, no figure", () => {
    expect(investLineOf(4, null)).toEqual({ state: "missing" });
  });
  it("a broken read is a miss, and broken items are skipped", () => {
    expect(investLineOf(4, { plan: { items: "x" as unknown as InvestItem[] }, savedAt: SAVED_AT })).toEqual({ state: "missing" });
    expect(investLineOf(4, { plan: { items: [] }, savedAt: Number.NaN })).toEqual({ state: "missing" });
    const line = investLineOf(4, { plan: { items: [null as unknown as InvestItem, item("A:s", Number.NaN, null), item("B:s", 0.02, null)] }, savedAt: SAVED_AT });
    expect(line.state === "ok" && line.rows.map((r) => r.characterId)).toEqual(["B"]);
  });
  it("a saved plan with nothing left to gain says so", () => {
    expect(investLineOf(4, { plan: { items: [item("A:s", 0.0001, 0.0001)] }, savedAt: SAVED_AT })).toEqual({ state: "nothing", savedAt: SAVED_AT });
  });
});

describe("earlierLineOf: the last list, after a change to the account", () => {
  const held = (over: object = {}) => ({ weapon: "W1", weapons: { W1: { refinement: 1 } }, resonanceChains: { S1: { isEnabled: true }, S2: { isEnabled: true } }, ...over });
  it("keeps the steps still ahead and says it is from before", () => {
    const line = earlierLineOf({ plan: { items: [item("A:s", 0.2, 0.01), item("B:s", 0.05, 0.04)] }, savedAt: SAVED_AT }, { A: held(), B: held({ resonanceChains: { S1: { isEnabled: true }, S2: { isEnabled: true }, S3: { isEnabled: true } } }) });
    expect(line).toMatchObject({ state: "ok", before: true, savedAt: SAVED_AT });
    expect(line?.state === "ok" && line.rows.map((r) => r.characterId)).toEqual(["A"]);
  });
  it("is nothing for another account, for none kept, and when every step was taken", () => {
    const last = { plan: { items: [item("A:s", 0.2, 0.01), item("B:s", 0.05, 0.04), item("C:s", 0.05, 0.04)] }, savedAt: SAVED_AT };
    expect(earlierLineOf(last, { A: held() })).toBeNull();
    expect(earlierLineOf(null, { A: held() })).toBeNull();
    expect(earlierLineOf({ plan: { items: [item("A:s", 0.2, 0.01)] }, savedAt: SAVED_AT }, { A: held({ resonanceChains: {} }) })).toBeNull();
  });
  it("a weapon step stands until that weapon is worn, a refinement while its weapon is worn below that rank", () => {
    const step = (kind: string, weaponKey: string, refinement: number) => item("A:x", 0.1, 0.1, { kind: kind as InvestItem["kind"], weaponKey, refinement });
    expect(stillAhead(step("weapon", "W2", 1), { A: held() })).toBe(true);
    expect(stillAhead(step("weapon", "W1", 1), { A: held() })).toBe(false);
    expect(stillAhead(step("refine", "W1", 2), { A: held() })).toBe(true);
    expect(stillAhead(step("refine", "W1", 2), { A: held({ weapons: { W1: { refinement: 2 } } }) })).toBe(false);
    expect(stillAhead(step("refine", "W2", 2), { A: held() })).toBe(false);
    expect(stillAhead(step("substat", "", 0), { A: held() })).toBe(true);
    expect(stillAhead(step("substat", "", 0), { A: { weapon: "" } })).toBe(false);
  });
});

describe("changeText", () => {
  it("names each kind of step the way /account tags it", () => {
    expect(changeText({ kind: "sequence", label: "S3", from: "S2", to: "S3" })).toBe("Sequence 3");
    expect(changeText({ kind: "refine", label: "R2", from: "Stringmaster R1", to: "Stringmaster R2" })).toBe("Stringmaster R1 → R2");
    expect(changeText({ kind: "weapon", label: "Stringmaster R1", from: "Variation R5", to: "Stringmaster R1" })).toBe("Switch to Stringmaster R1");
    expect(changeText({ kind: "substat", label: "Crit Rate +7.5%", from: "an echo line", to: "one more Crit Rate roll" })).toBe("Crit Rate roll");
  });
});

describe("investByOf", () => {
  it("reads /account's Rank by choice, team by default", () => {
    expect(investByOf(null)).toBe("team");
    expect(investByOf("{bad")).toBe("team");
    expect(investByOf(JSON.stringify({ investBy: "own" }))).toBe("own");
    expect(investByOf(JSON.stringify({ investBy: "team" }))).toBe("team");
  });
});

describe("isSetUpCharacter", () => {
  it("is the ranking's own isSetUp, without its engine import", () => {
    for (const c of [undefined, {}, { weapon: "" }, { weapon: "x" }, { weapon: { id: 1 } }]) expect(isSetUpCharacter(c)).toBe(isSetUp(c as never));
  });
});

describe("toaLineOf: the Tower check's last answer on Today's Endgame card", () => {
  const AT = Date.UTC(2026, 11, 5, 20, 0);
  const r = (floorId: string, seconds: number | null, error?: string) => ({ floorId, teamId: "t", seconds, error });
  it("this season's check: floors a team beats the clock on, of the floors timed, and when", () => {
    const check = { season: 42, computedAt: AT, results: [r("f1", 120), r("f1", null), r("f2", null), r("f3", 290), r("f4", 10, "engine failed")] };
    expect(toaLineOf({ ...check, fp: "A" }, 42, () => "A")).toEqual({ state: "current", cleared: 2, floors: 4, computedAt: AT });
  });
  it("no count for a check made on another state of the account, or kept before checks named their account (journeys J1)", () => {
    const check = { season: 42, computedAt: AT, results: [r("f1", 120)] };
    expect(toaLineOf({ ...check, fp: "A" }, 42, () => "B")).toEqual({ state: "changed" });
    expect(toaLineOf({ ...check, fp: null }, 42, () => "A")).toEqual({ state: "changed" });
    expect(toaLineOf(check, 42, () => "A")).toEqual({ state: "changed" });
    expect(toaLineOf({ ...check, fp: "A" }, 42, () => null)).toEqual({ state: "changed" });
  });
  it("an older season's check asks for a new one", () => {
    expect(toaLineOf({ season: 41, computedAt: AT, results: [r("f1", 100)] }, 42)).toEqual({ state: "old", season: 42 });
  });
  it("nothing when there is no check, the season is unknown, or the check is broken", () => {
    expect(toaLineOf(null, 42)).toEqual({ state: "none" });
    expect(toaLineOf({ season: 42, computedAt: AT, results: [r("f1", 100)] }, null)).toEqual({ state: "none" });
    expect(toaLineOf({ season: "42", computedAt: AT, results: [] }, 42)).toEqual({ state: "none" });
    expect(toaLineOf({ season: 42, computedAt: AT, results: "x" }, 42)).toEqual({ state: "none" });
    expect(toaLineOf({ season: 42, computedAt: Number.NaN, results: [r("f1", 100)] }, 42)).toEqual({ state: "none" });
    expect(toaLineOf({ season: 42, computedAt: AT, results: [] }, 42)).toEqual({ state: "none" });
  });
});

describe("readToaCheck: the kept Tower check, read without the endgame page's code", () => {
  const store = (v: string | null) => ({ getItem: (k: string) => (k === CHECK_KEY ? v : null) });
  it("reads the key /endgame writes", () => {
    expect(TOA_CHECK_KEY).toBe(CHECK_KEY);
  });
  it("reads a kept check, and nothing from junk, an older shape or a storage that throws", () => {
    const check = { key: "k", season: 41, computedAt: 1, results: [] };
    expect(readToaCheck(store(JSON.stringify({ v: 1, check })))).toEqual({ ...check, fp: null });
    expect(readToaCheck(store(JSON.stringify({ v: 1, check, fp: "A" })))).toEqual({ ...check, fp: "A" });
    expect(readToaCheck(store("{not json"))).toBeNull();
    expect(readToaCheck(store(JSON.stringify({ v: 0, check })))).toBeNull();
    expect(readToaCheck(store(JSON.stringify({ v: 1, check: { season: 41 } })))).toBeNull();
    expect(readToaCheck(store(null))).toBeNull();
    expect(readToaCheck(null)).toBeNull();
    expect(
      readToaCheck({
        getItem: () => {
          throw new Error("SecurityError");
        },
      }),
    ).toBeNull();
  });
});
