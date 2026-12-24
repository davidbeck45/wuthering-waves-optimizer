// The one sentence about saved teams that are behind, and when it stays away (keptNotice.ts); the question's words.
import { beforeEach, describe, expect, it } from "vitest";
import { WUWA_CALC_COMMIT } from "../engine/engineCommit";
import { at, savedTeam } from "../followTeams/testAccount";
import { keptNotice, markHandledNow } from "./keptNotice";
import { readHandled } from "./syncNotice";
import { questionText, type SyncChoice } from "./syncState";
import { stampOrigin } from "./teamState";

/* eslint-disable @typescript-eslint/no-explicit-any */
const six = (): any => Object.fromEntries(["Aemeath", "Lynae", "Mornye", "Cartethyia", "Ciaccona", "Chisa"].map((k) => [k, at(6)]));
const read = (id: string, key: "t1" | "t2", over: any = {}): any => {
  const t = savedTeam(id, key);
  stampOrigin(t, six());
  return { ...t, ...over };
};
beforeEach(() => localStorage.clear());

describe("the notice's sentence", () => {
  it("names the account's change, an engine's update, or both, and never counts an edited team", () => {
    const now = { ...six(), Aemeath: at(5) };
    const a = read("a", "t1"), b = read("b", "t2");
    expect(keptNotice([a, b], six(), null)).toBeNull();
    expect(keptNotice([a, b], now, null)!.headline).toBe("1 of your saved teams from Team rankings is behind your account: Aemeath is S5 now.");
    expect(keptNotice([a], now, null)!.headline).toBe("Your saved team from Team rankings is behind your account: Aemeath is S5 now.");
    expect(keptNotice([{ ...a, duration: 1 }, b], now, null)).toBeNull();
    expect(keptNotice([a, { ...b, wuwaCalcCommit: "old" }], now, null)!.headline).toMatch(/^Both of your saved teams from Team rankings are behind: 1 read before its update of .*, 1 behind your account \(Aemeath is S5 now\)\.$/);
    expect(keptNotice([a, { ...b, wuwaCalcCommit: "old" }], six(), null)!.headline).toMatch(/^1 of your saved teams from Team rankings was read before its update of /);
  });

  it("stays away once handled, until something else moves", () => {
    const teams = [read("a", "t1"), read("b", "t2")];
    const now = { ...six(), Aemeath: at(5) };
    markHandledNow(teams, six());
    expect(readHandled(), "nothing left: the engine alone").toBe(WUWA_CALC_COMMIT);
    expect(keptNotice(teams, now, readHandled()), "the account moved after").not.toBeNull();
    markHandledNow(teams, now);
    expect(keptNotice(teams, now, readHandled())).toBeNull();
    expect(keptNotice(teams, { ...now, Chisa: at(0) }, readHandled())!.headline).toContain("Chisa is S0 now");
    expect(keptNotice([{ ...teams[0], wuwaCalcCommit: "old" }], six(), "e95d4e6"), "a newer engine").not.toBeNull();
  });
});

describe("the question's sentence", () => {
  const t = (id: string, over: Partial<SyncChoice> = {}): SyncChoice => ({ id, title: id, edited: false, unknown: false, ...over });
  const text = (teams: SyncChoice[], ids: string[], own = 0): string => questionText({ teams, own, spread: "your substats" }, new Set(ids));
  it("says changes are replaced only where there may be some", () => {
    expect(text([t("a"), t("b")], ["a", "b"])).toBe("Bring 2 teams up to date with your account, on your substats? You can undo it afterwards.");
    expect(text([t("a", { edited: true })], ["a"])).toContain("Changes you made to its actions, rotation time or enemy settings are replaced.");
    expect(text([t("a"), t("b", { unknown: true })], ["a", "b"], 1)).toContain("Changes you made to one team's actions, rotation time or enemy settings are replaced. 1 team you built or renamed is left alone.");
    expect(text([t("a", { edited: true })], [])).toBe("No team is ticked.");
  });
});
