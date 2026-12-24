import { describe, expect, it } from "vitest";
import type { ResonatorPickRow } from "../weaponValue/selector";
import { compareSentence, isNewResonator, newResonatorFacts, newResonatorVerdict } from "./newResonator";

const row = (over: Partial<ResonatorPickRow>): ResonatorPickRow => ({ key: "Lily", status: "new", setUp: false, sequence: null, dupe: null, uplift: null, newTeams: null, ran: null, note: null, ...over });
const ran = { weapon: "Cadenza", refinement: 1, sequence: 0, approximated: true };

describe("newResonatorVerdict: what one copy of a resonator the account lacks would add, in words", () => {
  it("says so when no main DPS's best team gets better, and shows the closest pair with both figures", () => {
    const v = newResonatorVerdict(
      row({
        uplift: {
          gain: 0,
          mainDps: "Aemeath",
          with: { team: ["Lily", "Lynae", "Aemeath"], teamKey: "t273", dps: 269545.4 },
          base: { team: ["Lupa", "Lynae", "Aemeath"], teamKey: "t279", dps: 322302.2 },
        },
        newTeams: { count: 36, best: { team: ["Lily", "Lynae", "Aemeath"], teamKey: "t273", dps: 269545.4 }, top: [] },
        ran,
      }),
      "Lily",
    );
    expect(v.tone).toBe("none");
    expect(v.headline).toBe("Lily would not raise the best team of any main DPS you own.");
    expect(v.lines).toEqual([
      "Closest: Aemeath · Lily + Lynae does 269,545 DPS with Lily. Your best Aemeath team today, Aemeath · Lupa + Lynae, does 322,302 DPS: 19.6% more.",
      "Lily makes 36 more teams fieldable on your account.",
      "Run as one copy: S0 with Cadenza R1, wuwa_calc's best weapon for Lily that is not a signature.",
    ]);
  });

  it("names the main DPS, the rise and both teams when one does get better", () => {
    const v = newResonatorVerdict(
      row({
        uplift: {
          gain: 0.0561,
          mainDps: "Sigrika",
          with: { team: ["Lily", "Lucilla", "Sigrika"], teamKey: "t254", dps: 274382 },
          base: { team: ["Phrolova", "Qiuyuan", "Sigrika"], teamKey: "t239", dps: 259766 },
        },
        newTeams: { count: 1, best: null, top: [] },
        ran: { ...ran, weapon: "Lullaby", approximated: false },
      }),
      "Lily",
    );
    expect(v.tone).toBe("gain");
    expect(v.headline).toBe("Lily would raise your best Sigrika team by 5.6%.");
    expect(v.lines).toEqual([
      "Sigrika · Lily + Lucilla does 274,382 DPS with Lily. Your best Sigrika team today, Sigrika · Phrolova + Qiuyuan, does 259,766 DPS.",
      "Lily makes 1 more team fieldable on your account.",
      "Run as one copy: S0 with Lullaby R1.",
    ]);
  });

  it("gives the engine's own reason where there is no figure, and never a made-up one", () => {
    expect(newResonatorVerdict(row({ status: "no-teams", note: "wuwa_calc has no team with them" }), "Lily")).toEqual({ tone: "unknown", headline: "wuwa_calc has no team with Lily, so there is nothing to run.", lines: [] });
    expect(newResonatorVerdict(row({ status: "not-in-app" }), "Nobody").headline).toBe("Nobody is not in this app yet, so wuwa_calc's teams with Nobody can't be run here.");
    expect(newResonatorVerdict(row({ status: "error", note: "worker died" }), "Lily").headline).toBe("wuwa_calc could not run Lily's teams: worker died.");
    // on the account after all (set up between the advisor's run and this one): the advisor's own rows answer
    expect(newResonatorVerdict(row({ status: "owned" }), "Lily").tone).toBe("unknown");
    // nobody to pair with
    const none = newResonatorVerdict(row({ note: "no wuwa_calc team with them that the rest of your account can field" }), "Lily");
    expect(none).toEqual({ tone: "unknown", headline: "wuwa_calc has no team with Lily that the rest of your account can field.", lines: [] });
  });
});

describe("several side by side", () => {
  const team = (key: string, dps: number) => ({ team: [key, "Lynae", "Aemeath"], teamKey: `t-${key}`, dps });
  const candidate = (key: string, dps: number, gain: number, count = 3): ResonatorPickRow =>
    row({ key, newTeams: { count, best: team(key, dps), top: [] }, uplift: { gain, mainDps: "Aemeath", with: team(key, dps), base: team("Lupa", 300000) }, ran });
  const name = (key: string): string => key;

  it("the facts of one: the best team, what it does to a team of today, how many teams open", () => {
    expect(newResonatorFacts(candidate("Lily", 330000, 0.1))).toEqual(["Best team: Aemeath · Lily + Lynae, 330,000 DPS.", "Your best Aemeath team would rise by 10.0%.", "Opens 3 more teams."]);
    expect(newResonatorFacts(candidate("Lily", 200000, 0, 1)).slice(1)).toEqual(["Raises no best team you have today.", "Opens 1 more team."]);
    expect(newResonatorFacts(row({ status: "no-teams" }))).toEqual(["wuwa_calc has no team with Lily, so there is nothing to run."]);
  });

  it("one sentence: the strongest new team and the largest rise, by one or by two of them", () => {
    expect(compareSentence([candidate("Lily", 330000, 0.1), candidate("Anna", 200000, 0.02)], name)).toBe("Lily would be in the strongest new team, 330,000 DPS, and would raise your best Aemeath team most, by 10.0%.");
    expect(compareSentence([candidate("Lily", 330000, 0.01), candidate("Anna", 310000, 0.04)], name)).toBe("Lily would be in the strongest new team, 330,000 DPS. Anna would raise your best Aemeath team most, by 4.0%.");
    expect(compareSentence([candidate("Lily", 200000, 0), candidate("Anna", 210000, 0)], name)).toBe("Anna would be in the strongest new team, 210,000 DPS. None of them raises a best team you have today.");
    expect(compareSentence([row({ status: "no-teams" })], name)).toBe("wuwa_calc has no team with any of them that the rest of your account can field.");
  });
});

describe("who can be asked about as one new copy", () => {
  const row = (status: "not-owned" | "not-set-up" | "ok" | "maxed", kind: "resonator" | "weapon" = "resonator") => ({ status, characterKey: "Lucy", target: { kind } });
  it("a resonator not on the account, and one only opened in the calculator; no one with a build, no weapon", () => {
    expect([row("not-owned"), row("not-set-up"), row("ok"), row("maxed"), row("not-owned", "weapon"), row("not-set-up", "weapon")].map(isNewResonator)).toEqual([true, true, false, false, false, false]);
  });
});
