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
  it("the best team can no longer be fielded, or a new one can: who has no weapon, or has one now", () => {
    const all = entry(2_400_000, T0);
    const bare = (e: LogEntry): LogEntry => ({ ...e, teams: e.teams.filter((t) => t.id !== "t-mine"), characters: e.characters.filter((c) => c.id !== "Bbb") });
    expect(sinceLastChange([all, bare(entry(2_400_000, T0 + MIN))], NAMES, T0 + 2 * MIN)).toMatchObject({ after: "2.00M", why: "Bbb wears no weapon now, so the old team can't be fielded." });
    expect(sinceLastChange([bare(all), entry(2_400_000, T0 + MIN)], NAMES, T0 + 2 * MIN)).toMatchObject({ after: "2.40M", why: "Bbb has a weapon now, so this team can be fielded." });
    const deleted = (e: LogEntry): LogEntry => ({ ...e, teams: e.teams.filter((t) => t.id !== "t-mine") });
    expect(sinceLastChange([all, deleted(entry(2_400_000, T0 + MIN))], NAMES, T0 + 2 * MIN)!.why).toBe("The old team is no longer among your teams.");
  });
  it("both teams rose: the reason is the one that rose past the other's", () => {
    const at = (mine: number, other: number, t: number, setting: string): LogEntry => {
      const a = account();
      a.characters.Ddd = { weapon: "GunOne", echoes: {}, buffs: {}, setting };
      if (t > T0) undress(a);
      const r = ranking({}, { teams: [teamRank("t-mine", mine), teamRank("wuwa_calc:other", other, ["Aaa", "Ddd", "Ccc"])], characters: ["Aaa", "Bbb", "Ccc", "Ddd"].map((id) => charRank(id, 1)) });
      return entryFromRanking(r, a, { at: t, build: "b", autoTeamBuffs: true }) as LogEntry;
    };
    const line = sinceLastChange([at(2_400_000, 2_000_000, T0, "a"), at(2_410_000, 3_000_000, T0 + MIN, "b")], NAMES, T0 + 2 * MIN)!;
    expect(line).toMatchObject({ lead: "Your best team is now Aaa · Ddd · Ccc, not Aaa · Bbb · Ccc:", why: "Ddd's build changed." });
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
