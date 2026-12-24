// Wuthering Tools+: the "On your account" block of a brief, on made-up accounts (no real account data here): not
// owned, owned at S0, owned at a sequence past a breakpoint, and a male Rover. The kit tables are the shipped ones.
import { describe, expect, it } from "vitest";
import kitsFile from "./data/kits.json";
import indexFile from "./data/kitIndex.json";
import { isRosterCharacter } from "../display/names";
import { accountCharacterOf } from "../account/accountState";
import type { KitIndexFile, KitsFile } from "./kits";
import { teamsWith } from "./kits";
import { leadLoadout, missingText, nextText, onAccountOf, ownedText, pulledText, teamBasisText, type AccountSide, type RankedTeam } from "./onAccount";

const file = kitsFile as unknown as KitsFile;
const index = (indexFile as KitIndexFile).kits;

/** a character record as the store holds one: a weapon, its rank, and the sequence nodes up to `sequence` */
const record = (weapon: string, sequence = 0, refinement = 1): Record<string, any> => ({
  weapon,
  weapons: { [weapon]: { refinement } },
  resonanceChains: Object.fromEntries(Array.from({ length: sequence }, (_, i) => [`SequenceNode${i + 1}Made`, { isEnabled: true }])),
});
const block = (name: string, characters: Record<string, any>, rankedTeams: RankedTeam[] | null = null) =>
  onAccountOf({
    file,
    kit: file.kits[name]!,
    index,
    inApp: isRosterCharacter,
    characters,
    side: (key): AccountSide | null => (characters[key] ? accountCharacterOf(key, characters[key]) : null),
    rankedTeams,
  });

describe("On your account", () => {
  it("the synthetic record reads as the Account State reads a real one", () => {
    expect(accountCharacterOf("Camellya", record("RedSpring", 6, 2))).toMatchObject({ owned: true, sequence: 6, weapon: "RedSpring", refinement: 2 });
    expect(accountCharacterOf("Camellya", {})).toMatchObject({ owned: false, sequence: 0 });
  });

  it("not owned: says so, names Riley's best team and who of it is missing, and offers no account links", () => {
    const b = block("Aemeath", { Mornye: record("StarfieldCalibrator") });
    expect(b).toMatchObject({ owned: false, sequence: 0, weapon: null, team: null, ranked: null, hasRanking: false });
    expect(b.wanted).not.toBeNull();
    expect(b.wanted!.cost).toBe("s0r1"); // Riley's default view
    expect(b.wanted!.missing.map((m) => m.name)).toContain("Aemeath");
    expect(b.wanted!.missing.map((m) => m.name)).not.toContain("Mornye"); // owned, so not missing
    expect(b.links.map((l) => l.id)).toEqual(["echo-plan", "rank"]);
    expect(ownedText(b, "Aemeath", "")).toBe("Aemeath is not on your account in this app: their weapon slot is empty.");
    expect(b.nearest).toBe("s0r1");
    // with both teammates set up, only they are missing: the line says the team is one pull away
    const first = file.kits.Aemeath!.best.s0r1![0]!;
    const mates = first.m.map((i) => file.builds[i]![1]).filter((n) => n !== "Aemeath");
    const ready = block("Aemeath", Object.fromEntries(mates.map((n) => [n.replace(/ /g, ""), record("X")])));
    expect(ready.wanted!.missing.map((m) => m.name)).toEqual(["Aemeath"]);
    expect(missingText(ready, "Aemeath", "Aemeath", (m) => m.name)).toBe("You have both teammates of this one: with Aemeath you could field it.");
    // from S0, the first change is still ahead
    expect(b.next).toMatchObject({ level: 1, kind: "chain" });
    expect(nextText(b, "Aemeath")).toMatch(/^The next sequence that changes how Aemeath is played: S1 changes only the opener/);
  });

  it("not owned, with the teammates of one of their teams but not of their best: names the team a pull would open", () => {
    // nobody on the account: a pull opens only a team whose other two are free for every account (4★ and Rovers):
    // Riley's 2026-11-22 table has Lily with Yangyang and Havoc Rover
    const bare = block("Lily", {}).ifPulled;
    for (const m of bare?.team.members ?? []) if (m.name !== "Lily") expect(index.find((k) => k.name === m.name)?.tier, m.name).toBe("Free");
    // the account holds both teammates of a Lily team further down Riley's default view, not those of their best
    const rows = teamsWith(file, "s0r1", "Lily", isRosterCharacter);
    const best = block("Lily", {}).wanted!;
    const other = rows.find((t) => t.members.filter((m) => m.name !== "Lily").every((m) => !best.team.members.some((b) => b.name === m.name)))!;
    expect(other).toBeDefined();
    const mates = other.members.filter((m) => m.name !== "Lily").map((m) => m.name.replace(/ /g, ""));
    const b = block("Lily", Object.fromEntries(mates.map((n) => [n, record("X")])));
    expect(b.owned).toBe(false);
    expect(b.team).toBeNull();
    expect(b.wanted!.missing.map((m) => m.name)).toContain("Lily");
    expect(b.ifPulled).not.toBeNull();
    for (const m of b.ifPulled!.team.members) if (m.name !== "Lily") expect(mates.includes(m.name.replace(/ /g, "")) || index.find((k) => k.name === m.name)?.tier === "Free", m.name).toBe(true);
    expect(b.ifPulled!.team.dps).toBeGreaterThanOrEqual(other.dps);
    expect(pulledText(b, "Lily", "90K team DPS")).toMatch(/^You already have both of Lily's teammates here\. 90K team DPS is wuwa_calc's figure on Riley's standard builds at /);
    // with both teammates of their best team, the pull opens that very team: said once, under it, not twice
    const ready = block("Lily", Object.fromEntries(best.team.members.filter((m) => m.name !== "Lily").map((m) => [m.name.replace(/ /g, ""), record("X")])));
    expect(ready.wanted!.missing.map((m) => m.name)).toEqual(["Lily"]);
    expect(ready.ifPulled).toBeNull();
  });

  it("not owned: a pull is S0 R1, so a team Riley lists with them only at S6 is no team a pull opens", () => {
    // nobody set up: the only top team Aemeath has with two free teammates stands at the S6R5 Team Cost
    const alone = teamsWith(file, "s6r5mdps_s2r1", "Aemeath", isRosterCharacter).some((t) => t.members.every((m) => m.name === "Aemeath" || index.find((k) => k.name === m.name)?.tier === "Free"));
    expect(alone).toBe(true); // the row the brief showed until batch 36
    expect(block("Aemeath", {}).ifPulled).toBeNull();
    // and for everyone with a brief, whoever else is set up at S0
    const everyone = Object.fromEntries(index.filter((k) => k.tier !== "Free").map((k) => [k.appKey, record("X")]));
    let shown = 0;
    for (const k of index.filter((x) => x.tier !== "Free")) {
      for (const account of [{}, Object.fromEntries(Object.entries(everyone).filter(([key]) => key !== k.appKey))]) {
        const pulled = block(k.name, account).ifPulled;
        if (!pulled) continue;
        shown++;
        expect(pulled.team.members.find((m) => m.name === k.name), k.name).toMatchObject({ sequence: 0, rank: 1 });
        for (const m of pulled.team.members) if (index.find((x) => x.name === m.name)?.tier !== "Free") expect(m.sequence, `${k.name} beside ${m.name}`).toBe(0);
      }
    }
    expect(shown).toBeGreaterThan(0);
  }, 20000);

  it("owned at S0, and their only team with these teammates listed at S6: the line under it says so", () => {
    const b = block("Aemeath", { Aemeath: record("EverbrightPolestar", 0, 1) });
    expect(b.team!.team.members.find((m) => m.name === "Aemeath")!.sequence).toBe(6);
    expect(teamBasisText(b, "154K team DPS", "Aemeath")).toMatch(/not on yours\. That is with Aemeath at S6: at your S0 the team does less\.$/);
    const at6 = block("Aemeath", { Aemeath: record("EverbrightPolestar", 6, 5) });
    expect(teamBasisText(at6, "154K team DPS", "Aemeath")).toMatch(/not on yours\.$/);
  });

  it("owned at S0 with their team: the best of Riley's teams the account can field, with links that carry the team", () => {
    const first = file.kits.Aemeath!.best.s0r1![0]!;
    const mates = first.m.map((i) => file.builds[i]![1]).filter((n) => n !== "Aemeath");
    const characters = { Aemeath: record("EverbrightPolestar", 0, 1), ...Object.fromEntries(mates.map((n) => [n.replace(/ /g, ""), record("X")])) };
    const b = block("Aemeath", characters);
    expect(b).toMatchObject({ owned: true, sequence: 0, weapon: "EverbrightPolestar", refinement: 1, wanted: null });
    expect(b.team!.cost).toBe("s0r1");
    expect(b.team!.team.dps).toBe(first.dps);
    expect(b.team!.keys.slice().sort()).toEqual(Object.keys(characters).sort());
    expect(b.team!.main).toBe("Aemeath");
    expect(b.play).toEqual({ keys: b.team!.keys, main: "Aemeath", source: "riley" }); // no ranking: Riley's team it is
    expect(b.links.map((l) => l.id)).toEqual(["build", "rotation", "cost", "weapons", "echo-lab", "echo-plan", "rank"]);
    expect(b.links.find((l) => l.id === "build")!.to).toBe(`/build-team?members=${b.team!.keys.join(",")}&only=Aemeath`);
    expect(b.links.find((l) => l.id === "rotation")!.to).toBe(`/rotation#chars=${b.team!.keys.join(",")}`);
    expect(b.links.find((l) => l.id === "cost")!.to).toBe("/account?focus=Aemeath&section=cost");
    expect(b.links.find((l) => l.id === "weapons")!.to).toBe("/weapons?focus=Aemeath");
    expect(ownedText(b, "Aemeath", "Everbright Polestar")).toBe("You have Aemeath at S0 with Everbright Polestar at R1.");
    expect(nextText(b, "Aemeath")).toMatch(/^You are at S0\. The next sequence that changes how Aemeath is played: S1 /);
    // the same account at S6: Riley's Team Cost that runs a main DPS at S6 is read first, and at R5 the R5 one
    const mateRecords = Object.fromEntries(Object.keys(characters).filter((k) => k !== "Aemeath").map((k) => [k, characters[k as keyof typeof characters]]));
    const at6 = block("Aemeath", { ...mateRecords, Aemeath: record("EverbrightPolestar", 6, 1) });
    expect(at6.team!.cost).toBe("s6r1mdps");
    expect(at6.team!.team.members.find((m) => m.name === "Aemeath")!.sequence).toBe(6);
    expect(block("Aemeath", { ...mateRecords, Aemeath: record("EverbrightPolestar", 6, 5) }).team!.cost).toBe("s6r5mdps");
  });

  // Lupa, not Aemeath since Riley's 87afee7: the fork's own Team Cost (S6R5 DPS · S2R1 team) lists Aemeath beside Buling
  // and Electro Rover, a 4★ and a Rover form every account counts as owned, so an Aemeath alone can field that team
  it("owned alone: no team the account can field, so the best team and its missing members are named", () => {
    const b = block("Lupa", { Lupa: record("WildfireMark") });
    expect(b.team).toBeNull();
    expect(b.wanted!.missing.map((m) => m.name)).not.toContain("Lupa");
    expect(b.wanted!.missing.length).toBe(2);
    expect(b.links.map((l) => l.id)).toEqual(["cost", "weapons", "echo-lab", "echo-plan", "rank"]);
    expect(missingText(b, "Lupa", "Lupa", (m) => m.name)).toMatch(/^You cannot field one of Lupa's top teams yet\. For this one you are missing \w[\w ]* and \w[\w ]*\.$/);
    expect(teamBasisText(b, "1K")).toBe("");
  });

  it("a support: their team is read from every resonator's top teams, not only their own three rows", () => {
    // Mornye stands in 115 of Riley's teams; their own top rows are other accounts' teams. With Aemeath and Lynae set up,
    // the team is the one Aemeath's brief lists, at Riley's default view
    const characters = { Mornye: record("StarfieldCalibrator", 1, 1), Aemeath: record("EverbrightPolestar", 6, 5), Lynae: record("SpectrumBlaster") };
    const b = block("Mornye", characters);
    expect(b.nearest).toBe("s0r1"); // a support reads Riley's default view, whatever their sequence
    expect(b.team!.cost).toBe("s0r1");
    expect(b.team!.keys.slice().sort()).toEqual(["Aemeath", "Lynae", "Mornye"]);
    const aemeathRow = file.kits.Aemeath!.best.s0r1!.find((r) => r.m.map((i) => file.builds[i]![1]).sort().join() === "Aemeath,Lynae,Mornye")!;
    expect(b.team!.team.dps).toBe(aemeathRow.dps);
    // on Riley's c37c7f4, with the teams the app cannot field left out, the team is one of Mornye's own top rows too,
    // so Mornye's part of it is known (it was null on 211d7d0, where the row was only Aemeath's)
    const own = file.kits.Mornye!.best.s0r1!.find((r) => r.m.map((i) => file.builds[i]![1]).sort().join() === "Aemeath,Lynae,Mornye");
    expect(b.team!.team.share).toBe(own ? own.share : null);
    expect(teamBasisText(b, "89.3K")).toBe("89.3K is wuwa_calc's figure on Riley's standard builds at S0R1 all, not on yours.");
    // nobody else on the account: only a team whose other two every account has (4★ and Rovers; Riley's 2026-11-22
    // table has Mornye with Yangyang and Havoc Rover)
    const alone = block("Mornye", { Mornye: record("StarfieldCalibrator") }).team;
    for (const m of alone?.team.members ?? []) if (m.name !== "Mornye") expect(index.find((k) => k.name === m.name)?.tier, m.name).toBe("Free");
  });

  it("says why a team is read at the Team Cost it is", () => {
    const team = { cost: "s6r5mdps", costLabel: "S6R5 DPS · S0R1 supports" } as NonNullable<ReturnType<typeof block>["team"]>;
    expect(teamBasisText({ team, nearest: "s6r5mdps" }, "266K")).toBe("266K is wuwa_calc's figure on Riley's standard builds at S6R5 DPS · S0R1 supports, the Team Cost nearest to your sequence, not on yours.");
    expect(teamBasisText({ team, nearest: "s0r1" }, "266K")).toBe(
      "266K is wuwa_calc's figure on Riley's standard builds at S6R5 DPS · S0R1 supports, the first of Riley's Team Costs where one of the top teams is one you can field, not on yours.",
    );
  });

  it("owned past a breakpoint: nothing is ahead, and the change already in play is named", () => {
    // Camellya's loop switches at S6; at S6 they have it
    const at6 = block("Camellya", { Camellya: record("RedSpring", 6, 1) });
    expect(at6.sequence).toBe(6);
    expect(at6.next).toBeNull();
    expect(at6.passed.map((c) => c.level)).toEqual([6]);
    expect(nextText(at6, "Camellya")).toBe("You are at S6. No later sequence changes how Camellya is played: you already have S6, the last that does.");
    // one below it, the switch is the next thing
    const at5 = block("Camellya", { Camellya: record("RedSpring", 5, 1) });
    expect(at5.next).toMatchObject({ level: 6, kind: "loop" });
    expect(at5.passed).toEqual([]);
    expect(nextText(at5, "Camellya")).toMatch(/^You are at S5\. The next sequence that changes how Camellya is played: S6 switches the loop/);
    // a kit with one loop throughout
    const jiyan = block("Jiyan", { Jiyan: record("VerdantSummit", 2, 1) });
    expect(nextText(jiyan, "Jiyan")).toBe("You are at S2. No sequence changes how Jiyan is played: one loop at every level.");
  });

  it("a kit Riley plays only from some sequence up says there is no loop below it, never one loop at every level", () => {
    // since Riley's 87afee7: Aalto's kit declares `rotation: { 1: … }`, Havoc Rover's `rotation: { 6: … }`
    const aalto = block("Aalto", {});
    expect(aalto.firstLoop).toBe(1);
    expect(nextText(aalto, "Aalto")).toBe("Riley's engine has no loop for Aalto below S1: one loop from S1 up.");
    const havoc3 = block("Havoc Rover", { RoverHavocFemale: record("RedSpring", 3, 1) });
    expect(havoc3).toMatchObject({ owned: true, sequence: 3, firstLoop: 6, next: null, passed: [] });
    expect(nextText(havoc3, "Havoc Rover")).toBe("You are at S3. Riley's engine has no loop for Havoc Rover below S6: one loop from S6 up.");
    expect(nextText(block("Havoc Rover", { RoverHavocFemale: record("RedSpring", 6, 1) }), "Havoc Rover")).toBe("You are at S6. No sequence changes how Havoc Rover is played: one loop from S6 up.");
    expect(block("Jiyan", {}).firstLoop).toBe(0);
  });

  it("a male Rover reads its own record, and its teams carry the key the account holds", () => {
    const first = file.kits["Aero Rover"]!.best.s0r1![0]!;
    const mates = first.m.map((i) => file.builds[i]![1]).filter((n) => n !== "Aero Rover");
    const characters: Record<string, any> = { RoverAeroMale: record("BloodpactsPledge", 6, 1), ...Object.fromEntries(mates.map((n) => [n.replace(/ /g, ""), record("X")])) };
    const b = block("Aero Rover", characters);
    expect(b.key).toBe("RoverAeroMale");
    expect(b).toMatchObject({ owned: true, sequence: 6, weapon: "BloodpactsPledge", free: true });
    expect(b.team!.keys).toContain("RoverAeroMale");
    expect(b.team!.keys).not.toContain("RoverAeroFemale");
    expect(b.links.find((l) => l.id === "cost")!.to).toBe("/account?focus=RoverAeroMale&section=cost");
    // the female form on another account reads the female record
    expect(block("Aero Rover", { RoverAeroFemale: record("BloodpactsPledge", 6, 1) }).key).toBe("RoverAeroFemale");
    // a ranking row filed under either key is Riley's
    const ranked: RankedTeam[] = [{ id: "a", name: "A", source: "yours", characterIds: ["RoverAeroMale", "Ciaccona", "Cartethyia"], avgDamage: 5, dps: 1 }];
    expect(block("Aero Rover", characters, ranked).ranked?.id).toBe("a");
  });

  it("a 4★ nobody set up still counts as fieldable, as on Team rankings, but gets no account links", () => {
    const b = block("Sanhua", {});
    expect(b).toMatchObject({ owned: false, free: true });
    expect(ownedText(b, "Sanhua", "")).toMatch(/counts a 4★ or a Rover form as owned at S6/);
    expect(b.links.map((l) => l.id)).toEqual(["echo-plan", "rank"]);
  });

  it("a cached ranking: the best team with them by this app's figure, and no Rank my teams link", () => {
    const ranked: RankedTeam[] = [
      { id: "t1", name: "low", source: "yours", characterIds: ["Lupa", "Mornye", "Lynae"], avgDamage: 100, dps: 4 },
      { id: "t2", name: "high", source: "wuwa_calc", characterIds: ["Chisa", "Denia", "Lupa"], avgDamage: 300, dps: 12 },
      { id: "t3", name: "not theirs", source: "yours", characterIds: ["Chisa", "Denia", "Jiyan"], avgDamage: 900, dps: 40 },
    ];
    const b = block("Lupa", { Lupa: record("WildfireMark") }, ranked);
    expect(b.hasRanking).toBe(true);
    expect(b.ranked).toMatchObject({ id: "t2", avgDamage: 300 });
    expect(b.links.map((l) => l.id)).not.toContain("rank");
    // the links act on the team the account really plays: the ranking's, though Riley's table gives Lupa alone none to field
    expect(b.team).toBeNull();
    expect(b.play).toEqual({ keys: ["Chisa", "Denia", "Lupa"], main: null, source: "ranking" });
    expect(b.links.find((l) => l.id === "build")!.to).toBe("/build-team?members=Chisa,Denia,Lupa&only=Lupa");
    expect(b.links.find((l) => l.id === "rotation")!.to).toBe("/rotation#chars=Chisa,Denia,Lupa");
    // a ranking with no team of Lupa's: nothing to show, and scoring again would not change that, so no "Rank my teams"
    const none = block("Lupa", { Lupa: record("WildfireMark") }, [ranked[2]!]);
    expect(none.ranked).toBeNull();
    expect(none.hasRanking).toBe(true);
    expect(none.links.map((l) => l.id)).not.toContain("rank");
    expect(block("Lupa", { Lupa: record("WildfireMark") }, []).hasRanking).toBe(true); // an empty ranking is still one
  });

  describe("the build the brief opens with", () => {
    const lead = (name: string, characters: Record<string, any>, ranked: RankedTeam[] | null = null) => leadLoadout({ file, kit: file.kits[name]!, inApp: isRosterCharacter }, block(name, characters, ranked));
    const ranked = (...characterIds: string[]): RankedTeam[] => [{ id: "r", name: "r", source: "yours", characterIds, avgDamage: 1, dps: 1 }];
    const anna = { Anna: record("X", 6, 5) };

    it("is the one of the team shown above it, by role where two builds share a label", () => {
      expect(file.kits.Anna!.loadouts.map((l) => l.id), "the premise: Riley's order starts on the support build").toEqual(["ANNA_CONCORD", "ANNA_RUPTURE", "ANNA_RUPTURE_MDPS"]);
      const both = { ...anna, Mornye: record("X"), Lupa: record("X") };
      expect(block("Anna", both).team!.team.members.find((m) => m.name === "Anna")).toMatchObject({ label: "Anna (Rupture)", main: true });
      expect(lead("Anna", both)).toBe("ANNA_RUPTURE_MDPS");
    });
    it("reads a ranked team through Riley's row of the same three", () => {
      expect(lead("Anna", anna, ranked("Shorekeeper", "Anna", "Suoming"))).toBe("ANNA_CONCORD");
      expect(lead("Anna", anna, ranked("Aemeath", "Mornye", "Anna"))).toBe("ANNA_RUPTURE");
    });
    it("a ranked team Riley's table does not have falls to the team shown under it, and with none shown nothing leads", () => {
      expect(lead("Anna", { ...anna, Mornye: record("X"), Lupa: record("X") }, ranked("Anna", "Sanhua", "Baizhi"))).toBe("ANNA_RUPTURE_MDPS");
      expect(leadLoadout({ file, kit: file.kits.Anna!, inApp: isRosterCharacter }, { ranked: null, team: null, wanted: null, nearest: "s0r1" })).toBeNull();
    });
  });

  // a Team Cost picked for one main DPS at the account's sequence ("S6R1 DPS · R1 supports" for a Phrolova at S6R1) is
  // read through a team where that resonator IS the main DPS: on Riley's c37c7f4 the first fieldable row there is a
  // Xuanling team with Phrolova at S0 (185.1K), 0.7 % ahead of Phrolova's own S6 team, and the card showed it as
  // "the Team Cost nearest to your sequence" with Phrolova at S0 for an account at S6 (2026-11-30)
  it("at the Team Cost nearest to a main DPS's sequence, shows a team they lead at that sequence", () => {
    const first = teamsWith(file, "s6r1mdps", "Phrolova", isRosterCharacter)[0]!;
    expect(first.members.find((m) => m.name === "Phrolova")?.sequence, "the premise: Riley's first row has Phrolova at S0").toBe(0);
    const b = block("Phrolova", {
      Phrolova: record("LetheanElegy", 6, 1), YangyangXuanling: record("AzureOath", 6, 1), Suisui: record("FirstlightsHerald"),
      Qiuyuan: record("EmeraldSentence"), Lucilla: record("FreezeFrame"), Cantarella: record("WhispersofSirens"),
    });
    expect(b.nearest).toBe("s6r1mdps");
    expect(b.team?.cost).toBe("s6r1mdps");
    const phrolova = b.team!.team.members.find((m) => m.name === "Phrolova")!;
    expect(phrolova.sequence).toBe(6);
    expect(b.team!.main).toBe("Phrolova");
  });
});

