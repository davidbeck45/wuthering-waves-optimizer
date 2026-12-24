import { describe, expect, it } from "vitest";
import { buildCharacterCalculationContext, resolveTeamEnemyConfig } from "../../calculator/buildCharacterContext";
import { isHandoff, outroRecipients, resolveTeamCharacters } from "./resolveTeam";

const enemy = resolveTeamEnemyConfig({});
const echo = (set: string, i: number) => ({
  echoId: `${set}-${i}`,
  echo: "Hurriclaw",
  echoSet: set,
  type: 3,
  rank: 5,
  stat: "ATK",
  echoSubStatsType1: "CritRate",
  echoSubStatsValue1: 8.1,
});
const fiveOf = (set: string) => Object.fromEntries([0, 1, 2, 3, 4].map((i) => [i, echo(set, i)]));

function roster(iunoSequenceTwo: boolean) {
  return {
    Augusta: {
      weapon: "ThunderflareDominion",
      teamBuffs: { selectedCharacter1: "Iuno", selectedCharacter2: "Shorekeeper", buffs: { OutroSkillFromGloomtoGleam: { isEnabled: true } } },
    },
    Iuno: {
      weapon: "Stringmaster",
      resonanceChains: { SequenceNode2DayorNightLetThisBeEternal: { isEnabled: iunoSequenceTwo } },
      teamBuffs: { selectedCharacter1: null, selectedCharacter2: null, buffs: {} },
    },
    Shorekeeper: {
      weapon: "StellarSymphony",
      weapons: { StellarSymphony: { refinement: "5" } },
      mainEcho: { echo: "FallacyOfNoReturn", rank: 5 },
      echoes: fiveOf("RejuvenatingGlow"),
      teamBuffs: { selectedCharacter1: "Camellya", selectedCharacter2: "Sanhua", buffs: { Silversnow: { isEnabled: true } } },
    },
  } as Record<string, any>;
}
const team = { characterIds: ["Augusta", "Iuno", "Shorekeeper"], enemyConfig: {} };

// each test loads several character kits through the calculator; under a busy machine (parallel builds, 2026-10-26)
// that ran past vitest's 5 s default although a test takes ~1 s alone
describe("resolveTeamCharacters", { timeout: 30_000 }, () => {
  it("keeps a Team Buffs panel that already names exactly these teammates", async () => {
    const characters = roster(true);
    const res = await resolveTeamCharacters(team, characters, [], { enemyConfig: enemy });
    expect(res.slots[0]).toMatchObject({ characterId: "Augusta", buffSource: "panel", enabled: ["OutroSkillFromGloomtoGleam"] });
    expect(res.characters.Augusta.teamBuffs).toBe(characters.Augusta.teamBuffs);
    expect(res.buildIds).toEqual([null, null, null]);
  });

  it("derives a member's team buffs from what the real teammates' builds provide", async () => {
    const characters = roster(true);
    const res = await resolveTeamCharacters(team, characters, [], { enemyConfig: enemy });
    const iuno = res.slots[1];
    expect(iuno.buffSource).toBe("derived");
    expect(iuno.teammates).toEqual(["Augusta", "Shorekeeper"]);
    const buffs = res.characters.Iuno.teamBuffs.buffs as Record<string, { isEnabled: boolean; baseAttrValue?: number; refinement?: unknown }>;
    expect(res.characters.Iuno.teamBuffs.selectedCharacter1).toBe("Augusta");
    expect(res.characters.Iuno.teamBuffs.selectedCharacter2).toBe("Shorekeeper");
    // Shorekeeper's weapon, main echo and 5-piece set travel with her build
    expect(buffs.StellarSymphonyATK).toMatchObject({ isEnabled: true, refinement: "5" });
    expect(buffs.FallacyOfNoReturn?.isEnabled).toBe(true);
    expect(buffs.RejuvenatingGlow?.isEnabled).toBe(true);
    expect(buffs.MoonlitClouds).toBeUndefined();
    // her Energy-Regen-scaled buff is fed from her real stats, not a typed guess
    const shorekeeper = await buildCharacterCalculationContext("Shorekeeper", res.characters, enemy, []);
    const expectedEr = Math.round((shorekeeper.finalStats.energyRegen as number) * 1000) / 10;
    expect(buffs.SophisticatedStellarealmCritRate?.baseAttrValue).toBe(expectedEr);
    expect(expectedEr).toBeGreaterThan(0);
    // the original records are untouched
    expect(characters.Iuno.teamBuffs.selectedCharacter1).toBeNull();
  });

  it("enables a teammate's sequence-node buff only when that node is on their build", async () => {
    const withS2 = await resolveTeamCharacters(team, roster(true), [], { enemyConfig: enemy });
    const withoutS2 = await resolveTeamCharacters(team, roster(false), [], { enemyConfig: enemy });
    expect(withS2.characters.Shorekeeper.teamBuffs.buffs.SequenceNode2DayorNightLetThisBeEternal?.isEnabled).toBe(true);
    expect(withoutS2.characters.Shorekeeper.teamBuffs.buffs.SequenceNode2DayorNightLetThisBeEternal).toBeUndefined();
    expect(withoutS2.slots[2].skipped).toContainEqual({ key: "SequenceNode2DayorNightLetThisBeEternal", from: "Iuno", reason: "needs S2" });
  });

  it("picks the saved build named after the teammates, unless a slot is pinned", async () => {
    const characters = roster(true);
    characters.Iuno = {
      ...characters.Iuno,
      activeBuildId: "b-main",
      builds: [
        { id: "b-main", name: "Main", weapon: "Stringmaster" },
        { id: "b-team", name: "Support (Augusta + Shorekeeper)", weapon: "Cosmicripple" },
      ],
    };
    const named = await resolveTeamCharacters(team, characters, [], { enemyConfig: enemy });
    expect(named.slots[1]).toMatchObject({ buildId: "b-team", buildName: "Support (Augusta + Shorekeeper)", buildSource: "named" });
    expect(named.characters.Iuno.weapon).toBe("Cosmicripple");
    const pinned = await resolveTeamCharacters({ ...team, buildIds: [null, "b-main", null] }, characters, [], { enemyConfig: enemy });
    expect(pinned.slots[1]).toMatchObject({ buildId: "b-main", buildSource: "pinned" });
    expect(pinned.characters.Iuno.weapon).toBe("Stringmaster");
  });

  // Optimize team left with Ryan's #749 (2026-11-30), but the builds it saved stay in players' accounts: "<team name>
  // optimizer", pinned to that team's slot. A generated team's name mentions both teammates, so without the rule every
  // other unpinned team of the same three would read that build by name.
  it("reads a build Optimize team saved only through its pin, never by its name", async () => {
    const characters = roster(true);
    characters.Iuno = {
      ...characters.Iuno,
      activeBuildId: "b-main",
      builds: [
        { id: "b-main", name: "Main", weapon: "Stringmaster" },
        { id: "b-opt", name: "Augusta Iuno Shorekeeper optimizer", weapon: "Cosmicripple" },
        { id: "b-opt2", name: "Augusta Iuno Shorekeeper optimizer 2", weapon: "Cosmicripple" },
      ],
    };
    const pinned = await resolveTeamCharacters({ ...team, buildIds: [null, "b-opt", null] }, characters, [], { enemyConfig: enemy });
    expect(pinned.slots[1]).toMatchObject({ buildId: "b-opt", buildSource: "pinned" });
    expect(pinned.characters.Iuno.weapon).toBe("Cosmicripple");
    const other = await resolveTeamCharacters(team, characters, [], { enemyConfig: enemy });
    expect(other.slots[1]).toMatchObject({ buildId: null, buildName: "Main", buildSource: "active" });
    expect(other.characters.Iuno.weapon).toBe("Stringmaster");
    // a name the player gives it later is theirs and counts
    characters.Iuno.builds[1] = { ...characters.Iuno.builds[1], name: "Augusta + Shorekeeper support" };
    const renamed = await resolveTeamCharacters(team, characters, [], { enemyConfig: enemy });
    expect(renamed.slots[1]).toMatchObject({ buildId: "b-opt", buildSource: "named" });
  });

  it("counts a teammate with no build: a matching panel is kept, a 4-star is assumed S6, a 5-star S0", async () => {
    const characters: Record<string, any> = {
      Camellya: {
        weapon: "RedSpring",
        teamBuffs: { selectedCharacter1: "Sanhua", selectedCharacter2: "Shorekeeper", buffs: { Silversnow: { isEnabled: true } } },
      },
      Shorekeeper: { weapon: "StellarSymphony", teamBuffs: { buffs: {} } },
    };
    const res = await resolveTeamCharacters({ characterIds: ["Shorekeeper", "Sanhua", "Camellya"] }, characters, [], { enemyConfig: enemy });
    const camellya = res.slots.find((s) => s.characterId === "Camellya")!;
    expect(camellya.teammates).toEqual(["Shorekeeper", "Sanhua"]);
    expect(camellya.buffSource).toBe("panel");
    // Shorekeeper's panel is empty, so hers is derived: Sanhua (4-star, unbuilt) still brings her outro and her S6 node
    const shorekeeper = res.slots.find((s) => s.characterId === "Shorekeeper")!;
    expect(shorekeeper.buffSource).toBe("derived");
    const buffs = res.characters.Shorekeeper.teamBuffs.buffs as Record<string, { isEnabled: boolean }>;
    expect(buffs.Silversnow?.isEnabled).toBe(true);
    expect(buffs.SequenceNode6DaybreakRadiance?.isEnabled).toBe(true);
    // an unbuilt 5-star contributes no sequence-node buffs
    const withIuno = await resolveTeamCharacters({ characterIds: ["Shorekeeper", "Iuno", null] }, { Shorekeeper: characters.Shorekeeper }, [], { enemyConfig: enemy });
    const sk = withIuno.slots[0];
    expect(withIuno.characters.Shorekeeper.teamBuffs.buffs.OutroSkillFromGloomtoGleam?.isEnabled).toBe(true);
    expect(withIuno.characters.Shorekeeper.teamBuffs.buffs.SequenceNode2DayorNightLetThisBeEternal).toBeUndefined();
    expect(sk.skipped).toContainEqual({ key: "SequenceNode2DayorNightLetThisBeEternal", from: "Iuno", reason: "needs S2, not set up (assumed S0)" });
  });

  it("matches any word of a teammate's name in a build name, in any order", async () => {
    const characters: Record<string, any> = {
      Chisa: {
        weapon: "Kumokiri",
        activeBuildId: "b-main",
        builds: [
          { id: "b-main", name: "Default build", weapon: "Kumokiri" },
          { id: "b-moonlit", name: "Moonlit Chisa (Yangyang Suisui)", weapon: "Stringmaster" },
        ],
        teamBuffs: { buffs: {} },
      },
      YangyangXuanling: { weapon: "AzureOath", teamBuffs: { buffs: {} } },
      Suisui: { weapon: "Cosmicripple", teamBuffs: { buffs: {} } },
    };
    const res = await resolveTeamCharacters({ characterIds: ["YangyangXuanling", "Chisa", "Suisui"] }, characters, [], { enemyConfig: enemy });
    expect(res.slots[1]).toMatchObject({ characterId: "Chisa", buildName: "Moonlit Chisa (Yangyang Suisui)", buildSource: "named" });
    expect(res.characters.Chisa.weapon).toBe("Stringmaster");
    // a name that mentions only one teammate does not qualify
    characters.Chisa.builds[1].name = "Moonlit Chisa (Suisui)";
    const one = await resolveTeamCharacters({ characterIds: ["YangyangXuanling", "Chisa", "Suisui"] }, characters, [], { enemyConfig: enemy });
    expect(one.slots[1].buildSource).toBe("active");
  });

  it("auto: false is a strict passthrough of upstream behaviour", async () => {
    const characters = roster(true);
    const res = await resolveTeamCharacters({ ...team, buildIds: [null, "x", null] }, characters, [], { auto: false });
    expect(res.characters).toBe(characters);
    expect(res.buildIds).toEqual([null, "x", null]);
    expect(res.slots.every((s) => s.buffSource === "off")).toBe(true);
  });
});

describe("resolveTeamCharacters: the 2026-09-15 audit rules", () => {
  it("reads who hands off to whom from the recorded handoffs, else from the block order of the actions", () => {
    const ids = ["Galbrena", "Phrolova", "Lucilla"];
    // recorded by the wuwa_calc import: Lucilla's Outro goes to Galbrena even though Phrolova's off-field hits interleave
    const recorded = outroRecipients({ characterIds: ids, handoffs: { Lucilla: ["Galbrena"], Phrolova: ["Lucilla"], Galbrena: ["Phrolova"] } });
    expect([...recorded.get("Lucilla")!]).toEqual(["Galbrena"]);
    // a hand-built team: blocks in slot order → 0 → 1 → 2 → 0
    const actions = [0, 0, 1, 1, 1, 2, 2].map((slot, i) => ({ slot, order: i + 1, type: "basic" }));
    const blocks = outroRecipients({ characterIds: ids, actions });
    expect([...blocks.get("Galbrena")!]).toEqual(["Phrolova"]);
    expect([...blocks.get("Phrolova")!]).toEqual(["Lucilla"]);
    expect([...blocks.get("Lucilla")!]).toEqual(["Galbrena"]);
    // nothing known: empty, so every teammate keeps receiving (the old rule)
    expect(outroRecipients({ characterIds: ids }).size).toBe(0);
    expect(outroRecipients({ characterIds: ids, actions: [{ slot: 0, order: 1 }] }).size).toBe(0);
  });

  it("gives an incoming-Resonator buff only to the one who follows the provider's Outro", async () => {
    // Iuno's "From Gloom to Gleam" is worded for the incoming Resonator; Augusta follows Iuno, Shorekeeper does not
    const characters = roster(true);
    const withHandoffs = { ...team, handoffs: { Iuno: ["Augusta"], Augusta: ["Shorekeeper"], Shorekeeper: ["Iuno"] } };
    const res = await resolveTeamCharacters(withHandoffs, characters, [], { enemyConfig: enemy });
    const shorekeeper = res.slots[2];
    expect(shorekeeper.buffSource).toBe("derived");
    expect(res.characters.Shorekeeper.teamBuffs.buffs.OutroSkillFromGloomtoGleam).toBeUndefined();
    expect(shorekeeper.skipped.find((x) => x.key === "OutroSkillFromGloomtoGleam")?.reason).toBe("outro handoff goes to Augusta");
    // Iuno's Blessing of the Wan Light is team-wide and still reaches her
    expect(res.characters.Shorekeeper.teamBuffs.buffs.BlessingoftheWanLight?.isEnabled).toBe(true);
    // Augusta's panel names Iuno + Shorekeeper, so it is kept verbatim, handoffs or not
    expect(res.slots[0].buffSource).toBe("panel");
  });

  it("keeps a window worded for 'incoming Resonators' team-wide even when a handoff is recorded", async () => {
    // Suisui's Floral Epistle tiers: anyone who enters her landscape gets them (and passes the 600 one on), so Xuanling
    // holds them in Riley's run although Suisui's own Outro goes to Chisa
    const characters = {
      YangyangXuanling: { weapon: "AzureOath", teamBuffs: { selectedCharacter1: null, selectedCharacter2: null, buffs: {} } },
      Suisui: { weapon: "Variation", resonanceChains: {}, teamBuffs: { selectedCharacter1: null, selectedCharacter2: null, buffs: {} } },
      Chisa: { weapon: "Kumokiri", resonanceChains: {}, teamBuffs: { selectedCharacter1: null, selectedCharacter2: null, buffs: {} } },
    } as Record<string, any>;
    const res = await resolveTeamCharacters(
      { characterIds: ["YangyangXuanling", "Suisui", "Chisa"], enemyConfig: {}, handoffs: { Suisui: ["Chisa"], Chisa: ["YangyangXuanling"], YangyangXuanling: ["Suisui"] } },
      characters, [], { enemyConfig: enemy },
    );
    const xl = res.characters.YangyangXuanling.teamBuffs.buffs as Record<string, { isEnabled: boolean }>;
    expect(xl.OutroSkillRipplingWaters400FloralEpistle?.isEnabled).toBe(true);
    expect(xl.OutroSkillRipplingWaters600FloralEpistle?.isEnabled).toBe(true);
    expect(xl.OutroSkillRipplingWaters?.isEnabled).toBe(true);
  });

  it("gives the whole team a buff worded for all, though the same Outro heals the next character (Verina's Blossom)", async () => {
    // "Verina heals the next character … All characters on nearby teams gain 15% All-Type DMG Deepen": the heal is the
    // handoff, the amplify is everyone's. Read as a handoff, Sanhua (who does not follow Verina here) lost it.
    expect(isHandoff("Verina heals the next character by 19% of her ATK per second for 6s. All characters on nearby teams gain 15% All-Type DMG Deepen for 30s.")).toBe(false);
    // a real handoff that names other teams in passing stays one
    expect(isHandoff("The next character (or other characters on a nearby team that activates an Outro Skill) gains 38% Heavy Attack DMG Deepen for 14 seconds.")).toBe(true);
    expect(isHandoff("The incoming Resonator has their Basic Attack DMG Amplified by 38% for 14s or until they are switched out.")).toBe(true);
    // Static Mist's wording for the same one member: its ATK had gone to all three (batch 14's second check)
    expect(isHandoff("When Outro Skill is released, increases the switched-in Resonator's ATK by 10%/12.5%/15%/17.5%/20%, stacking up to 1 time(s). This effect lasts for 14s.")).toBe(true);
    // "incoming Resonators", plural, is a window every member passes through, not one receiver
    expect(isHandoff("If there is Ceaseless Landscape left on the field, incoming Resonators gain the following effect.")).toBe(false);
    const characters = {
      Augusta: { weapon: "ThunderflareDominion", teamBuffs: { selectedCharacter1: null, selectedCharacter2: null, buffs: {} } },
      Verina: { weapon: "Variation", resonanceChains: {}, teamBuffs: { selectedCharacter1: null, selectedCharacter2: null, buffs: {} } },
      Sanhua: { weapon: "EmeraldofGenesis", resonanceChains: {}, teamBuffs: { selectedCharacter1: null, selectedCharacter2: null, buffs: {} } },
    } as Record<string, any>;
    const res = await resolveTeamCharacters(
      { characterIds: ["Augusta", "Verina", "Sanhua"], enemyConfig: {}, handoffs: { Verina: ["Augusta"], Augusta: ["Sanhua"], Sanhua: ["Verina"] } },
      characters, [], { enemyConfig: enemy },
    );
    for (const receiver of ["Augusta", "Sanhua"]) {
      const buffs = res.characters[receiver].teamBuffs.buffs as Record<string, { isEnabled: boolean }>;
      expect(buffs.OutroSkillBlossom?.isEnabled, receiver).toBe(true);
    }
    // Sanhua's own Outro is a handoff to Verina: Augusta does not hold it
    expect((res.characters.Augusta.teamBuffs.buffs as Record<string, unknown>).Silversnow).toBeUndefined();
  });

  it("brings only the Resonance Mode a provider is in, and reads an S2-named sequence buff as a sequence buff", async () => {
    const characters = {
      Aemeath: { weapon: "EverbrightPolestar", activeStance: "Tune Rupture", teamBuffs: { selectedCharacter1: null, selectedCharacter2: null, buffs: {} } },
      Denia: { weapon: "ForgedDwarfStar", activeStance: "Fusion Burst", teamBuffs: { selectedCharacter1: null, selectedCharacter2: null, buffs: {} } },
      Suisui: { weapon: "Variation", resonanceChains: {}, teamBuffs: { selectedCharacter1: null, selectedCharacter2: null, buffs: {} } },
    } as Record<string, any>;
    const res = await resolveTeamCharacters({ characterIds: ["Aemeath", "Denia", "Suisui"], enemyConfig: {} }, characters, [], { enemyConfig: enemy });
    const suisui = res.characters.Suisui.teamBuffs.buffs as Record<string, { isEnabled: boolean }>;
    // Aemeath in Tune Rupture: her Fusion Burst outro variants stay home; Denia in Fusion Burst: her Tune Strain ones do
    expect(suisui.SilentProtectionTuneRupture?.isEnabled).toBe(true);
    expect(suisui.SilentProtectionFusionBurst).toBeUndefined();
    expect(suisui.SilentProtectionFusionBurstAppliers).toBeUndefined();
    expect(suisui.OutroSkillUnfinishedLiesFusionBurst?.isEnabled).toBe(true);
    expect(suisui.OutroSkillUnfinishedLiesTuneStrain).toBeUndefined();
    expect(suisui.OutroSkillUnfinishedLiesTuneStrain2).toBeUndefined();
    expect(res.slots[2].skipped.find((x) => x.key === "OutroSkillUnfinishedLiesTuneStrain2")?.reason).toBe("Tune Strain mode; Denia is in Fusion Burst");
    // Suisui at S0: her "S2: Clouds Pour Like Molten Gold" (+50% Crit DMG) must not reach Aemeath
    const aemeath = res.characters.Aemeath.teamBuffs.buffs as Record<string, { isEnabled: boolean }>;
    expect(aemeath.S2CloudsPourLikeMoltenGold).toBeUndefined();
    expect(res.slots[0].skipped.find((x) => x.key === "S2CloudsPourLikeMoltenGold")?.reason).toBe("needs S2");
    expect(aemeath.CarelessLandscape?.isEnabled).toBe(true);
  });
});

describe("resolveTeamCharacters: a mode's add-on tier needs the receiver to inflict the mode's status", () => {
  // Aemeath's Silent Protection: everyone but her gets 10 % All DMG Amplification in her mode, "increased to 20 % for
  // Resonators who inflict Tune Rupture - Shifting" (Tune Rupture) / "… Fusion Burst" (Fusion Burst). Riley's kit
  // upgrades a member only once they apply the status themselves; the kits that lay it are the ones in that mode.
  const blank = { selectedCharacter1: null, selectedCharacter2: null, buffs: {} };
  type Buffs = Record<string, { isEnabled: boolean }>;

  it("Tune Rupture: Lynae (lays Shifting) gets 10 % + 10 %, Mornye only the base 10 %", async () => {
    const characters = {
      Aemeath: { weapon: "EverbrightPolestar", activeStance: "Tune Rupture", teamBuffs: blank },
      Mornye: { teamBuffs: blank },
      Lynae: { activeStance: "Tune Rupture", teamBuffs: blank },
    } as Record<string, any>;
    const res = await resolveTeamCharacters({ characterIds: ["Aemeath", "Mornye", "Lynae"], enemyConfig: {} }, characters, [], { enemyConfig: enemy });
    const lynae = res.characters.Lynae.teamBuffs.buffs as Buffs;
    const mornye = res.characters.Mornye.teamBuffs.buffs as Buffs;
    expect(lynae.SilentProtectionTuneRupture?.isEnabled).toBe(true);
    expect(lynae.SilentProtectionTuneRuptureShifting?.isEnabled).toBe(true);
    expect(mornye.SilentProtectionTuneRupture?.isEnabled).toBe(true);
    expect(mornye.SilentProtectionTuneRuptureShifting).toBeUndefined();
    expect(res.slots[1].skipped.find((x) => x.key === "SilentProtectionTuneRuptureShifting")?.reason).toBe(
      "only for a member who inflicts Tune Rupture - Shifting; Mornye doesn't",
    );
    // Aemeath never receives her own Outro
    expect((res.characters.Aemeath.teamBuffs.buffs as Buffs).SilentProtectionTuneRupture).toBeUndefined();
  });

  it("Fusion Burst: Denia in Fusion Burst gets the Appliers tier, Chisa only the base", async () => {
    const characters = {
      Aemeath: { weapon: "EverbrightPolestar", activeStance: "Fusion Burst", teamBuffs: blank },
      Denia: { activeStance: "Fusion Burst", teamBuffs: blank },
      Chisa: { teamBuffs: blank },
    } as Record<string, any>;
    const res = await resolveTeamCharacters({ characterIds: ["Chisa", "Denia", "Aemeath"], enemyConfig: {} }, characters, [], { enemyConfig: enemy });
    const denia = res.characters.Denia.teamBuffs.buffs as Buffs;
    const chisa = res.characters.Chisa.teamBuffs.buffs as Buffs;
    expect(denia.SilentProtectionFusionBurst?.isEnabled).toBe(true);
    expect(denia.SilentProtectionFusionBurstAppliers?.isEnabled).toBe(true);
    expect(chisa.SilentProtectionFusionBurst?.isEnabled).toBe(true);
    expect(chisa.SilentProtectionFusionBurstAppliers).toBeUndefined();
    expect(res.slots[0].skipped.find((x) => x.key === "SilentProtectionFusionBurstAppliers")?.reason).toBe(
      "only for a member who inflicts Fusion Burst; Chisa doesn't",
    );
  });

  it("a member in another mode lays another status: Denia in Fusion Burst and Lynae in Tune Strain keep the base tier", async () => {
    const characters = {
      Aemeath: { weapon: "EverbrightPolestar", activeStance: "Tune Rupture", teamBuffs: blank },
      Denia: { activeStance: "Fusion Burst", teamBuffs: blank },
      Lynae: { activeStance: "Tune Strain", teamBuffs: blank },
    } as Record<string, any>;
    const res = await resolveTeamCharacters({ characterIds: ["Denia", "Lynae", "Aemeath"], enemyConfig: {} }, characters, [], { enemyConfig: enemy });
    for (const id of ["Denia", "Lynae"]) {
      const buffs = res.characters[id].teamBuffs.buffs as Buffs;
      expect(buffs.SilentProtectionTuneRupture?.isEnabled).toBe(true);
      expect(buffs.SilentProtectionTuneRuptureShifting).toBeUndefined();
    }
  });

  it("a member with no stored mode is in their kit's default one (Lynae: Tune Rupture) and qualifies by it", async () => {
    const characters = {
      Aemeath: { weapon: "EverbrightPolestar", activeStance: "Tune Rupture", teamBuffs: blank },
      Mornye: { teamBuffs: blank },
      Lynae: { teamBuffs: blank },
    } as Record<string, any>;
    const res = await resolveTeamCharacters({ characterIds: ["Aemeath", "Mornye", "Lynae"], enemyConfig: {} }, characters, [], { enemyConfig: enemy });
    expect((res.characters.Lynae.teamBuffs.buffs as Buffs).SilentProtectionTuneRuptureShifting?.isEnabled).toBe(true);
    expect((res.characters.Mornye.teamBuffs.buffs as Buffs).SilentProtectionTuneRuptureShifting).toBeUndefined();
  });
});

describe("resolveTeamCharacters: a team with Lily (3.8)", { timeout: 30_000 }, () => {
  // Lily's kit is the first built on Unison conditions and on a stack count the team's own loop decides. Riley's kit
  // (vendor/wuwa_calc lily.ts): Dream Aroma is one stack per teammate's Intro between her visits, two from S1, and her
  // own Intro ends it; Silvered Dream's ATK is paid to "a Boon reactor, the only ones holding it".
  const blank = { selectedCharacter1: null, selectedCharacter2: null, buffs: {} };
  type Entry = { isEnabled: boolean; stacks?: number; baseAttrValue?: number; refinement?: unknown };
  const NODES = [
    "SequenceNode1LookWhiteFlowersFromTheRuinsOfDreams",
    "SequenceNode2ListenARequiemFromTheDreamCradle",
    "SequenceNode3MayYourSoulWanderNoMore",
    "SequenceNode4MayYourPastSinkIntoSilence",
    "SequenceNode5MayYouFindPeaceInEndlessLight",
    "SequenceNode6MayMyReverieNeverEnd",
  ];
  // Energy Regen past the 260 % her buffs ask for in full: two ER 3-costs and an ER line on every echo
  const erEcho = (set: string, i: number) => ({
    echoId: `${set}-${i}`,
    echo: "Hurriclaw",
    echoSet: set,
    type: i === 0 ? 4 : i < 3 ? 3 : 1,
    rank: 5,
    stat: i === 1 || i === 2 ? "EnergyRegen" : "HP",
    echoSubStatsType1: "EnergyRegen",
    echoSubStatsValue1: 12.4,
  });
  const lily = (sequence: number, weapon: string, set = "FlowerofTingedYearning") => ({
    weapon,
    weapons: { [weapon]: { refinement: "1" } },
    resonanceChains: Object.fromEntries(NODES.map((key, i) => [key, { isEnabled: i < sequence }])),
    echoes: Object.fromEntries([0, 1, 2, 3, 4].map((i) => [i, erEcho(set, i)])),
    teamBuffs: blank,
  });
  const buffsOf = (res: Awaited<ReturnType<typeof resolveTeamCharacters>>, id: string) => res.characters[id].teamBuffs.buffs as Record<string, Entry>;
  const skippedOf = (res: Awaited<ReturnType<typeof resolveTeamCharacters>>, id: string, key: string) =>
    res.slots.find((s) => s.characterId === id)!.skipped.find((x) => x.key === key)?.reason;

  it("keeps a buff for a Resonator who can use Unison away from one who can't", async () => {
    const characters = { Galbrena: { weapon: "LuxUmbra", teamBuffs: blank }, Lily: lily(2, "Lullaby"), Qiuyuan: { weapon: "EmeraldSentence", teamBuffs: blank } } as Record<string, any>;
    const res = await resolveTeamCharacters({ characterIds: ["Galbrena", "Lily", "Qiuyuan"], enemyConfig: {} }, characters, [], { enemyConfig: enemy });
    for (const id of ["Galbrena", "Qiuyuan"]) {
      const buffs = buffsOf(res, id);
      // +7 % ATK per Unison Boon stack, +16 % ATK from her weapon, +15 % ATK from her set: all three are worded for a
      // Resonator who gains Unison or answers it, and neither of these two has it in their kit
      expect(buffs.SilveredDreamATK, id).toBeUndefined();
      expect(buffs.LullabyATK, id).toBeUndefined();
      expect(buffs.FlowerofTingedYearningUnison, id).toBeUndefined();
      // what she gives anybody stays: the Outro's 25 %, the Echo Skill crit, the weapon's Echo Skill bonus, the set's 10 %
      expect(buffs.OutroSkillBloomingFragrance?.isEnabled, id).toBe(true);
      expect(buffs.SilveredDreamEchoCrit?.isEnabled, id).toBe(true);
      expect(buffs.LullabyEchoDMG, id).toMatchObject({ isEnabled: true, refinement: "1" });
      expect(buffs.FlowerofTingedYearning?.isEnabled, id).toBe(true);
    }
    expect(skippedOf(res, "Galbrena", "SilveredDreamATK")).toBe("only for a Resonator who can trigger Unison Response; Galbrena can't");
    expect(skippedOf(res, "Galbrena", "LullabyATK")).toBe("only for a Resonator who gains Unison or triggers Unison Response; Galbrena doesn't");
    expect(skippedOf(res, "Qiuyuan", "FlowerofTingedYearningUnison")).toBe("only for a Resonator who gains Unison or triggers Unison Response; Qiuyuan doesn't");
    // the engine reads what is left the way the calculator does: her Echo Skill crit as a Crit Rate for one attack type
    const galbrena = await buildCharacterCalculationContext("Galbrena", res.characters, enemy, []);
    expect(galbrena.teamBuffsData["CritRate:Echo"]).toBeCloseTo(0.1, 6);
    expect(galbrena.teamBuffsData["CritDMG:Echo"]).toBeCloseTo(0.2, 6);
  });

  it("gives those buffs to the kits that have Unison: a responder gets all three, Jinhsi the two worded for gaining it", async () => {
    const characters = { Hsin: { teamBuffs: blank }, Lily: lily(2, "Lullaby"), Suoming: { teamBuffs: blank }, Jinhsi: { teamBuffs: blank } } as Record<string, any>;
    const boon = await resolveTeamCharacters({ characterIds: ["Hsin", "Lily", "Suoming"], enemyConfig: {} }, characters, [], { enemyConfig: enemy });
    for (const id of ["Hsin", "Suoming"]) {
      const buffs = buffsOf(boon, id);
      expect(buffs.SilveredDreamATK?.isEnabled, id).toBe(true);
      expect(buffs.LullabyATK, id).toMatchObject({ isEnabled: true, refinement: "1" });
      expect(buffs.FlowerofTingedYearningUnison?.isEnabled, id).toBe(true);
    }
    // "each stack of Unison Boon on the team … counting up to 4": the stacks the receiver can hold, not the buff's own cap.
    // Two by the kit; Hsin in Unison mode raises a teammate's to three (her own +1 is a switch on her build)
    expect(buffsOf(boon, "Hsin").SilveredDreamATK.stacks).toBe(2);
    expect(buffsOf(boon, "Suoming").SilveredDreamATK.stacks).toBe(3);
    // Lily holds no Unison herself: Hsin's Shared Light (for those who gain Unison) and Suoming's Unison Boon rider pass her by
    expect(buffsOf(boon, "Lily").OutroSkillHerselfaThousandLanterns).toBeUndefined();
    expect(buffsOf(boon, "Lily").OutroSkillCanopyRumbleUnison).toBeUndefined();
    expect(buffsOf(boon, "Lily").OutroSkillCanopyRumble?.isEnabled).toBe(true);

    const jinhsi = await resolveTeamCharacters({ characterIds: ["Jinhsi", "Lily", "Suoming"], enemyConfig: {} }, characters, [], { enemyConfig: enemy });
    expect(buffsOf(jinhsi, "Jinhsi").LullabyATK?.isEnabled).toBe(true);
    expect(buffsOf(jinhsi, "Jinhsi").FlowerofTingedYearningUnison?.isEnabled).toBe(true);
    expect(buffsOf(jinhsi, "Jinhsi").SilveredDreamATK).toBeUndefined();

    // Hsin outside her Unison mode has none of it
    const flare = await resolveTeamCharacters(
      { characterIds: ["Hsin", "Lily", "Suoming"], enemyConfig: {} },
      { ...characters, Hsin: { activeStance: "Electro Flare", teamBuffs: blank } }, [], { enemyConfig: enemy },
    );
    expect(buffsOf(flare, "Hsin").SilveredDreamATK).toBeUndefined();
    expect(buffsOf(flare, "Hsin").LullabyATK).toBeUndefined();
  });

  it("counts a buff worded per stack of Unison Boon by the stacks its receiver holds: none for a kit with no Unison Boon", async () => {
    // Suoming's Sunken Seal rider ("an additional 20% for each stack of Unison Boon they have, up to 40%"), her S2
    // ("10%, plus an additional 6% for each stack …") and her S6 (each stack's effect raised). Calcharo holds no Unison
    // Boon: until batch 14 he got the rider's whole 40 % Electro DMG Bonus.
    const nodes = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`SequenceNode${i + 1}`, { isEnabled: true }]));
    const characters = {
      Suoming: { weapon: "Variation", resonanceChains: nodes(6), teamBuffs: blank },
      Calcharo: { teamBuffs: blank },
      Hsin: { teamBuffs: blank },
    } as Record<string, any>;
    const res = await resolveTeamCharacters({ characterIds: ["Calcharo", "Suoming", "Hsin"], enemyConfig: {} }, characters, [], { enemyConfig: enemy });
    const calcharo = buffsOf(res, "Calcharo");
    // what her Outro gives anyone stays
    expect(calcharo.SunkenSealForgedLock?.isEnabled).toBe(true);
    // the rider and the S6 are nothing at no stack: left out, with the reason
    expect(calcharo.SunkenSealForgedLockUnison).toBeUndefined();
    expect(calcharo.SequenceNode6NineShadowsAtHerSide).toBeUndefined();
    expect(skippedOf(res, "Calcharo", "SunkenSealForgedLockUnison")).toBe("counts the Unison Boon stacks its receiver holds; Calcharo holds none");
    expect(skippedOf(res, "Calcharo", "SequenceNode6NineShadowsAtHerSide")).toBe("counts the Unison Boon stacks its receiver holds; Calcharo holds none");
    // the S2 keeps its 10 % Crit DMG, which the calculator gives beside the stacks
    expect(calcharo.S2BreakingThunderSlayingEvil).toMatchObject({ isEnabled: true, stacks: 0 });
    const ctx = await buildCharacterCalculationContext("Calcharo", res.characters, enemy, []);
    expect(ctx.teamBuffsData.CritDMG).toBeCloseTo(0.1, 6);
    expect(ctx.teamBuffsData.Electro ?? 0).toBeCloseTo(0.3, 6);
    // Hsin answers a Unison Response: she holds the stacks, so the rider and both nodes count them
    const hsin = buffsOf(res, "Hsin");
    expect(hsin.SunkenSealForgedLockUnison?.stacks).toBeGreaterThan(0);
    expect(hsin.S2BreakingThunderSlayingEvil?.stacks).toBeGreaterThan(0);
    expect(hsin.SequenceNode6NineShadowsAtHerSide?.stacks).toBeGreaterThan(0);
    expect(skippedOf(res, "Hsin", "SunkenSealForgedLockUnison")).toBeUndefined();
  });

  it("counts Dream Aroma by the Intros her teammates cast between her visits: one each, two each from S1", async () => {
    const roster = (sequence: number) => ({ Galbrena: { weapon: "LuxUmbra", teamBuffs: blank }, Lily: lily(sequence, "Cadenza", "CelestialLight"), Qiuyuan: { weapon: "EmeraldSentence", teamBuffs: blank } }) as Record<string, any>;
    const ids = ["Galbrena", "Lily", "Qiuyuan"];
    // the loop Lily → Galbrena → Qiuyuan → Lily: Galbrena fights on her own Intro's stack, Qiuyuan on both
    const handoffs = { Lily: ["Galbrena"], Galbrena: ["Qiuyuan"], Qiuyuan: ["Lily"] };

    const s0 = await resolveTeamCharacters({ characterIds: ids, enemyConfig: {}, handoffs }, roster(0), [], { enemyConfig: enemy });
    expect(buffsOf(s0, "Galbrena").DreamAroma.stacks).toBe(1);
    expect(buffsOf(s0, "Qiuyuan").DreamAroma.stacks).toBe(2);
    // fed from her real Energy Regen, as every stat-scaled buff is
    const lilyStats = await buildCharacterCalculationContext("Lily", s0.characters, enemy, []);
    const er = Math.round((lilyStats.finalStats.energyRegen as number) * 1000) / 10;
    expect(er).toBeGreaterThanOrEqual(260);
    expect(buffsOf(s0, "Galbrena").DreamAroma.baseAttrValue).toBe(er);
    // one stack is 7 % ATK at that Energy Regen: the second in line has exactly 7 points more than the first
    const first = await buildCharacterCalculationContext("Galbrena", s0.characters, enemy, []);
    const swapped = await resolveTeamCharacters({ characterIds: ids, enemyConfig: {}, handoffs: { Lily: ["Qiuyuan"], Qiuyuan: ["Galbrena"], Galbrena: ["Lily"] } }, roster(0), [], { enemyConfig: enemy });
    const second = await buildCharacterCalculationContext("Galbrena", swapped.characters, enemy, []);
    expect(buffsOf(swapped, "Galbrena").DreamAroma.stacks).toBe(2);
    expect((second.teamBuffsData.ATK as number) - (first.teamBuffsData.ATK as number)).toBeCloseTo(0.07, 6);

    // a team with no recorded order: the count the loop reaches, never the buff's own cap of 4 at S0
    const unordered = await resolveTeamCharacters({ characterIds: ids, enemyConfig: {} }, roster(0), [], { enemyConfig: enemy });
    expect(buffsOf(unordered, "Galbrena").DreamAroma.stacks).toBe(2);
    expect(buffsOf(unordered, "Qiuyuan").DreamAroma.stacks).toBe(2);

    // S1 doubles each Intro; S2's crit rides on the same stacks
    const s2 = await resolveTeamCharacters({ characterIds: ids, enemyConfig: {}, handoffs }, roster(2), [], { enemyConfig: enemy });
    expect(buffsOf(s2, "Galbrena").DreamAroma.stacks).toBe(2);
    expect(buffsOf(s2, "Qiuyuan").DreamAroma.stacks).toBe(4);
    expect(buffsOf(s2, "Galbrena").SequenceNode2ListenARequiemFromTheDreamCradle.stacks).toBe(2);
    expect(buffsOf(s2, "Qiuyuan").SequenceNode2ListenARequiemFromTheDreamCradle.stacks).toBe(4);
    expect(buffsOf(s0, "Qiuyuan").SequenceNode2ListenARequiemFromTheDreamCradle).toBeUndefined();

    // two members: one teammate, one Intro
    const duo = await resolveTeamCharacters({ characterIds: ["Galbrena", "Lily", null], enemyConfig: {} }, roster(0), [], { enemyConfig: enemy });
    expect(buffsOf(duo, "Galbrena").DreamAroma.stacks).toBe(1);
  });

  it("counts a Lily with no build as S0 with the Energy Regen her kit is built for", async () => {
    const characters = { Galbrena: { weapon: "LuxUmbra", teamBuffs: blank }, Qiuyuan: { weapon: "EmeraldSentence", teamBuffs: blank } } as Record<string, any>;
    const res = await resolveTeamCharacters({ characterIds: ["Galbrena", "Lily", "Qiuyuan"], enemyConfig: {} }, characters, [], { enemyConfig: enemy });
    const buffs = buffsOf(res, "Galbrena");
    expect(buffs.DreamAroma).toMatchObject({ isEnabled: true, stacks: 2, baseAttrValue: 260 });
    expect(buffs.OutroSkillBloomingFragrance?.isEnabled).toBe(true);
    expect(buffs.SilveredDreamATK).toBeUndefined();
    expect(buffs.SequenceNode2ListenARequiemFromTheDreamCradle).toBeUndefined();
    expect(buffs.LullabyEchoDMG).toBeUndefined();
  });
});

describe("resolveTeamCharacters: version 4.0 (Anna, the two new sets, Off-Tune Buildup Rate)", { timeout: 30_000 }, () => {
  const blank = { selectedCharacter1: null, selectedCharacter2: null, buffs: {} };
  type Entry = { isEnabled: boolean; stacks?: number; baseAttrValue?: number };
  type Resolution = Awaited<ReturnType<typeof resolveTeamCharacters>>;
  const NODES = ["SequenceNode1ScarletVerdict", "SequenceNode2NewMoonEclipsed", "SequenceNode3FullMoonCrowned", "SequenceNode4BeyondTheSunWithinTheShade", "SequenceNode5FlawedJustice", "SequenceNode6EvernightRevelry"];
  const anna = (sequence = 0, extra: Record<string, unknown> = {}) => ({
    weapon: "NightmaresDesire",
    resonanceChains: Object.fromEntries(NODES.map((key, i) => [key, { isEnabled: i < sequence }])),
    teamBuffs: blank,
    ...extra,
  });
  const resolve = (ids: string[], characters: Record<string, any>, extra: Record<string, unknown> = {}): Promise<Resolution> =>
    resolveTeamCharacters({ characterIds: ids, enemyConfig: {}, ...extra }, characters, [], { enemyConfig: enemy });
  const buffsOf = (res: Resolution, id: string) => res.characters[id].teamBuffs.buffs as Record<string, Entry>;
  const skippedOf = (res: Resolution, id: string, key: string) => res.slots.find((s) => s.characterId === id)!.skipped.find((x) => x.key === key)?.reason;

  describe("Anna's Resonance Mode, which the calculator has no switch for", () => {
    const concordHit = { slot: 0, order: 0, type: "forteCircuit", key: "TuneConcordResponseBloomOfVoracityDMG" };
    const ruptureHit = { ...concordHit, key: "TuneRuptureResponseBloomOfVoracityDMG" };
    const characters = { Anna: anna(), Augusta: { teamBuffs: blank }, Verina: { teamBuffs: blank } } as Record<string, any>;
    const ids = ["Anna", "Augusta", "Verina"];

    it("is Tune Concord when nothing says otherwise: one of the two Outro Skills, never both", async () => {
      const augusta = buffsOf(await resolve(ids, characters), "Augusta");
      expect(augusta.OutroSkillLingeringScentTuneConcord?.isEnabled).toBe(true);
      expect(augusta.OutroSkillLingeringScentTuneRupture).toBeUndefined();
      expect(augusta.OutroSkillLingeringScentTuneRuptureShifting).toBeUndefined();
      expect(augusta.Bloodbathed).toMatchObject({ isEnabled: true, stacks: 40 });
    });

    it("is the one the team's own loop presses", async () => {
      const rupture = buffsOf(await resolve(ids, characters, { actions: [ruptureHit] }), "Augusta");
      expect(rupture.OutroSkillLingeringScentTuneRupture?.isEnabled).toBe(true);
      expect(rupture.OutroSkillLingeringScentTuneConcord).toBeUndefined();
      const concord = buffsOf(await resolve(ids, characters, { actions: [concordHit] }), "Augusta");
      expect(concord.OutroSkillLingeringScentTuneConcord?.isEnabled).toBe(true);
      expect(concord.OutroSkillLingeringScentTuneRupture).toBeUndefined();
      // a line switched off says nothing, and neither does another member's
      for (const action of [{ ...ruptureHit, isDisabled: true }, { ...ruptureHit, slot: 1 }]) {
        expect(buffsOf(await resolve(ids, characters, { actions: [action] }), "Augusta").OutroSkillLingeringScentTuneConcord?.isEnabled).toBe(true);
      }
    });

    it("follows a teammate in Tune Rupture, whose Shifting then earns the rest of the Outro", async () => {
      const team = { Anna: anna(), Lynae: { activeStance: "Tune Rupture", teamBuffs: blank }, Verina: { teamBuffs: blank } } as Record<string, any>;
      const res = await resolve(["Anna", "Lynae", "Verina"], team);
      const lynae = buffsOf(res, "Lynae");
      expect(lynae.OutroSkillLingeringScentTuneRupture?.isEnabled).toBe(true);
      expect(lynae.OutroSkillLingeringScentTuneRuptureShifting?.isEnabled).toBe(true);
      expect(buffsOf(res, "Verina").OutroSkillLingeringScentTuneRuptureShifting).toBeUndefined();
      expect(skippedOf(res, "Verina", "OutroSkillLingeringScentTuneRuptureShifting")).toBe("only for a member who inflicts Tune Rupture - Shifting; Verina doesn't");
      // the loop outranks the teammate
      const concord = buffsOf(await resolve(["Anna", "Lynae", "Verina"], team, { actions: [concordHit] }), "Lynae");
      expect(concord.OutroSkillLingeringScentTuneConcord?.isEnabled).toBe(true);
      expect(concord.OutroSkillLingeringScentTuneRupture).toBeUndefined();
      // and a Lynae in Tune Strain is no reason for Tune Rupture
      const strain = buffsOf(await resolve(["Anna", "Lynae", "Verina"], { ...team, Lynae: { activeStance: "Tune Strain", teamBuffs: blank } }), "Lynae");
      expect(strain.OutroSkillLingeringScentTuneConcord?.isEnabled).toBe(true);
    });

    it("picks the half of S2 that belongs to it, and S2 only from S2 on", async () => {
      const team = (sequence: number) => ({ Anna: anna(sequence), Lynae: { activeStance: "Tune Rupture", teamBuffs: blank }, Mornye: { teamBuffs: blank } }) as Record<string, any>;
      const ids3 = ["Anna", "Lynae", "Mornye"];
      const s2 = buffsOf(await resolve(ids3, team(2)), "Lynae");
      expect(s2.SequenceNode2NewMoonEclipsed).toMatchObject({ isEnabled: true, stacks: 40 });
      expect(s2.SequenceNode2NewMoonEclipsedTuneConcord).toBeUndefined();
      expect(s2.SequenceNode6EvernightRevelry).toBeUndefined();
      expect(buffsOf(await resolve(ids3, team(1)), "Lynae").SequenceNode2NewMoonEclipsed).toBeUndefined();
      expect(buffsOf(await resolve(ids3, team(6)), "Lynae").SequenceNode6EvernightRevelry?.isEnabled).toBe(true);
      const concord = buffsOf(await resolve(ids3, team(2), { actions: [concordHit] }), "Lynae");
      expect(concord.SequenceNode2NewMoonEclipsed).toBeUndefined();
      expect(concord.SequenceNode2NewMoonEclipsedTuneConcord).toBeUndefined(); // Lynae inflicts no Tune Concord - Shifting
    });

    it("everything Anna's Outro Skill hands over goes to the member after Anna, and to nobody else", async () => {
      const team = { Anna: anna(6), Lynae: { activeStance: "Tune Rupture", teamBuffs: blank }, Aemeath: { weapon: "EverbrightPolestar", activeStance: "Tune Rupture", teamBuffs: blank } } as Record<string, any>;
      const res = await resolve(["Anna", "Lynae", "Aemeath"], team, { handoffs: { Anna: ["Aemeath"] } });
      const keys = ["OutroSkillLingeringScentTuneRupture", "OutroSkillLingeringScentTuneRuptureShifting", "Bloodbathed", "SequenceNode2NewMoonEclipsed", "SequenceNode6EvernightRevelry"];
      for (const key of keys) {
        expect(buffsOf(res, "Aemeath")[key]?.isEnabled, key).toBe(true);
        expect(buffsOf(res, "Lynae")[key], key).toBeUndefined();
        expect(skippedOf(res, "Lynae", key), key).toBe("outro handoff goes to Aemeath");
      }
    });
  });

  describe("a buff that grows with Off-Tune Buildup Rate over 100%", () => {
    const rupture = { activeStance: "Tune Rupture", teamBuffs: blank };
    it("Bloodbathed's Tune Break Boost reads what Mornye raises the rate to, and is nothing without Mornye", async () => {
      const team = (chains: Record<string, any> = {}) => ({ Anna: anna(), Lynae: rupture, Mornye: { resonanceChains: chains, teamBuffs: blank } }) as Record<string, any>;
      const s0 = await resolve(["Anna", "Lynae", "Mornye"], team());
      expect(buffsOf(s0, "Lynae").BloodbathedTuneBreakBoost).toMatchObject({ isEnabled: true, baseAttrValue: 150 });
      expect(skippedOf(s0, "Mornye", "BloodbathedTuneBreakBoost")).toBe("only for a member who inflicts Tune Rupture - Shifting; Mornye doesn't");
      const s2 = await resolve(["Anna", "Lynae", "Mornye"], team({ SequenceNode2MorningStarofEntropy: { isEnabled: true } }));
      expect(buffsOf(s2, "Lynae").BloodbathedTuneBreakBoost?.baseAttrValue).toBe(170);
      const without = await resolve(["Anna", "Lynae", "Verina"], { Anna: anna(), Lynae: rupture, Verina: { teamBuffs: blank } });
      expect(buffsOf(without, "Lynae").BloodbathedTuneBreakBoost).toBeUndefined();
      expect(skippedOf(without, "Lynae", "BloodbathedTuneBreakBoost")).toBe("it grows with an Off-Tune Buildup Rate over 100%, and nobody on this team raises it");
      // the engine: 50% over is 40 points of Tune Break Boost
      const lynae = await buildCharacterCalculationContext("Lynae", s0.characters, enemy, []);
      const bare = await buildCharacterCalculationContext("Lynae", without.characters, enemy, []);
      expect(Number(lynae.teamBuffsData.tuneBreakBoost) - Number(bare.teamBuffsData.tuneBreakBoost ?? 0)).toBeGreaterThanOrEqual(0.4 - 1e-9);
    });

    it("Denia's Etched Colors: 10 points for everybody, the 40 only beside Mornye", async () => {
      const team = (third: string) => ({ Denia: { activeStance: "Tune Strain", teamBuffs: blank }, Lynae: { activeStance: "Tune Strain", teamBuffs: blank }, [third]: { teamBuffs: blank } }) as Record<string, any>;
      const beside = buffsOf(await resolve(["Denia", "Lynae", "Mornye"], team("Mornye")), "Lynae");
      expect(beside.InherentSkillEtchedColorsTuneStrain?.isEnabled).toBe(true);
      expect(beside.InherentSkillEtchedColorsOffTuneBuildupRate).toMatchObject({ isEnabled: true, stacks: 150 });
      const without = await resolve(["Denia", "Lynae", "Verina"], team("Verina"));
      expect(buffsOf(without, "Lynae").InherentSkillEtchedColorsTuneStrain?.isEnabled).toBe(true);
      expect(buffsOf(without, "Lynae").InherentSkillEtchedColorsOffTuneBuildupRate).toBeUndefined();
      expect(skippedOf(without, "Lynae", "InherentSkillEtchedColorsOffTuneBuildupRate")).toMatch(/nobody on this team raises it$/);
    });
  });

  describe("the two new sets", () => {
    it("Thorns of Ambition hands its 40% ATK over only from a wearer who inflicts Tune Concord - Shifting", async () => {
      const thorns = fiveOf("ThornsofAmbition");
      const ids = ["Anna", "Augusta", "Verina"];
      const worn = (who: string) => ({ Anna: anna(), Augusta: { teamBuffs: blank }, Verina: { teamBuffs: blank }, [who]: { ...(who === "Anna" ? anna() : { teamBuffs: blank }), echoes: thorns } }) as Record<string, any>;
      expect(buffsOf(await resolve(ids, worn("Anna")), "Augusta").ThornsofAmbition?.isEnabled).toBe(true);
      const rupture = await resolve(ids, worn("Anna"), { actions: [{ slot: 0, order: 0, type: "forteCircuit", key: "TuneRuptureResponseBloomOfVoracityDMG" }] });
      expect(buffsOf(rupture, "Augusta").ThornsofAmbition).toBeUndefined();
      expect(skippedOf(rupture, "Augusta", "ThornsofAmbition")).toBe("only from a wearer who inflicts Tune Concord - Shifting; Anna doesn't");
      expect(buffsOf(await resolve(ids, worn("Verina")), "Augusta").ThornsofAmbition).toBeUndefined();
      // and it is an Outro's: the member after Anna
      const passed = await resolve(ids, worn("Anna"), { handoffs: { Anna: ["Augusta"] } });
      expect(buffsOf(passed, "Augusta").ThornsofAmbition?.isEnabled).toBe(true);
      expect(buffsOf(passed, "Verina").ThornsofAmbition).toBeUndefined();
    });

    it("Vow for Tomorrow reads the wearer's own Energy Regen, not a typical 250%", async () => {
      const er = (line: number) => Object.fromEntries([0, 1, 2, 3, 4].map((i) => [i, { ...echo("VowforTomorrow", i), echoSubStatsType1: "EnergyRegen", echoSubStatsValue1: line }]));
      const team = (line: number) => ({ Verina: { weapon: "Variation", echoes: er(line), teamBuffs: blank }, Augusta: { teamBuffs: blank }, Anna: anna() }) as Record<string, any>;
      const read = async (line: number): Promise<number> => {
        const characters = team(line);
        const value = buffsOf(await resolve(["Verina", "Augusta", "Anna"], characters), "Augusta").VowforTomorrow!.baseAttrValue!;
        const own = await buildCharacterCalculationContext("Verina", characters, enemy, []);
        expect(value).toBeCloseTo(own.finalStats.energyRegen * 100, 1);
        return value;
      };
      expect(await read(12.4)).toBeGreaterThan(await read(6.8));
    });
  });

  describe("a buff that only starts once somebody inflicts a Shifting", () => {
    const strain = { activeStance: "Tune Strain", teamBuffs: blank };
    const holding = (weapon: string, extra: Record<string, unknown> = {}) => ({ weapon, teamBuffs: blank, ...extra });

    it("Denia in Fusion Burst hands out nothing of Etched Colors, the part that grows with Off-Tune Buildup Rate included", async () => {
      const res = await resolve(["Denia", "Lynae", "Mornye"], { Denia: { activeStance: "Fusion Burst", teamBuffs: blank }, Lynae: strain, Mornye: { teamBuffs: blank } });
      for (const key of ["InherentSkillEtchedColorsTuneStrain", "InherentSkillEtchedColorsOffTuneBuildupRate"]) {
        expect(buffsOf(res, "Lynae")[key], key).toBeUndefined();
        expect(skippedOf(res, "Lynae", key), key).toBe("Tune Strain mode; Denia is in Fusion Burst");
      }
    });

    it("the 40% of Denia's Outro goes to whoever inflicts Tune Strain - Shifting: by their mode, or by a kit without modes", async () => {
      const of = async (receiver: string, record: Record<string, unknown>) => {
        const res = await resolve(["Denia", receiver, "Verina"], { Denia: { ...strain, resonanceChains: { SequenceNode2TossedintheTidesofReality: { isEnabled: true }, SequenceNode2TossedintheTidesofRealityTuneStrain: { isEnabled: true } } }, [receiver]: record, Verina: { teamBuffs: blank } });
        return { buffs: buffsOf(res, receiver), why: skippedOf(res, receiver, "OutroSkillUnfinishedLiesTuneStrain2") };
      };
      for (const [id, record] of [["Lynae", strain], ["LuukHerssen", { teamBuffs: blank }], ["Qingxiao", { teamBuffs: blank }]] as const) {
        const { buffs } = await of(id, record);
        expect(buffs.OutroSkillUnfinishedLiesTuneStrain2?.isEnabled, id).toBe(true);
        expect(buffs.SequenceNode2TossedintheTidesofRealityTuneStrain?.isEnabled, id).toBe(true);
      }
      for (const [id, record] of [["Aemeath", { activeStance: "Tune Rupture", teamBuffs: blank }], ["Augusta", { teamBuffs: blank }]] as const) {
        const { buffs, why } = await of(id, record);
        expect(buffs.OutroSkillUnfinishedLiesTuneStrain?.isEnabled, id).toBe(true); // the 15% is anybody's
        expect(buffs.OutroSkillUnfinishedLiesTuneStrain2, id).toBeUndefined();
        expect(buffs.SequenceNode2TossedintheTidesofRealityTuneStrain, id).toBeUndefined();
        expect(why, id).toBe(`only for a member who inflicts Tune Strain - Shifting; ${id} doesn't`);
      }
    });

    it("the 15% and the 40% are one buff at two sizes: the engine counts the 40% alone", async () => {
      const characters = { Denia: strain, LuukHerssen: { teamBuffs: blank }, Verina: { teamBuffs: blank } } as Record<string, any>;
      const res = await resolve(["Denia", "LuukHerssen", "Verina"], characters);
      const panel = res.characters.LuukHerssen.teamBuffs;
      const deepen = async (buffs: Record<string, unknown>) =>
        Number((await buildCharacterCalculationContext("LuukHerssen", { ...res.characters, LuukHerssen: { ...res.characters.LuukHerssen, teamBuffs: { ...panel, buffs } } }, enemy, [])).teamBuffsData.DMGDeepen ?? 0);
      const both = await deepen(panel.buffs);
      const { OutroSkillUnfinishedLiesTuneStrain2: _larger, ...rest } = panel.buffs;
      const { OutroSkillUnfinishedLiesTuneStrain: _smaller, ...none } = rest;
      expect((await deepen(rest)) - (await deepen(none))).toBeCloseTo(0.15, 9);
      expect(both - (await deepen(none))).toBeCloseTo(0.4, 9);
    });

    it("Lucy's and Rebecca's buffs for whoever inflicts Hack - Shifting reach the two of them and nobody else", async () => {
      const res = await resolve(["Lucy", "Rebecca", "Verina"], { Lucy: { teamBuffs: blank }, Rebecca: { teamBuffs: blank, resonanceChains: { SequenceNode2OhHeyChoom: { isEnabled: true }, SequenceNode2OhHeyChoomDMGDeepen: { isEnabled: true } } }, Verina: { teamBuffs: blank } });
      expect(buffsOf(res, "Rebecca").OutroSkillCountermeasureProgramHack?.isEnabled).toBe(true);
      for (const key of ["InherentSkillTagYoureItTuneBreakBoost", "SequenceNode2OhHeyChoomDMGDeepen"]) expect(buffsOf(res, "Lucy")[key]?.isEnabled, key).toBe(true);
      for (const key of ["OutroSkillCountermeasureProgramHack", "InherentSkillTagYoureItTuneBreakBoost", "SequenceNode2OhHeyChoomDMGDeepen"]) {
        expect(buffsOf(res, "Verina")[key], key).toBeUndefined();
        expect(skippedOf(res, "Verina", key), key).toBe("only for a member who inflicts Hack - Shifting; Verina doesn't");
      }
      // worded for the whole team: the same S2's other half
      expect(buffsOf(res, "Verina").SequenceNode2OhHeyChoom?.isEnabled).toBe(true);
    });

    it("a weapon's team buff asks its wielder: Nightmare's Desire, Spectrum Blaster, Skull Thrasher", async () => {
      const on = async (wielder: string, record: Record<string, unknown>, key: string) => {
        const res = await resolve([wielder, "Augusta", "Verina"], { [wielder]: record, Augusta: { teamBuffs: blank }, Verina: { teamBuffs: blank } });
        return buffsOf(res, "Augusta")[key]?.isEnabled ?? skippedOf(res, "Augusta", key);
      };
      const nightmare = "NightmaresDesireTeamDMG";
      expect(await on("Anna", anna(), nightmare)).toBe(true);
      expect(await on("Encore", holding("NightmaresDesire"), nightmare)).toBe("only from a wielder who inflicts Tune Concord - Shifting or Tune Rupture - Shifting; Encore doesn't");
      expect(await on("Lynae", holding("SpectrumBlaster", { activeStance: "Tune Strain" }), "SpectrumBlasterAllDMG")).toBe(true);
      expect(await on("Mortefi", holding("SpectrumBlaster"), "SpectrumBlasterAllDMG")).toMatch(/^only from a wielder who inflicts/);
      expect(await on("Rebecca", holding("SkullThrasher"), "SkullThrasherHackShiftingATKBonus")).toBe(true);
      expect(await on("Mortefi", holding("SkullThrasher"), "SkullThrasherHackShiftingATKBonus")).toMatch(/^only from a wielder who inflicts Hack - Shifting/);
    });

    it("so does Reel of Spliced Memories", async () => {
      const reel = fiveOf("ReelofSplicedMemories");
      const res = await resolve(["Lynae", "Augusta", "Verina"], { Lynae: { ...strain, echoes: reel }, Augusta: { teamBuffs: blank }, Verina: { teamBuffs: blank } });
      expect(buffsOf(res, "Augusta").ReelofSplicedMemories?.isEnabled).toBe(true);
      const off = await resolve(["Lynae", "Augusta", "Verina"], { Lynae: strain, Augusta: { teamBuffs: blank }, Verina: { teamBuffs: blank, echoes: reel } });
      expect(buffsOf(off, "Augusta").ReelofSplicedMemories).toBeUndefined();
    });
  });

  it("Halo of Starry Radiance pays 0.2% for each 1% of the team's rate: 100 stacks without Mornye, 125 with", async () => {
    const worn = { teamBuffs: blank, echoes: fiveOf("HaloofStarryRadiance") };
    const without = await resolve(["Verina", "Augusta", "Iuno"], { Verina: worn, Augusta: { teamBuffs: blank }, Iuno: { teamBuffs: blank } });
    expect(buffsOf(without, "Augusta").HaloofStarryRadiance).toMatchObject({ isEnabled: true, stacks: 100 });
    const beside = await resolve(["Mornye", "Augusta", "Iuno"], { Mornye: worn, Augusta: { teamBuffs: blank }, Iuno: { teamBuffs: blank } });
    expect(buffsOf(beside, "Augusta").HaloofStarryRadiance).toMatchObject({ isEnabled: true, stacks: 125 });
  });

  describe("two teammates with the same weapon or set: the larger copy counts, whichever slot it is in", () => {
    it("the higher Rank of a weapon", async () => {
      const holder = (refinement: string) => ({ weapon: "StellarSymphony", weapons: { StellarSymphony: { refinement } }, teamBuffs: blank });
      for (const [first, second, from] of [["5", "1", "Shorekeeper"], ["1", "5", "Verina"]] as const) {
        const res = await resolve(["Shorekeeper", "Verina", "Augusta"], { Shorekeeper: holder(first), Verina: holder(second), Augusta: { teamBuffs: blank } });
        const key = Object.keys(buffsOf(res, "Augusta")).find((k) => k.startsWith("StellarSymphony"))!;
        expect((buffsOf(res, "Augusta")[key] as unknown as { refinement: string }).refinement).toBe("5");
        expect(res.slots.find((s) => s.characterId === "Augusta")!.givenBy![key]).toBe(from);
      }
    });

    it("the wearer with more Energy Regen of Vow for Tomorrow; a copy that cannot start hides no copy that can", async () => {
      const vow = (line: number) => ({ weapon: "Variation", teamBuffs: blank, echoes: Object.fromEntries([0, 1, 2, 3, 4].map((i) => [i, { ...echo("VowforTomorrow", i), echoSubStatsType1: "EnergyRegen", echoSubStatsValue1: line }])) });
      const read = async (a: number, b: number) => {
        const res = await resolve(["Verina", "Baizhi", "Augusta"], { Verina: vow(a), Baizhi: vow(b), Augusta: { teamBuffs: blank } });
        return { value: buffsOf(res, "Augusta").VowforTomorrow!.baseAttrValue, from: res.slots.find((s) => s.characterId === "Augusta")!.givenBy!.VowforTomorrow };
      };
      const more = await read(12.4, 6.8);
      const less = await read(6.8, 12.4);
      expect([more.from, less.from]).toEqual(["Verina", "Baizhi"]);
      const thorns = fiveOf("ThornsofAmbition");
      const res = await resolve(["Anna", "Verina", "Augusta"], { Anna: { ...anna(), echoes: thorns }, Verina: { teamBuffs: blank, echoes: thorns }, Augusta: { teamBuffs: blank } });
      expect(buffsOf(res, "Augusta").ThornsofAmbition?.isEnabled).toBe(true);
      expect(res.slots.find((s) => s.characterId === "Augusta")!.givenBy!.ThornsofAmbition).toBe("Anna");
      expect(skippedOf(res, "Augusta", "ThornsofAmbition")).toBeUndefined();
    });

    it("two kits' buffs under one key stay two: Brant's Outro line is kept while Phoebe's counts", async () => {
      const team = { Encore: { teamBuffs: blank }, Phoebe: { teamBuffs: blank }, Brant: { teamBuffs: blank } };
      const res = await resolve(["Encore", "Phoebe", "Brant"], team, { handoffs: { Brant: ["Phoebe"], Phoebe: ["Encore"], Encore: ["Brant"] } });
      expect(buffsOf(res, "Encore").OutroSkillAttentiveHeart?.isEnabled).toBe(true);
      const encore = res.slots.find((s) => s.characterId === "Encore")!;
      expect(encore.givenBy!.OutroSkillAttentiveHeart).toBe("Phoebe");
      expect(encore.skipped.find((x) => x.key === "OutroSkillAttentiveHeart")).toMatchObject({ from: "Brant", reason: "outro handoff goes to Phoebe" });
    });
  });
});
