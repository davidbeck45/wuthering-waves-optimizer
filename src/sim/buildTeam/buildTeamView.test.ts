// Wuthering Tools+ "Build it for me" — the page's view model: deltas, the layout's cost groups, the buffs switched on
// in words, and the notes a result card explains itself with.
import { describe, expect, it } from "vitest";
import { setLabel } from "../echoLab/echoLabView";
import { bestSaveTicks, buffDefaultNames, conflictText, defaultSaveSlots, deltaText, deltaTone, erBand, layoutGroups, makeActiveLabels, membersAsTicked, openBuildsText, resultNotes, roleLine, setName, shareConflicts, teamChangeNote, teamTickNote, teammatesNote, undoConfirm, undoDoneText, worthSaving } from "./buildTeamView";
import { parseMainStats, type MemberPlan } from "./rileyPlan";
import { memberAfter, type MemberOutcome } from "./buildTeam";

const plan = (over: Partial<MemberPlan> = {}): MemberPlan => ({
  characterId: "Aemeath",
  source: "riley",
  mainDps: true,
  share: 0.87,
  dps: 318292,
  sets: [{ key: "TrailblazingStar", pieces: 5 }],
  setsLabel: "Trailblazing Star 5pc",
  mainEcho: { name: "Sigillum", keys: ["Sigillum", "PhantomSigillum"] },
  mainStats: parseMainStats("43311 CD ATK Fusion atk atk"),
  erNeed: 115.11,
  erSetBy: "loop",
  note: "My build",
  unmapped: [],
  ...over,
});

const outcome = (over: Partial<MemberOutcome> = {}): MemberOutcome => ({
  slot: 0,
  characterId: "Aemeath",
  status: "ok",
  otherSetEchoes: 0,
  objective: { label: "Team rotation", source: "team", actions: 18 },
  constraints: null,
  before: { value: 7974124, menuEr: 110.8, withRunBuffs: null },
  after: { value: 7857736, optimizerValue: 7857736, menuEr: 116, picks: [] },
  erFloor: 115.2,
  erMet: true,
  erUnreachable: false,
  mainEchoFallback: false,
  relaxed: "plan",
  keptCurrent: false,
  sameEchoes: false,
  setsWorn: { TrailblazingStar: 5 },
  meetsPlanSets: true,
  buffDefaults: [],
  combos: 11200,
  fromBuild: { id: null, name: "Default build", source: "active" },
  draft: {},
  ...over,
});

describe("build-team view model", () => {
  it("formats deltas and their tone", () => {
    expect(deltaText(100, 103.2)).toBe("+3.2%");
    expect(deltaText(100, 98.5)).toBe("−1.5%");
    expect(deltaText(100, 100.01)).toBe("±0%");
    expect(deltaTone(100, 103)).toBe("up");
    expect(deltaTone(100, 99)).toBe("down");
    expect(deltaTone(0, 5)).toBe("flat");
  });

  it("groups the layout by cost with short stat names", () => {
    expect(layoutGroups(plan())).toEqual([
      { cost: 4, stats: ["Crit DMG"] },
      { cost: 3, stats: ["ATK%", "Fusion"] },
      { cost: 1, stats: ["ATK%", "ATK%"] },
    ]);
    expect(layoutGroups(plan({ mainStats: parseMainStats("43311 HP ER ER hp hp") }))[1]).toEqual({ cost: 3, stats: ["ER", "ER"] });
  });

  it("names the buffs it switched on", () => {
    expect(buffDefaultNames(["SongofFeatheredTrace5SetChongming"])).toEqual(["Song of Feathered Trace 5pc (Chongming)"]);
    // the game's name for a Sonata, as Echo Lab and Set lab print it: these pages tell you what to wear
    expect(buffDefaultNames(["HavocEclipse5SetHavoc"])).toEqual(["Sun-sinking Eclipse 5pc (Havoc)"]);
    expect(setName("HavocEclipse")).toBe("Sun-sinking Eclipse");
    expect(setName("HavocEclipse")).toBe(setLabel("HavocEclipse"));
    expect(setName("MoonlitClouds")).toBe("Moonlit Clouds");
    expect(setName("NotASet")).toBe("NotASet");
    expect(buffDefaultNames(["PactofNeonlightLeap"])).toEqual(["Pact of Neonlight Leap"]);
    expect(buffDefaultNames(["FlamingClawprintLiberation"])).toEqual(["Flaming Clawprint (Liberation)"]);
    expect(buffDefaultNames(["Sigillum:Sigillum"])).toEqual(["Sigillum's buff"]);
  });

  it("explains a damage loss that buys the ER the loop needs", () => {
    const notes = resultNotes(outcome(), plan());
    expect(notes[0]!.text).toMatch(/4\.4 points short of the 115\.2%/);
    expect(erBand(outcome())).toBe("met");
    expect(erBand(outcome({ erMet: false }))).toBe("short");
    expect(erBand(outcome({ erFloor: null }))).toBe("none");
  });

  it("says when the plan was relaxed, the floor is out of reach, or the echoes are the same", () => {
    const relaxed = resultNotes(outcome({ relaxed: "mainStats", shortfall: [{ cost: 3, stats: ["Glacio"], need: 2, have: 1 }], before: { value: 1, menuEr: 130, withRunBuffs: null }, after: { value: 1.1, optimizerValue: 1.1, menuEr: 130, picks: [] } }), plan());
    expect(relaxed.some((n) => /3-cost Glacio DMG/.test(n.text) && /any main stat/.test(n.text))).toBe(true);
    const unreachable = resultNotes(outcome({ erMet: false, erUnreachable: true, erFloor: 240 }), plan());
    expect(unreachable[0]!.tone).toBe("error");
    // what the search does, no more: pass 2 looks at the strictest level that fills, among the echoes the run may use
    expect(unreachable[0]!.text).toMatch(/with the echoes this run can use/);
    expect(unreachable[0]!.text).toMatch(/the most ER found; damage decided/);
    expect(unreachable[0]!.text).not.toMatch(/your echoes allow/);
    // with the plan's sets off the search looked at every set: there are no "these sets" to name
    expect(unreachable[0]!.text).toMatch(/^No build reaches/);
    const inSets = resultNotes(outcome({ erMet: false, erUnreachable: true, erFloor: 240, constraints: { allowedSets: ["RejuvenatingGlow"] } as MemberOutcome["constraints"] }), plan());
    expect(inSets[0]!.text).toMatch(/^No build of these sets reaches 240\.0%/);
    // the search read the build as meeting the floor and the character screen says no: nothing searched for the most ER
    const misread = resultNotes(outcome({ erMet: false, erUnreachable: false, erFloor: 230 }), plan());
    expect(misread[0]!.tone).toBe("error");
    expect(misread[0]!.text).toMatch(/^Short of 230\.0% Energy Regen on the resonator screen/);
    expect(misread[0]!.text).not.toMatch(/most ER found|No build/);
    const same = resultNotes(outcome({ sameEchoes: true, keptCurrent: true, buffDefaults: ["PactofNeonlightLeap"] }), plan());
    expect(same.some((n) => /Same echoes/.test(n.text))).toBe(true);
  });

  it("ticks a build worth saving: better, or worse only to meet an ER floor today's build misses", () => {
    expect(worthSaving(outcome())).toBe(true); // −1.5 % that buys 115.2 % ER from 110.8 %
    expect(worthSaving(outcome({ before: { value: 100, menuEr: 120, withRunBuffs: null }, after: { value: 95, optimizerValue: 95, menuEr: 121, picks: [] } }))).toBe(false); // floor already met: just worse
    expect(worthSaving(outcome({ before: { value: 100, menuEr: 120, withRunBuffs: null }, after: { value: 101, optimizerValue: 101, menuEr: 121, picks: [] } }))).toBe(true);
    expect(worthSaving(outcome({ sameEchoes: true, before: { value: 100, menuEr: 120, withRunBuffs: null }, after: { value: 100, optimizerValue: 100, menuEr: 120, picks: [] } }))).toBe(false);
    expect(worthSaving(outcome({ sameEchoes: true, before: { value: 100, menuEr: 120, withRunBuffs: null }, after: { value: 103, optimizerValue: 103, menuEr: 120, picks: [] } }))).toBe(true);
    expect(worthSaving(outcome({ status: "noLoadout", draft: null }))).toBe(false);
    const worse = resultNotes(outcome({ before: { value: 100, menuEr: 120, withRunBuffs: null }, after: { value: 95, optimizerValue: 95, menuEr: 121, picks: [] } }), plan());
    expect(worse[0]!.text).toMatch(/Scores less than the build worn today/);
  });

  it("never leaves a teammate on a build whose echoes a ticked build takes, and names the echoes otherwise", () => {
    const echo = (id: string, sharedWith: string[] = []) => ({ echo: { echoId: id, echo: "Sigillum" }, source: (sharedWith.length ? "teammate" : "own") as "teammate" | "own", wornBy: sharedWith, sharedWith });
    const carry = outcome({ characterId: "Aemeath", after: { value: 110, optimizerValue: 110, menuEr: 120, picks: [echo("e1", ["Lynae"]), echo("e2")] }, before: { value: 100, menuEr: 120, withRunBuffs: null } });
    // Lynae's new build is a little worse (she gave e1 away): on her own she would stay unticked
    const support = outcome({ slot: 1, characterId: "Lynae", after: { value: 95, optimizerValue: 95, menuEr: 130, picks: [echo("e3")] }, before: { value: 100, menuEr: 130, withRunBuffs: null } });
    expect(worthSaving(support)).toBe(false);
    expect(defaultSaveSlots([carry, support])).toEqual([true, true]);
    // the player unticks her anyway: the save bar names what the team would wear twice
    const conflicts = shareConflicts([carry, support], new Set(["Aemeath"]));
    expect(conflicts).toEqual([{ characterId: "Aemeath", echoId: "e1", echo: "Sigillum", teammate: "Lynae" }]);
    expect(conflictText(conflicts)).toMatch(/^Lynae's build in this team keeps an echo a new build takes/);
    expect(shareConflicts([carry, support], new Set(["Aemeath", "Lynae"]))).toEqual([]);
  });

  it("only credits switched-on buffs when the number moved", () => {
    const flat = resultNotes(outcome({ sameEchoes: true, buffDefaults: ["PactofNeonlightLeap"], before: { value: 100, menuEr: 130, withRunBuffs: null }, after: { value: 100, optimizerValue: 100, menuEr: 130, picks: [] } }), plan());
    expect(flat.some((n) => /this team's best build is the one you wear/.test(n.text))).toBe(true);
    const moved = resultNotes(outcome({ sameEchoes: true, buffDefaults: ["PactofNeonlightLeap"], before: { value: 100, menuEr: 130, withRunBuffs: null }, after: { value: 103, optimizerValue: 103, menuEr: 130, picks: [] } }), plan());
    expect(moved.some((n) => /the change is the set or main-echo buffs/.test(n.text))).toBe(true);
  });

  it("reads the role from Riley's share", () => {
    expect(roleLine({ mainDps: true, share: 0.87 })).toBe("Main DPS · 87% of team DPS");
    expect(roleLine({ mainDps: false, share: 0.0127 })).toBe("Support · 1.3% of team DPS");
    expect(roleLine({ mainDps: false, share: null })).toBe("Support");
  });
});

describe("Undo's words", () => {
  const f = (characterId: string, fate: "restore" | "remove" | "keep" | "gone", why?: string) => ({ characterId, name: "Account plan", buildId: `b-${characterId}`, fate, why });
  const builds = (n: number): string => `${n} Account plan build${n === 1 ? "" : "s"}`;

  it("the confirm lists what it will remove, as it always did, when nothing changed", () => {
    const out = undoConfirm([f("Aemeath", "restore"), f("Chisa", "restore")], builds, "put every pin back");
    expect(out.message).toBe("Remove the 2 Account plan builds and put every pin back?");
    expect(out.items).toEqual(["Aemeath: “Account plan”", "Chisa: “Account plan”"]);
  });

  it("names a member by the short name the page uses, not \"Yangyang: Xuanling: …\" (check-teamtools)", () => {
    expect(undoConfirm([f("YangyangXuanling", "restore")], builds, "put every pin back").items).toEqual(["Xuanling: “Account plan”"]);
  });

  it("says before the tap which builds stay", () => {
    const out = undoConfirm([f("Aemeath", "restore"), f("Chisa", "keep", "it is the active build now"), f("Lucilla", "gone")], builds, "put every pin back");
    expect(out.message).toBe("Remove 1 of the 2 Account plan builds and put their pins back? The ones marked below changed after the save, so they stay.");
    expect(out.items).toEqual(["Chisa: “Account plan” stays (it is the active build now)", "Aemeath: “Account plan”"]);
  });

  it("says so when nothing can be removed, not that it will remove them", () => {
    const out = undoConfirm([f("Aemeath", "keep", "it is the active build now")], builds, "put every pin back");
    expect(out.message).toMatch(/^The 1 Account plan build can't be removed: it changed after the save/);
    expect(undoConfirm([f("Aemeath", "keep", "x"), f("Chisa", "keep", "x")], builds, "put every pin back").message).toMatch(/^None of the 2 Account plan builds can be removed: each one changed/);
  });

  it("after: all back, all removed, or partly with who stayed and who now shares an echo", () => {
    const removed = [{ characterId: "Aemeath", name: "x" }];
    expect(undoDoneText({ kind: "exact", removed, kept: [], clashes: [] })).toEqual({ text: "Undone: 1 build removed and everything put back as it was.", tone: "success" });
    expect(undoDoneText({ kind: "partial", removed, kept: [], clashes: [] })).toEqual({ text: "Undone: 1 build removed.", tone: "success" });
    const partly = undoDoneText({ kind: "partial", removed, kept: [{ characterId: "Chisa", why: "it is the active build now" }], clashes: [{ kept: "Chisa", wearer: "Aemeath" }] });
    expect(partly.tone).toBe("warning");
    expect(partly.text).toBe("Partly undone: 1 removed; kept Chisa (it is the active build now). Chisa and Aemeath now wear the same echo: their builds share it.");
    // by the name the question before it used, not the calculator's ("Rover Aero (Male)")
    expect(undoDoneText({ kind: "partial", removed, kept: [{ characterId: "RoverAeroMale", why: "it is the active build now" }], clashes: [] }).text).toBe("Partly undone: 1 removed; kept Aero Rover (it is the active build now).");
  });
});

describe("a figure a teammate's new build moves", () => {
  const moved = (own: number, withTeam: number | null) => outcome({ after: { value: own, optimizerValue: own, menuEr: 116, picks: [], withTeam } });

  it("says what it reads with only this build changed", () => {
    expect(teammatesNote(moved(411_439, 325_504))).toBe("411K with only this build changed: the rest is the team's other new builds.");
    expect(resultNotes(moved(411_439, 325_504), plan())[0]).toEqual({ tone: "info", text: "411K with only this build changed: the rest is the team's other new builds." });
  });

  it("says nothing when the two agree or there is no team total", () => {
    expect(teammatesNote(moved(100, 100))).toBeNull();
    expect(teammatesNote(moved(100, null))).toBeNull();
    expect(teammatesNote(outcome({ after: null }))).toBeNull();
  });

  it("whether a build is worth saving stays on the member's own change: a teammate's gain is not theirs", () => {
    const same = (own: number, withTeam: number) => outcome({ sameEchoes: true, before: { value: 100, menuEr: 120, withRunBuffs: null }, after: { value: own, optimizerValue: own, menuEr: 120, picks: [], withTeam } });
    expect(worthSaving(same(100, 130))).toBe(false);
    expect(worthSaving(same(103, 90))).toBe(true);
  });
});

describe("a build short of five echoes", () => {
  const withPicks = (costs: number[], over: Partial<MemberOutcome> = {}) => outcome({ after: { value: 100, optimizerValue: 100, menuEr: 116, picks: costs.map((type) => ({ echo: { type } })) as never, withTeam: null }, ...over });
  const texts = (m: MemberOutcome) => resultNotes(m, plan()).map((n) => n.text);

  it("says so when a slot stays empty, and whether the cost limit is why", () => {
    expect(texts(withPicks([4, 4, 3, 1]))).toContain("Holds 4 echoes, not 5: they already cost the full 12, so nothing fits the empty slot.");
    expect(texts(withPicks([4, 3, 1, 1]))).toContain("Holds 4 echoes, not 5: nothing spare fits the empty slot under the 12 cost limit.");
    expect(texts(withPicks([4]))).toContain("Holds 1 echo, not 5: nothing spare fits the empty slot under the 12 cost limit.");
    expect(texts(withPicks([4, 3, 3, 1, 1])).join()).not.toContain("not 5");
  });

  it("says when a slot holds an echo of another set", () => {
    expect(texts(withPicks([4, 3, 3, 1, 1], { otherSetEchoes: 1 }))).toContain("One slot holds an echo from outside the plan's sets: too few of them were free to fill the build.");
    expect(texts(withPicks([4, 3, 3, 1, 1], { otherSetEchoes: 2 }))).toContain("2 slots hold echoes from outside the plan's sets: too few of them were free to fill the build.");
    expect(texts(withPicks([4, 3, 3, 1, 1])).join()).not.toContain("outside the plan's sets");
  });
});

describe("the review under the Save's ticks", () => {
  const built = (slot: number, withTeam: number | null = null) => outcome({ slot, characterId: `C${slot}`, after: { value: 100, optimizerValue: 100, menuEr: 116, picks: [], withTeam } });
  const skipped = outcome({ slot: 2, characterId: "C2", status: "skipped", draft: null, after: null });

  it("every member reads their part of the ticked total, so the cards add up to the headline", () => {
    const members = [built(0, 500), built(1, 300), skipped];
    const out = membersAsTicked(members, [true, false, false], [640, 280, 0]);
    expect(out.map((m) => m.after?.withTeam ?? null)).toEqual([640, 280, null]);
    expect(out[2]).toBe(skipped);
    expect(members[0]!.after!.withTeam).toBe(500); // the run's own result is not touched
  });

  it("an unticked member reads the build the Save leaves them, beside the ticked builds, and says so (hunt 2: Chisa read 484K, saved 386K)", () => {
    // Xuanling · Suisui + Chisa: Chisa's new build is her echoes of today (484K alone); Suisui's ticked build leaves
    // Thousand-Puppet Pavilion, which drops Chisa's part of the team to 385,665 once saved
    const chisa = outcome({ slot: 1, characterId: "Chisa", sameEchoes: true, before: { value: 483_502, menuEr: 130, withRunBuffs: null }, after: { value: 483_502, optimizerValue: 483_502, menuEr: 130, picks: [], withTeam: 400_000 } });
    const out = membersAsTicked([built(0, 7_000_000), chisa, built(2, 120_000)], [true, false, true], [7_293_408, 385_665, 121_491]);
    expect(out.reduce((n, m) => n + (memberAfter(m) ?? 0), 0)).toBe(7_800_564);
    expect(memberAfter(out[1]!)).toBe(385_665);
    expect(out[1]!.after!.kept).toBe(true);
    expect(out[0]!.after!.kept).toBeFalsy();
    expect(teammatesNote(out[1]!)).toBe("Not ticked for Save: this is the build this team runs today, beside the ticked builds. The new build alone, with the team as it is today, reads 484K.");
    expect(resultNotes(out[1]!, plan())[0]?.text).toBe(teammatesNote(out[1]!));
    // ticked, the card is the new build's part of the team again, with no such note
    const ticked = membersAsTicked([built(0), chisa, built(2)], [true, true, true], [7_000_000, 470_000, 121_491])[1]!;
    expect(memberAfter(ticked)).toBe(470_000);
    expect(ticked.after!.kept).toBeFalsy();
    expect(teammatesNote(ticked)).toBe("484K with only this build changed: the rest is the team's other new builds.");
  });

  it("without a figure the run's members stand", () => {
    const members = [built(0, 500)];
    expect(membersAsTicked(members, [false], null)).toEqual(members);
  });

  it("says what the total counts unless it is every new build", () => {
    const r = { members: [built(0), built(1), built(2)], team: { before: 6_830_000, after: 6_520_000, dpsBefore: null, dpsAfter: null } };
    expect(teamTickNote(r, [true, true, true])).toBeNull();
    expect(teamTickNote(r, [true, false, false])).toBe("Counts the 1 build ticked for Save. All 3 new builds: 6.52M (−4.5%).");
    expect(teamTickNote(r, [true, true, false])).toBe("Counts the 2 builds ticked for Save. All 3 new builds: 6.52M (−4.5%).");
    expect(teamTickNote(r, [false, false, false])).toBe("Nothing ticked for Save, so the team stays as it is. All 3 new builds: 6.52M (−4.5%).");
  });

  it("names one build as that, and a member without a build counts for nothing", () => {
    const r = { members: [built(0), skipped], team: { before: 100, after: 110, dpsBefore: null, dpsAfter: null } };
    expect(teamTickNote(r, [false, false])).toBe("Nothing ticked for Save, so the team stays as it is. The new build: 110 (+10.0%).");
    expect(teamTickNote(r, [true, false])).toBeNull();
    expect(teamTickNote({ ...r, team: null }, [false, false])).toBeNull();
  });
});

describe("the Save's ticks, judged on the team (hunt round 2, M1)", () => {
  // Xuanling keeps his echoes and gains from a set buff switched on; Suisui sheds Energy Regen for her own damage
  const xuan = (over: Partial<MemberOutcome> = {}): MemberOutcome =>
    outcome({ slot: 0, characterId: "YangyangXuanling", erFloor: 115.9, erMet: true, sameEchoes: true, buffDefaults: ["SongofFeatheredTrace5Set"], before: { value: 7065588, menuEr: 120, withRunBuffs: null }, after: { value: 7293408, optimizerValue: 7293408, menuEr: 120, picks: [] }, ...over });
  const sui = (over: Partial<MemberOutcome> = {}): MemberOutcome =>
    outcome({ slot: 1, characterId: "Suisui", erFloor: 187.5, erMet: true, before: { value: 110920, menuEr: 262.6, withRunBuffs: null }, after: { value: 121491, optimizerValue: 121491, menuEr: 189.4, picks: [] }, ...over });
  const TODAY = 7660011;
  /** a stand-in for the calculator: the team's total for each set of ticks ("10" = the first member's build alone) */
  const totals = (by: Record<string, number>) => {
    const asked: string[] = [];
    const totalOf = async (ticks: boolean[]): Promise<number | null> => {
      const key = ticks.map((t) => (t ? "1" : "0")).join("");
      asked.push(key);
      return by[key] ?? null;
    };
    return { asked, totalOf };
  };

  it("each build alone is worth saving and the two together lose 15.2 %: the Save opens on the set that reads the most", async () => {
    const members = [xuan(), sui()];
    expect(members.map(worthSaving)).toEqual([true, true]); // each judged alone: both ticked, 7.66M → 6.50M
    // both: the hunt's 6,497,900; Xuanling's alone: its +3.0 %; Suisui's alone: any figure under today
    const pick = await bestSaveTicks(members, TODAY, totals({ "10": 7888570, "01": 6480000, "11": 6497900 }).totalOf);
    expect(pick).toEqual({ ticks: [true, false], why: "best" });
  });

  it("no set reads higher than today: nothing is ticked, and the line under the total says so", async () => {
    const members = [xuan(), sui()];
    // a hair above today is rounding, not a gain
    const pick = await bestSaveTicks(members, TODAY, totals({ "10": TODAY * 1.0002, "01": 6480000, "11": 6497900 }).totalOf);
    expect(pick).toEqual({ ticks: [false, false], why: "none" });
    const team = { before: TODAY, after: 6497900, dpsBefore: null, dpsAfter: null };
    expect(teamTickNote({ members, team }, pick!.ticks, pick!.why)).toBe("No set of these new builds reads higher than the team as it is, so none is ticked for Save. All 2 new builds: 6.50M (−15.2%).");
    expect(teamTickNote({ members: [xuan()], team }, [false], "none")).toBe("The new build does not read higher than the team as it is, so it is not ticked for Save. The new build: 6.50M (−15.2%).");
    // unticked by hand, the plain line stays
    expect(teamTickNote({ members, team }, [false, false], "best")).toContain("Nothing ticked for Save, so the team stays as it is.");
  });

  it("an Energy Regen need still comes first: a build that meets one today's misses is ticked though the team reads lower", async () => {
    const aemeath = outcome(); // 110.8 % today, the loop needs 115.2 %, the new build has 116 %
    expect(await bestSaveTicks([aemeath], 9458277, totals({ "1": 9341889 }).totalOf)).toEqual({ ticks: [true], why: "needs" });
    // and the page says so beside the red figure, as long as that build is ticked
    const need = { members: [aemeath], team: { before: 9458277, after: 9341889, dpsBefore: null, dpsAfter: null } };
    expect(teamTickNote(need, [true], "needs")).toBe("Ticked although the team reads lower: Aemeath needs 115.2% Energy Regen and today's build has 110.8%.");
    // the total now on screen decides: a build unticked since can bring the team back over today's figure
    const { before } = need.team!;
    expect(teamTickNote(need, [true], "needs", before * 0.98)).toContain("Ticked although the team reads lower");
    expect(teamTickNote(need, [true], "needs", before * 1.01)).toBeNull();
    expect(teamTickNote(need, [true], "best")).toBeNull();
    expect(teamTickNote(need, [false], "needs")).toBe("Nothing ticked for Save, so the team stays as it is. The new build: 9.34M (−1.2%).");
    // with the need met today as well, the lower total is no reason to save
    const met = outcome({ before: { value: 7974124, menuEr: 116, withRunBuffs: null } });
    expect(await bestSaveTicks([met], 9458277, totals({ "1": 9341889 }).totalOf)).toEqual({ ticks: [false], why: "none" });
    // and a build that loses a need today's build meets is never the pick, whatever it reads
    const lost = outcome({ before: { value: 7974124, menuEr: 116, withRunBuffs: null }, erMet: false });
    expect(await bestSaveTicks([lost], 9458277, totals({ "1": 9999999 }).totalOf)).toEqual({ ticks: [false], why: "none" });
  });

  it("a second build has to add to the first: one that changes nothing stays unticked", async () => {
    const members = [xuan(), sui()];
    expect((await bestSaveTicks(members, TODAY, totals({ "10": 7888570, "01": TODAY, "11": 7888570 }).totalOf))!.ticks).toEqual([true, false]);
    expect((await bestSaveTicks(members, TODAY, totals({ "10": 7888570, "01": 7700000, "11": 7950000 }).totalOf))!.ticks).toEqual([true, true]);
  });

  it("never a set that leaves an echo on two members: a build that takes a teammate's echo is only weighed with theirs", async () => {
    const taker = xuan({ after: { value: 7293408, optimizerValue: 7293408, menuEr: 120, picks: [{ echo: { echoId: "e1", echo: "FogLionarch" }, source: "teammate", wornBy: ["Suisui"], sharedWith: ["Suisui"] }] } });
    const calc = totals({ "10": 9000000, "01": 7700000, "11": 7800000 });
    expect(await bestSaveTicks([taker, sui()], TODAY, calc.totalOf)).toEqual({ ticks: [true, true], why: "best" });
    expect(calc.asked).not.toContain("10");
  });

  it("answers nothing when no set could be scored, so the caller keeps the per-member rule", async () => {
    expect(await bestSaveTicks([xuan(), sui()], TODAY, totals({}).totalOf)).toBeNull();
    // a member without a build is no set at all: nothing to tick
    expect(await bestSaveTicks([outcome({ status: "noLoadout", draft: null, after: null })], TODAY, totals({}).totalOf)).toEqual({ ticks: [false], why: "none" });
  });
});

describe("what the ticked builds change (teamtools-02)", () => {
  const SONG = "SongofFeatheredTrace5SetChongming";
  it("says a review with today's echoes is a set bonus switched on, and names the button for it", () => {
    const m = outcome({ characterId: "YangyangXuanling", sameEchoes: true, keptCurrent: false, buffDefaults: [SONG] });
    const note = teamChangeNote([m], [true], "+3.0%")!;
    expect(note.text).toBe("Same echoes. Xuanling's saved build had Song of Feathered Trace 5pc (Chongming) switched off; switching it on adds 3.0%.");
    expect(note.saveLabel).toBe("Switch the set bonus on");
    // a main-echo buff, and two of them
    expect(teamChangeNote([outcome({ sameEchoes: true, buffDefaults: ["Abc:Def"] })], [true], "+1.0%")!.saveLabel).toBe("Switch the buff on");
    expect(teamChangeNote([outcome({ sameEchoes: true, buffDefaults: [SONG, "WindwardPilgrimage5SetCritRate"] })], [true], "")!.saveLabel).toBe("Switch the set bonuses on");
    // no figure yet: no change clause, nothing invented
    expect(teamChangeNote([m], [true], "")!.text).toBe("Same echoes. Xuanling's saved build had Song of Feathered Trace 5pc (Chongming) switched off.");
  });

  it("splits a review with new echoes from the buff it also switches on, and says nothing for new echoes alone", () => {
    const newEchoes = outcome({ slot: 0, characterId: "Aemeath" });
    const buffed = outcome({ slot: 1, characterId: "Mornye", buffDefaults: [SONG] });
    const note = teamChangeNote([newEchoes, buffed], [true, true], "+4.0%")!;
    expect(note.text).toBe("New echoes, and part of the change is a buff switched on: Mornye's saved build had Song of Feathered Trace 5pc (Chongming) switched off.");
    expect(note.saveLabel).toBeNull();
    expect(teamChangeNote([newEchoes], [true], "+4.0%")).toBeNull();
    // an unticked member's buff is not what Save does
    expect(teamChangeNote([newEchoes, buffed], [true, false], "+4.0%")).toBeNull();
    expect(teamChangeNote([newEchoes], [false], "+4.0%")).toBeNull();
  });
});

describe("whose new build opens with the save, in words", () => {
  it("names the ones without echoes on their own box, and the rest on another", () => {
    expect(makeActiveLabels(["Anna"], []).bare).toBe("Make active: Anna");
    expect(makeActiveLabels(["Anna"], ["Mornye"])).toEqual({ bare: "Make active: Anna", rest: "Make active: Mornye" });
    expect(makeActiveLabels(["Anna", "Phoebe", "Lily"], ["Mornye", "Lupa"])).toEqual({ bare: "Make active: the 3 without echoes", rest: "Make active: the other 2" });
    expect(makeActiveLabels([], ["Mornye", "Lupa"]).rest).toBe("Also make active");
    expect(makeActiveLabels([], ["RoverAeroFemale"], true).rest).toBe("Also make active, for your saved team");
    // beside a teammate without echoes the Rover's box is the second one, and it is the one that starts off
    expect(makeActiveLabels(["Ciaccona"], ["RoverAeroFemale"], true)).toEqual({ bare: "Make active: Ciaccona", rest: "Make active: Aero Rover, for your saved team" });
    expect(makeActiveLabels(["Ciaccona"], ["Cartethyia", "RoverAeroFemale"], true).rest).toBe("Make active: the other 2, for your saved team");
  });
  it("the question says what Team rankings and the calculator go on reading", () => {
    expect(openBuildsText(["Anna", "Mornye", "Lupa"], ["Anna"], ["Anna"])).toBe("Anna's new build also opens in the calculator and on Team rankings. Team rankings and the calculator keep the open builds of Mornye and Lupa. The builds worn now stay saved, and no echo is taken off anyone.");
    expect(openBuildsText(["Mornye"], [], [])).toBe("Team rankings and the calculator keep Mornye's open build. The builds worn now stay saved, and no echo is taken off anyone.");
    // opened over a worn build: another's echo can be in it, so nothing is promised about echoes
    expect(openBuildsText(["Mornye", "Lupa"], ["Mornye", "Lupa"], [])).toBe("The new builds of Mornye and Lupa also open in the calculator and on Team rankings. Saved teams without builds of their own for these resonators play the new ones too. The builds worn now stay saved.");
    expect(openBuildsText(["RoverAeroFemale"], ["RoverAeroFemale"], [])).toBe("Aero Rover's new build also opens in the calculator and on Team rankings. Saved teams without a build of their own for Aero Rover play it too. The builds worn now stay saved.");
  });
});
