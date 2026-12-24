import { describe, expect, it } from "vitest";
import { entryFromRanking } from "../numbersLog/entry";
import type { LogEntry } from "../numbersLog/log";
import { account, charRank, ranking, T0, teamRank } from "../numbersLog/testAccount";
import { sinceLastChange } from "./sinceChange";

const NAMES = { character: (id: string) => id, weapon: (k: string | null) => k ?? "no weapon" };
const MIN = 60_000;
const teams = (first: number) => [teamRank("t-mine", first), teamRank("wuwa_calc:other", 2_000_000, ["Aaa", "Ddd", "Eee"])];
const entry = (first: number, at: number, change: (a: ReturnType<typeof account>) => void = () => {}, build = "b"): LogEntry => {
  const a = account();
  change(a);
  return entryFromRanking(ranking({}, { teams: teams(first), characters: [charRank("Aaa", 1), charRank("Bbb", 1), charRank("Ccc", 1)] }), a, { at, build, autoTeamBuffs: true }) as LogEntry;
};
const undress = (a: ReturnType<typeof account>): void => void (a.characters.Bbb!.echoes = {});

describe("sinceLastChange", () => {
  it("another team is the best one after a change: which, from what to what, and why", () => {
    const line = sinceLastChange([entry(2_400_000, T0), entry(1_500_000, T0 + MIN, undress)], NAMES, T0 + 2 * MIN);
    expect(line).toMatchObject({ lead: "Your best team is now Aaa · Ddd · Eee, not Aaa · Bbb · Ccc:", before: "2.40M", after: "2.00M", up: false });
    expect(line!.why).toBe("Bbb's build changed.");
  });
  it("the same team at another figure", () => {
    expect(sinceLastChange([entry(2_400_000, T0), entry(2_600_000, T0 + MIN, undress)], NAMES, T0 + 2 * MIN)).toMatchObject({ lead: "Aaa · Bbb · Ccc", before: "2.40M", after: "2.60M", up: true });
  });
  it("says nothing when the best team stands, the record is old, the app was updated, or there is one record", () => {
    const a = entry(2_400_000, T0);
    expect(sinceLastChange([a, entry(2_400_000, T0 + MIN, undress)], NAMES, T0 + 2 * MIN)).toBeNull();
    expect(sinceLastChange([a, entry(1_500_000, T0 + MIN, undress)], NAMES, T0 + 12 * MIN)).toBeNull();
    expect(sinceLastChange([a, entry(1_500_000, T0 + MIN, undress, "b2")], NAMES, T0 + 2 * MIN)).toBeNull();
    expect(sinceLastChange([a, { ...entry(1_500_000, T0 + MIN), importedAt: T0 }], NAMES, T0 + 2 * MIN)).toBeNull();
    expect(sinceLastChange([a], NAMES, T0)).toBeNull();
  });
});
