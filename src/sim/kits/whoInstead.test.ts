import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isRosterCharacter } from "../display/names";
import { reasonFor } from "./insteadReasons";
import { teamsWith, type KitsFile } from "./kits";
import { helpedBy, whoInstead } from "./whoInstead";

const file = JSON.parse(readFileSync("src/sim/kits/data/kits.json", "utf8")) as KitsFile;
const team = teamsWith(file, "s0r1", "Aemeath", isRosterCharacter)[0]!;

describe("who instead", () => {
  it("names only teams the table holds beside the other two, against the shown team", () => {
    const slots = whoInstead(file, "s0r1", team, isRosterCharacter, () => false, 99);
    expect(slots.map((s) => s.out)).toEqual(team.members);
    expect(slots.flatMap((s) => s.rows).length).toBeGreaterThan(3);
    for (const s of slots) {
      const stay = team.members.filter((m) => m !== s.out).map((m) => m.name);
      expect(new Set(s.rows.map((r) => r.member.name)).size).toBe(s.rows.length);
      for (const r of s.rows) {
        expect(r.team.members.map((m) => m.name).sort()).toEqual([...stay, r.member.name].sort());
        expect(teamsWith(file, "s0r1", stay[0]!, isRosterCharacter)).toContainEqual(r.team);
        expect(r.vs).toBeCloseTo(r.team.dps / team.dps - 1, 10);
      }
    }
  });
  it("keeps the two who stay at their sequence and rank: a Team Cost that raises the main DPS is not a reason for the newcomer", () => {
    for (const cost of ["s6r1mdps", "s3r1mdps", "s6r5"])
      for (const t of teamsWith(file, cost, "Anna", isRosterCharacter).slice(0, 6))
        for (const s of whoInstead(file, cost, t, isRosterCharacter, () => false, 99))
          for (const r of s.rows)
            for (const m of t.members.filter((x) => x !== s.out)) expect(r.team.members).toContainEqual(expect.objectContaining({ name: m.name, sequence: m.sequence, rank: m.rank }));
  });
  it("puts the account's own first and counts what it leaves out", () => {
    const all = whoInstead(file, "s0r1", team, isRosterCharacter, () => false, 99);
    const slot = all.findIndex((s) => s.rows.length > 2);
    const last = all[slot]!.rows.at(-1)!.member.name;
    const cut = whoInstead(file, "s0r1", team, isRosterCharacter, (m) => m.name === last, 2)[slot]!;
    expect(cut.rows[0]).toMatchObject({ member: { name: last }, owned: true });
    expect(cut.rows[1]!.member.name).toBe(all[slot]!.rows[0]!.member.name);
    expect(cut.more).toBe(all[slot]!.rows.length - 2);
  });
  it("gives the Buff finder's row as the reason, none for a main DPS and none for a name it does not know", () => {
    const rows = whoInstead(file, "s0r1", team, isRosterCharacter, () => false, 99).flatMap((s) => s.rows);
    const texts = rows.flatMap((r) => {
      const to = helpedBy(r);
      return to ? [reasonFor(file.kits, r.member, { name: to.name, appKey: to.appKey, label: to.name })] : [];
    });
    expect(texts.filter(Boolean).length).toBeGreaterThan(texts.length / 2);
    for (const t of texts) if (t) expect(t).toMatch(/^(up to )?\+[\d.]+.*, which (fits|reaches) /);
    expect(helpedBy({ member: { ...team.members[0]!, main: true }, team: { ...team, members: team.members.map((m, i) => ({ ...m, main: i === 0 })) } })).toBeNull();
    expect(reasonFor(file.kits, { appKey: "Nobody", sequence: 0 }, { name: "Aemeath", appKey: "Aemeath", label: "Aemeath" })).toBeNull();
  });
});
