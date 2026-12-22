// Wuthering Tools+ — the Buff finder's index. Hand-made definitions hold each rule; the real lists are held to
// rules too (never to a count of them: Ryan adds kits, and the index must take them as they come).
import { describe, expect, it } from "vitest";
import teamBuffsSource from "../../buffs/teamBuffs.ts?raw";
import { allEchoBuffs, allWeaponTeamBuffs, buffsByCharacter } from "../../buffs/index";
import { mainEchoesData } from "../../echoes/index";
import { echoSetLabelMap } from "../../echoes/stats";
import { isRosterCharacter, weaponMeta } from "../display/names";
import { roverTwinOf, sameKit } from "../rankings/rileyNames";
import { indexOptions, sameResonator, traitsOf } from "./buffAccount";
import {
  CALCULATOR_BASE,
  EFFECT_GROUPS,
  buildBuffIndex,
  canHold,
  conditionsOf,
  coverageOf,
  effectOf,
  effectText,
  fitOf,
  fitText,
  inflictOf,
  matches,
  mergeElements,
  ownedOf,
  placeOf,
  profileOf,
  rangeNote,
  sortBuffs,
  worthOf,
  type AccountHas,
  type FinderBuff,
  type FinderEffect,
} from "./buffIndex";

const effect = (modifier: string, value = 0.2, more: Partial<FinderEffect> = {}): FinderEffect => ({ ...effectOf({}, { modifier, modifierValue: value })!, ...more });
const buff = (more: Partial<FinderBuff> = {}): FinderBuff => ({
  id: "resonator:A:x",
  kind: "resonator",
  providerKey: "A",
  key: "x",
  name: "Outro Skill: Test",
  text: "",
  sequence: 0,
  handoff: false,
  mode: null,
  inflict: null,
  inflictModes: null,
  unison: null,
  rover: false,
  stacks: 0,
  refinements: false,
  weaponType: null,
  imageUrl: null,
  effects: [effect("DMGDeepen")],
  ...more,
});
// someone whose damage is 80 % Heavy and 20 % Liberation, all of it on ATK
const heavy = profileOf("Hitter", "Havoc", { types: [["Heavy", 80], ["Liberation", 20]], scaling: [["ATK", 100]] });
const unknown = profileOf("Hitter", "Havoc", null);

describe("placeOf: where a modifier belongs", () => {
  it("sorts the calculator's keys into the page's groups", () => {
    expect(placeOf("ATK")).toMatchObject({ group: "stat", stat: "ATK", flat: false });
    expect(placeOf("ATK_FLAT")).toMatchObject({ group: "stat", stat: "ATK", flat: true });
    expect(placeOf("CritRate")).toMatchObject({ group: "crit", type: null });
    expect(placeOf("Havoc")).toMatchObject({ group: "element", element: "Havoc" });
    expect(placeOf("AllElementAttributeBonus")).toMatchObject({ group: "element", element: null });
    expect(placeOf("DMGDeepen")).toMatchObject({ group: "amplify", element: null, type: null });
    expect(placeOf("DMGDeepen:Aero")).toMatchObject({ group: "amplify", element: "Aero", type: null });
    expect(placeOf("DMGDeepen:Heavy")).toMatchObject({ group: "amplify", type: "Heavy" });
    expect(placeOf("HeavyAttackDMGBonus")).toMatchObject({ group: "type", type: "Heavy" });
    expect(placeOf("ResistShred:Spectro")).toMatchObject({ group: "enemy", element: "Spectro" });
    expect(placeOf("DEFIgnore")).toMatchObject({ group: "enemy", element: null });
  });

  it("reads a Negative Status amplify as that status's damage, not the whole element's", () => {
    // the calculator labels DMGDeepen:SpectroFrazzle "Spectro DMG Amplify"; the game amplifies Spectro Frazzle only
    const p = placeOf("DMGDeepen:SpectroFrazzle");
    expect(p).toMatchObject({ group: "amplify", element: "Spectro", type: "Spectro Frazzle" });
    expect(p.label).toBe("Spectro Frazzle DMG Amplify");
  });

  it("keeps a key it does not know, under Other with a label", () => {
    const p = placeOf("SomethingRyanAddsNextPatch");
    expect(p.group).toBe("other");
    expect(p.label.length).toBeGreaterThan(0);
  });
});

describe("effectOf: one modifier's least and most", () => {
  it("a fixed value", () => {
    expect(effectOf({}, { modifier: "DMGDeepen", modifierValue: 0.25 })).toMatchObject({ min: 0.25, max: 0.25, scalesWith: null });
  });

  it("a stacking buff: one stack to all of them", () => {
    expect(effectOf({ hasStacks: true, maxStacks: 4 }, { modifier: "ATK", modifierValue: 0.05 })).toMatchObject({ min: 0.05, max: 0.2 });
  });

  it("a weapon's refinement ranks, with stacks on top", () => {
    const byRank = { modifier: "ATK", modifierByRefinement: { 1: 0.1, 2: 0.125, 3: 0.15, 4: 0.175, 5: 0.2 } };
    expect(effectOf({}, byRank)).toMatchObject({ min: 0.1, max: 0.2 });
    expect(effectOf({ hasStacks: true, maxStacks: 2 }, byRank)).toMatchObject({ min: 0.1, max: 0.4 });
  });

  it("a buff that grows with its owner's stat: nothing up to its cap", () => {
    const e = effectOf({ inputBase: true, modifierBasedOn: "Energy Regen" }, { modifier: "CritRate", maximumValue: 0.125, minStatValue: 200 });
    expect(e).toMatchObject({ min: 0, max: 0.125, scalesWith: "Energy Regen", scalesFrom: 200 });
    // no cap = nothing a player can read
    expect(effectOf({ inputBase: true, modifierBasedOn: "ATK" }, { modifier: "ATK_FLAT" })).toBeNull();
  });

  it("drops a modifier that carries no figure, and names who a restricted one is for", () => {
    expect(effectOf({}, { modifier: "ATK", modifierValue: 0 })).toBeNull();
    expect(effectOf({}, {})).toBeNull();
    expect(effectOf({}, { modifier: "DMGDeepen", modifierValue: 0.1, specificCharacters: ["Zani"] })!.only).toEqual(["Zani"]);
    expect(effectOf({}, { modifier: "EnableAttack", modifierValue: 1 })).toMatchObject({ unlock: true, min: 0, max: 0 });
  });
});

describe("mergeElements: six element bonuses are one All-Attribute bonus", () => {
  const six = ["Fusion", "Glacio", "Electro", "Aero", "Havoc", "Spectro"].map((e) => effect(e, 0.2));

  it("merges the six when they are the same amount, keeping the other effects and the order", () => {
    const merged = mergeElements([effect("ATK", 0.1), ...six, effect("CritRate", 0.05)]);
    expect(merged.map((e) => e.modifier)).toEqual(["ATK", "AllElementAttributeBonus", "CritRate"]);
    expect(merged[1]).toMatchObject({ group: "element", element: null, min: 0.2, max: 0.2 });
    expect(merged[1]!.label).toBe(placeOf("AllElementAttributeBonus").label);
  });

  it("leaves five elements, or six of different amounts, as they are", () => {
    expect(mergeElements(six.slice(0, 5))).toHaveLength(5);
    expect(mergeElements([...six.slice(0, 5), effect("Spectro", 0.3)])).toHaveLength(6);
    // a status amplify is bound to an element too, and is no element bonus
    expect(mergeElements([...six.slice(0, 5), effect("DMGDeepen:Spectro", 0.2)])).toHaveLength(6);
  });
});

describe("coverageOf / fitOf: does a buff reach a resonator's damage", () => {
  it("an untyped amplify reaches all of it; a typed one, that type's share", () => {
    expect(coverageOf(effect("DMGDeepen"), heavy)).toBe(1);
    expect(coverageOf(effect("DMGDeepen:Heavy"), heavy)).toBeCloseTo(0.8);
    expect(coverageOf(effect("DMGDeepen:Liberation"), heavy)).toBeCloseTo(0.2);
    expect(coverageOf(effect("DMGDeepen:Basic"), heavy)).toBe(0);
    expect(coverageOf(effect("ResonanceLiberationDMGBonus"), heavy)).toBeCloseTo(0.2);
  });

  it("another element's buff reaches none, their own all, an all-element bonus all", () => {
    expect(coverageOf(effect("Aero"), heavy)).toBe(0);
    expect(coverageOf(effect("Havoc"), heavy)).toBe(1);
    expect(coverageOf(effect("AllElementAttributeBonus"), heavy)).toBe(1);
    expect(coverageOf(effect("DMGDeepen:Aero"), heavy)).toBe(0);
    expect(coverageOf(effect("ResistShred:Aero"), heavy)).toBe(0);
    expect(coverageOf(effect("ResistShred:Havoc"), heavy)).toBe(1);
  });

  it("a stat buff reaches the damage that scales on that stat", () => {
    expect(coverageOf(effect("ATK"), heavy)).toBe(1);
    expect(coverageOf(effect("HP"), heavy)).toBe(0);
    expect(coverageOf(effect("DEF_FLAT", 200), heavy)).toBe(0);
  });

  it("a status amplify reaches that status's share only", () => {
    const frazzle = profileOf("Zani", "Spectro", { types: [["Heavy", 60], ["Spectro Frazzle", 40]], scaling: [["ATK", 100]] });
    expect(coverageOf(effect("DMGDeepen:SpectroFrazzle"), frazzle)).toBeCloseTo(0.4);
    expect(coverageOf(effect("DMGDeepen:SpectroFrazzle"), profileOf("Jinhsi", "Spectro", { types: [["Skill", 100]], scaling: [["ATK", 100]] }))).toBe(0);
  });

  it("without a brief's mix: a typed buff may fit (unknown, not zero), another element still does not", () => {
    expect(coverageOf(effect("DMGDeepen:Heavy"), unknown)).toBeNull();
    expect(coverageOf(effect("ATK"), unknown)).toBeNull();
    expect(coverageOf(effect("DMGDeepen"), unknown)).toBe(1);
    expect(coverageOf(effect("Aero"), unknown)).toBe(0);
  });

  it("a buff for named characters reaches nobody else; an unlock and Energy Regen reach no damage", () => {
    expect(coverageOf(effect("DMGDeepen", 0.2, { only: ["Zani"] }), heavy)).toBe(0);
    expect(coverageOf(effect("DMGDeepen", 0.2, { only: ["hitter"] }), heavy)).toBe(1);
    expect(coverageOf(effect("EnableAttack", 1), heavy)).toBe(0);
    expect(coverageOf(effect("EnergyRegen"), heavy)).toBe(0);
  });

  it("fitOf names the widest effect, and none when nothing reaches", () => {
    const two = buff({ effects: [effect("DMGDeepen:Liberation", 0.25), effect("DMGDeepen:Heavy", 0.25)] });
    expect(fitOf(two, heavy)!.effect.type).toBe("Heavy");
    expect(fitOf(two, heavy)!.coverage).toBeCloseTo(0.8);
    expect(fitOf(buff({ effects: [effect("Aero"), effect("DMGDeepen:Basic")] }), heavy)).toBeNull();
    // an effect known to reach everything beats one whose reach is not known; otherwise unknown stands
    expect(fitOf(buff({ effects: [effect("DMGDeepen:Heavy"), effect("DMGDeepen")] }), unknown)!.coverage).toBe(1);
    expect(fitOf(buff({ effects: [effect("DMGDeepen:Heavy")] }), unknown)!.coverage).toBeNull();
  });

  it("a resonator's own kit never fits them, either Rover gender included", () => {
    expect(fitOf(buff({ providerKey: "Hitter" }), heavy)).toBeNull();
    const rover = profileOf("RoverHavocMale", "Havoc", null);
    const fromFemale = buff({ providerKey: "RoverHavocFemale" });
    if (roverTwinOf("RoverHavocMale") === "RoverHavocFemale") expect(fitOf(fromFemale, rover, sameKit)).toBeNull();
    // a weapon is nobody's kit
    expect(fitOf(buff({ kind: "weapon", providerKey: "Hitter" }), heavy)).not.toBeNull();
  });

  it("worthOf weighs each share by its reach, so the buff that lands on more of the damage comes first", () => {
    const onHeavy = buff({ id: "a", effects: [effect("DMGDeepen:Heavy", 0.25)] });
    const onLiberation = buff({ id: "b", effects: [effect("DMGDeepen:Liberation", 0.4)] });
    expect(worthOf(onHeavy, heavy)).toBeCloseTo(0.2);
    expect(worthOf(onLiberation, heavy)).toBeCloseTo(0.08);
    // with nobody chosen: the bigger figure
    expect(worthOf(onLiberation, null)).toBeGreaterThan(worthOf(onHeavy, null));
    // points are not a share: a flat buff orders by nothing
    expect(worthOf(buff({ effects: [effect("ATK_FLAT", 200)] }), null)).toBe(0);
  });
});

describe("canHold / fitOf: what a buff asks of whoever receives it", () => {
  const mix = { types: [["Heavy", 100]] as Array<[string, number]>, scaling: [["ATK", 100]] as Array<[string, number]> };
  const who = (modes: string[], unison = { gains: false, boon: false }) => profileOf("Hitter", "Havoc", mix, { modes, unison });

  it("a buff for a Unison Boon holder goes to a kit that answers a Unison Response; one for Unison, to a kit that gains or answers it", () => {
    const boon = buff({ unison: "boon" });
    const unison = buff({ unison: "unison" });
    expect(canHold(boon, who([]))).toBe(false);
    expect(canHold(boon, who([], { gains: true, boon: false }))).toBe(false);
    expect(canHold(boon, who([], { gains: true, boon: true }))).toBe(true);
    expect(canHold(unison, who([]))).toBe(false);
    expect(canHold(unison, who([], { gains: true, boon: false }))).toBe(true);
    expect(canHold(unison, who([], { gains: false, boon: true }))).toBe(true);
    // it reaches all their damage and still does not fit: they cannot hold it
    expect(coverageOf(boon.effects[0]!, who([]))).toBe(1);
    expect(fitOf(boon, who([]))).toBeNull();
    expect(fitOf(boon, who([], { gains: true, boon: true }))?.coverage).toBe(1);
  });

  it("a buff for whoever inflicts a mode's status goes to a kit with that mode", () => {
    const strain = buff({ inflict: "Tune Strain", inflictModes: ["Tune Strain"] });
    const either = buff({ inflict: "Tune Rupture - Shifting or Tune Strain - Shifting", inflictModes: ["Tune Rupture", "Tune Strain"] });
    expect(canHold(strain, who(["Tune Rupture", "Tune Strain"]))).toBe(true);
    expect(canHold(strain, who(["Fusion Burst", "Tune Rupture"]))).toBe(false);
    expect(canHold(strain, who([]))).toBe(false);
    expect(canHold(either, who(["Fusion Burst", "Tune Rupture"]))).toBe(true);
    expect(fitOf(strain, who([]))).toBeNull();
  });

  it("a status no Resonance Mode carries rules nobody out, and neither does a kit whose traits are not known", () => {
    // "Negative Statuses": who lays them is in no table, so the row is kept and says its condition
    const negative = buff({ inflict: "Negative Statuses", inflictModes: null });
    expect(canHold(negative, who([]))).toBe(true);
    expect(conditionsOf(negative)).toEqual(["Only for a member who inflicts Negative Statuses"]);
    // the briefs did not load: no traits, so nothing is ruled out on a guess
    expect(canHold(buff({ unison: "boon", inflict: "Tune Strain", inflictModes: ["Tune Strain"] }), unknown)).toBe(true);
  });

  it("with a group chosen, a buff fits only through an effect of that group", () => {
    // Fusion DMG Bonus and ATK on one buff, held against a Havoc hitter: the ATK reaches them, the Fusion bonus does not
    const two = buff({ effects: [effect("ATK"), effect("DMGBonus:Fusion")] });
    expect(fitOf(two, heavy)?.effect.modifier).toBe("ATK");
    expect(fitOf(two, heavy, undefined, "stat")?.effect.modifier).toBe("ATK");
    expect(fitOf(two, heavy, undefined, "element")).toBeNull();
  });

  it("no Rover form is offered another Rover form's buffs: a team holds one Rover", () => {
    const aero = buff({ providerKey: "RoverAeroFemale", rover: true });
    expect(fitOf(aero, profileOf("RoverHavocMale", "Havoc", mix), sameResonator)).toBeNull();
    expect(fitOf(aero, profileOf("RoverAeroMale", "Aero", mix), sameResonator)).toBeNull();
    expect(fitOf(aero, profileOf("Jinhsi", "Spectro", mix), sameResonator)?.coverage).toBe(1);
    expect(sameResonator("Jinhsi", "Verina")).toBe(false);
  });

  it("says each condition in the order a player checks it", () => {
    const b = buff({ sequence: 2, handoff: true, mode: "Tune Strain", inflict: "Tune Strain", inflictModes: ["Tune Strain"], unison: "boon", weaponType: "Pistol" });
    expect(conditionsOf(b)).toEqual(["Needs S2", "Next resonator only", "Tune Strain mode", "Only for a member who inflicts Tune Strain", "Only for a member who holds Unison Boon", "A pistol wielder holds it"]);
    expect(conditionsOf(buff({ unison: "unison" }))).toEqual(["Only for a member who gains Unison"]);
    expect(conditionsOf(buff())).toEqual([]);
  });
});

describe("inflictOf: a buff that is the inflictor's own", () => {
  // the calculator's own texts, tags stripped as the index strips them
  it("reads who must inflict what, in the game's wordings", () => {
    // Aemeath's add-on tier
    expect(inflictOf("The All DMG Amplification effect is increased to 20% for Resonators who inflict Tune Rupture - Shifting .")).toBe("Tune Rupture - Shifting");
    // Denia's S2 and their Outro's second tier
    expect(inflictOf("When Denia is in Resonance Mode - Fusion Burst , after a Resonator in the team inflicts Fusion Burst on the target, they gain 50% Fusion DMG Bonus for 15s.")).toBe("Fusion Burst");
    expect(inflictOf("the incoming Resonator has their All DMG Amplified by 15% for 16s. After this Resonator under this effect inflicts Tune Strain - Shifting , they gain 40% DMG Amplification instead.")).toBe("Tune Strain - Shifting");
    // Lucy's Outro, Rover: Electro's Outro, Rebecca's S2
    expect(inflictOf("While the effect is active, when an active Resonator in the team other than Lucy inflicts Hack - Shifting , that Resonator gains 20% All DMG Amplification.")).toBe("Hack - Shifting");
    expect(inflictOf("When Resonators with Electro Core inflict Negative Statuses, their Electro Core is consumed and they gain 25% All DMG Amplification for 14s.")).toBe("Negative Statuses");
    expect(inflictOf("When Resonators in the team inflict Hack - Shifting , they gain 15% All DMG Amplification for 30s.")).toBe("Hack - Shifting");
  });

  it("leaves the provider's own inflicting, and a status that feeds everyone, alone", () => {
    // a set's wearer and a weapon's wielder are the provider, not a member who must do something
    expect(inflictOf("Upon inflicting Glacio Chafe, gain Chongming's Feather, which grants a 0.1% increase in ATK to Resonators in the team for every 1% of the Resonator's Energy Regen, up to 25%, lasting 10s.")).toBeNull();
    expect(inflictOf("When the Resonator inflicts Fusion Burst on the enemies, they gain the following effects: Gain 10% Fusion DMG Bonus for 15 s.")).toBeNull();
    expect(inflictOf("Each time the wielder inflicts Tune Rupture - Shifting or Tune Strain - Shifting during Basic Attacks, all DMG dealt by Resonators in the team is increased by 8%/10%/12%/14%/16% for 30s, up to 3 stacks.")).toBeNull();
    // anyone's status, everyone's buff (Cartethyia's S4, Lucy's S4)
    expect(inflictOf("When Resonators in the team inflict Havoc Bane, Fusion Burst, Spectro Frazzle, Electro Flare, Glacio Chafe and Aero Erosion, all Resonators in the team gain 20% DMG Bonus for all Attributes for 20s.")).toBeNull();
    expect(inflictOf("When Resonators in the team inflict Hack - Shifting , Resonators in the team gain 20% All-Attribute DMG Bonus for 20s.")).toBeNull();
    expect(inflictOf("")).toBeNull();
  });
});

describe("ownedOf: does the account have it", () => {
  const has: AccountHas = {
    characters: new Map([
      ["A", { sequence: 2, weapon: "StellarSymphony", refinement: 1 }],
      ["B", { sequence: 0, weapon: "Stellar Symphony", refinement: 3 }],
    ]),
    sets: new Map([["Rejuvenating Glow", 7], ["Moonlit Clouds", 3]]),
    echoes: new Map([["ImpermanenceHeron", 2]]),
  };

  it("a resonator's buff: on the account, short of its sequence, or absent", () => {
    expect(ownedOf(buff(), has).state).toBe("have");
    expect(ownedOf(buff({ sequence: 2 }), has)).toEqual({ state: "have", note: "yours is S2" });
    expect(ownedOf(buff({ sequence: 6 }), has)).toEqual({ state: "short", note: "yours is S2, this needs S6" });
    expect(ownedOf(buff({ providerKey: "Nobody" }), has).state).toBe("none");
  });

  it("a weapon someone holds, at the best refinement held, spelled either way", () => {
    const w = buff({ kind: "weapon", providerKey: "StellarSymphony" });
    expect(ownedOf(w, has, { character: (k) => `<${k}>` })).toEqual({ state: "have", note: "<B> holds it at R3, and 1 more" });
    expect(ownedOf(buff({ kind: "weapon", providerKey: "Unheld" }), has).state).toBe("none");
  });

  it("counts a Rover who holds a weapon once, though the account map names both genders", () => {
    const rover = { sequence: 0, weapon: "StellarSymphony", refinement: 2 };
    const both: AccountHas = { characters: new Map([["RoverAeroFemale", rover], ["RoverAeroMale", rover]]), sets: new Map(), echoes: new Map() };
    expect(ownedOf(buff({ kind: "weapon", providerKey: "StellarSymphony" }), both).note).toBe("RoverAeroFemale holds it at R2");
  });

  it("a Sonata Effect needs five pieces; an echo needs one", () => {
    expect(ownedOf(buff({ kind: "set", providerKey: "Rejuvenating Glow" }), has).state).toBe("have");
    expect(ownedOf(buff({ kind: "set", providerKey: "Moonlit Clouds" }), has)).toEqual({ state: "short", note: "3 of the 5 pieces it needs" });
    expect(ownedOf(buff({ kind: "set", providerKey: "Empyrean Anthem" }), has).state).toBe("none");
    expect(ownedOf(buff({ kind: "echo", providerKey: "ImpermanenceHeron" }), has)).toEqual({ state: "have", note: "2 in your inventory" });
    expect(ownedOf(buff({ kind: "echo", providerKey: "Impermanence Heron" }), has).state).toBe("have");
    expect(ownedOf(buff({ kind: "echo", providerKey: "FallacyOfNoReturn" }), has).state).toBe("none");
  });

  it("a Rover form the account's data does not hold is still its Rover's to take; a sequence of that form is not known", () => {
    const rover: AccountHas = { characters: new Map([["RoverAeroFemale", { sequence: 6, weapon: null, refinement: 1 }]]), sets: new Map(), echoes: new Map(), rover: true };
    const havoc = buff({ providerKey: "RoverHavocFemale", rover: true });
    expect(ownedOf(havoc, rover)).toEqual({ state: "have", note: "your Rover can take this form" });
    // the Aero form's S6 says nothing of the Havoc form's
    expect(ownedOf(buff({ providerKey: "RoverHavocFemale", rover: true, sequence: 3 }), rover).state).toBe("short");
    // the form the data holds is read as any kit is
    expect(ownedOf(buff({ providerKey: "RoverAeroFemale", rover: true, sequence: 3 }), rover)).toEqual({ state: "have", note: "yours is S6" });
    // an account with no Rover has none of the forms, and a kit that is no Rover is never "a form"
    expect(ownedOf(havoc, { ...rover, rover: false }).state).toBe("none");
    expect(ownedOf(buff({ providerKey: "Nobody" }), rover).state).toBe("none");
  });
});

describe("matches, the wording, the order", () => {
  const b = buff({ name: "Outro Skill: Gentle Tentacles", text: "The incoming Resonator has their Havoc DMG Amplified by 20%.", effects: [effect("DMGDeepen:Havoc"), effect("DMGDeepen:Skill", 0.25)] });

  it("filters by kind, group, element and words", () => {
    const all = { group: null, element: null, kind: null, query: "" };
    expect(matches(b, all, "Cantarella")).toBe(true);
    expect(matches(b, { ...all, kind: "weapon" }, "Cantarella")).toBe(false);
    expect(matches(b, { ...all, group: "amplify" }, "Cantarella")).toBe(true);
    expect(matches(b, { ...all, group: "crit" }, "Cantarella")).toBe(false);
    expect(matches(b, { ...all, element: "Havoc" }, "Cantarella")).toBe(true);
    expect(matches(b, { ...all, element: "Aero" }, "Cantarella")).toBe(false);
    // by who brings it, by its name, by the game's wording, by what it raises; case does not matter
    for (const query of ["cantar", "gentle", "incoming", "skill dmg amplify", "  HAVOC "]) expect(matches(b, { ...all, query }, "Cantarella"), query).toBe(true);
    expect(matches(b, { ...all, query: "glacio" }, "Cantarella")).toBe(false);
  });

  it("an element filter takes that element's buffs and the every-element ones, not a plain ATK buff", () => {
    const f = { group: null, element: "Fusion", kind: null, query: "" };
    expect(matches(buff({ effects: [effect("AllElementAttributeBonus")] }), f, "x")).toBe(true);
    expect(matches(buff({ effects: [effect("Fusion")] }), f, "x")).toBe(true);
    expect(matches(buff({ effects: [effect("ATK")] }), f, "x")).toBe(false);
  });

  it("words a figure with its unit and its spread", () => {
    expect(effectText(effect("DMGDeepen:Basic", 0.38))).toMatch(/^\+38% .*Basic.*Amplify/);
    expect(effectText(effectOf({ hasStacks: true, maxStacks: 2 }, { modifier: "ATK", modifierValue: 0.1 })!)).toBe(`+10 to 20% ${placeOf("ATK").label}`);
    expect(effectText(effectOf({ inputBase: true, modifierBasedOn: "Energy Regen" }, { modifier: "CritRate", maximumValue: 0.125 })!)).toBe(`up to +12.5% ${placeOf("CritRate").label}`);
    expect(effectText(effect("ATK_FLAT", 200))).toMatch(/^\+200 ATK/);
    expect(effectText(effect("ATK_FLAT", 200))).not.toContain("%");
    expect(effectText(effect("EnableAttack", 1))).toBe("Unlocks an attack");
    // a float that is 38 in all but its last bit reads 38
    expect(effectText(effect("DMGDeepen", 0.38000000000000006))).toMatch(/^\+38% /);
  });

  it("says what a spread is", () => {
    const stacked = effectOf({ hasStacks: true, maxStacks: 3 }, { modifier: "ATK", modifierValue: 0.05 })!;
    expect(rangeNote(buff({ stacks: 3 }), stacked)).toBe("3 stacks");
    // a meter of 70 stacks is not a count anyone keeps: its top, and how it gets there
    const meter = effectOf({ hasStacks: true, maxStacks: 70 }, { modifier: "DMGDeepen:Heavy", modifierValue: 0.005 })!;
    expect(effectText(meter)).toMatch(/^up to \+35% /);
    expect(rangeNote(buff({ stacks: 70 }), meter)).toBe("builds over 70 stacks");
    const ranked = effectOf({}, { modifier: "ATK", modifierByRefinement: { 1: 0.1, 5: 0.2 } })!;
    expect(rangeNote(buff({ refinements: true }), ranked)).toBe("refinement rank 1 to 5");
    const grows = effectOf({ inputBase: true, modifierBasedOn: "Energy Regen" }, { modifier: "CritRate", maximumValue: 0.125, minStatValue: 200 })!;
    expect(rangeNote(buff(), grows)).toBe("grows with their Energy Regen past 200%");
    expect(rangeNote(buff(), effect("DMGDeepen"))).toBeNull();
  });

  it("words a fit: all, a share with what it is of, or unknown", () => {
    expect(fitText({ coverage: 1, effect: effect("DMGDeepen") }, "Xuanling")).toBe("reaches all of Xuanling's damage");
    expect(fitText({ coverage: 0.96, effect: effect("DMGDeepen:Heavy") }, "Xuanling")).toBe("reaches about 96% of Xuanling's damage (Heavy)");
    expect(fitText({ coverage: 0.004, effect: effect("DMGDeepen:Echo") }, "Xuanling")).toBe("reaches about under 1% of Xuanling's damage (Echo)");
    expect(fitText({ coverage: null, effect: effect("DMGDeepen:Heavy") }, "Xuanling")).toContain("how much is in their brief");
  });

  it("orders what the account has first, then the bigger worth, then by name", () => {
    const row = (provider: string, state: "have" | "short" | "none", worth: number) => ({ buff: buff({ id: provider }), owned: { state, note: "" }, worth, provider });
    const rows = [row("Zed", "none", 0.9), row("Bea", "have", 0.1), row("Abe", "have", 0.3), row("Cal", "short", 0.5), row("Ada", "have", 0.3)];
    expect(sortBuffs(rows).map((r) => r.provider)).toEqual(["Abe", "Ada", "Bea", "Cal", "Zed"]);
    // the input is left as it was
    expect(rows[0]!.provider).toBe("Zed");
  });
});

describe("the real lists", () => {
  const index = buildBuffIndex({ inRoster: isRosterCharacter, twinOf: roverTwinOf });
  const groups = new Set(EFFECT_GROUPS.map((g) => g.id));

  it("indexes every kind, each buff once, each with a name, a provider and an effect in a known group", () => {
    expect(new Set(index.map((b) => b.id)).size).toBe(index.length);
    for (const kind of ["resonator", "weapon", "set", "echo"] as const) expect(index.some((b) => b.kind === kind), kind).toBe(true);
    for (const b of index) {
      expect(b.name.length, b.id).toBeGreaterThan(0);
      expect(b.providerKey.length, b.id).toBeGreaterThan(0);
      expect(b.effects.length, b.id).toBeGreaterThan(0);
      for (const e of b.effects) {
        expect(groups.has(e.group), `${b.id} ${e.modifier}`).toBe(true);
        expect(e.label.length, `${b.id} ${e.modifier}`).toBeGreaterThan(0);
        expect(e.max, `${b.id} ${e.modifier}`).toBeGreaterThanOrEqual(e.min);
        if (!e.unlock) expect(e.max, `${b.id} ${e.modifier}`).toBeGreaterThan(0);
        // a share over 10× is a figure read in the wrong unit (38 for 38 %)
        if (!e.flat) expect(e.max, `${b.id} ${e.modifier}`).toBeLessThan(10);
        expect(effectText(e), `${b.id} ${e.modifier}`).not.toMatch(/NaN|undefined|Infinity/);
      }
    }
  });

  it("takes in every definition that has a readable effect, from all three lists", () => {
    const readable = (def: Record<string, unknown>): boolean => ((def.modifiers ?? []) as Array<Record<string, unknown>>).some((m) => effectOf(def, m));
    const weapons = (allWeaponTeamBuffs as Array<Record<string, unknown>>).filter(readable).length;
    const echoes = (allEchoBuffs as Array<Record<string, unknown>>).filter(readable).length;
    expect(index.filter((b) => b.kind === "weapon")).toHaveLength(weapons);
    expect(index.filter((b) => b.kind === "set" || b.kind === "echo")).toHaveLength(echoes);
    // resonators: the listed (released) kits, a Rover pair once
    const kits = buffsByCharacter as Record<string, Array<Record<string, unknown>>>;
    for (const key of Object.keys(kits)) {
      const there = index.some((b) => b.kind === "resonator" && b.providerKey === key);
      const twin = roverTwinOf(key);
      const hasBuff = (kits[key] ?? []).some(readable);
      if (!isRosterCharacter(key) || !hasBuff) expect(there, key).toBe(false);
      else if (!twin) expect(there, key).toBe(true);
      else expect(there || index.some((b) => b.providerKey === twin), key).toBe(true);
    }
  });

  it("lists a Rover's kit once, under one of the pair", () => {
    const providers = new Set(index.filter((b) => b.kind === "resonator").map((b) => b.providerKey));
    for (const key of providers) {
      const twin = roverTwinOf(key);
      if (twin) expect(providers.has(twin), `${key} and ${twin}`).toBe(false);
    }
  });

  it("prints no raw modifier key as a label, and no buff as six chips of one bonus", () => {
    for (const b of index) {
      // words ("Crit Rate", "ATK", "Vulnerability"), never a key run together or with its separators ("TotalDamage", "DMGDeepen:Basic")
      for (const e of b.effects) expect(e.label, `${b.id} ${e.modifier}`).not.toMatch(/[a-z][A-Z]|[:_]/);
      expect(b.effects.filter((e) => e.group === "element" && e.element).length, b.id).toBeLessThan(6);
    }
  });

  it("leaves a kit out when the app does not list its resonator", () => {
    const none = buildBuffIndex({ inRoster: () => false });
    expect(none.some((b) => b.kind === "resonator")).toBe(false);
    expect(none.some((b) => b.kind === "weapon")).toBe(true);
  });

  it("names every provider by the app's own key: the account is matched on it, and the icon and name are drawn from it", () => {
    // a picture hosted elsewhere, or misspelled, once named two echoes by a key no inventory holds
    for (const b of index.filter((x) => x.kind === "echo")) expect(b.providerKey in (mainEchoesData as Record<string, unknown>), b.id).toBe(true);
    for (const b of index.filter((x) => x.kind === "set")) expect(b.providerKey in (echoSetLabelMap as Record<string, unknown>), b.id).toBe(true);
    for (const b of index.filter((x) => x.kind === "weapon")) expect(weaponMeta(b.providerKey), b.id).not.toBeNull();
    for (const b of index.filter((x) => x.kind === "resonator")) expect(isRosterCharacter(b.providerKey), b.id).toBe(true);
  });

  /* the page's and the CLI's own index: buffs bound to their provider's modes (kitTraits.ts) */
  const bound = buildBuffIndex(indexOptions(isRosterCharacter));
  const named = (provider: string, key: string): FinderBuff => {
    const b = bound.find((x) => x.providerKey === provider && x.key === key);
    if (!b) throw new Error(`no ${provider}:${key} in the index`);
    return b;
  };
  const one = (m: { types: Array<[string, number]>; scaling: Array<[string, number]> }, key: string) => profileOf(key, "Aero", m, traitsOf(key));
  const anyMix = { types: [["Heavy", 100]] as Array<[string, number]>, scaling: [["ATK", 100]] as Array<[string, number]> };

  it("binds a buff to the mode its key ends in, and says so", () => {
    const withModes = bound.filter((b) => b.kind === "resonator" && traitsOf(b.providerKey).modes.length);
    expect(withModes.length).toBeGreaterThan(0);
    for (const b of bound) {
      if (!b.mode) continue;
      expect(traitsOf(b.providerKey).modes, b.id).toContain(b.mode);
      expect(conditionsOf(b), b.id).toContain(`${b.mode} mode`);
    }
    // Aemeath's and Denia's Outros are one buff per mode in the calculator: each row names its mode
    for (const provider of ["Aemeath", "Denia"]) expect(new Set(bound.filter((b) => b.providerKey === provider && b.mode).map((b) => b.mode)).size, provider).toBeGreaterThan(1);
  });

  it("a mode's add-on tier is only for a member who inflicts that mode's status: no kit without the mode is offered it", () => {
    const tiers = bound.filter((b) => b.inflictModes);
    expect(tiers.length).toBeGreaterThan(0);
    for (const b of tiers) {
      expect(b.inflict, b.id).toBeTruthy();
      expect(conditionsOf(b).join(" · "), b.id).toContain(`Only for a member who inflicts ${b.inflict}`);
      // Verina has no Resonance Mode
      expect(canHold(b, one(anyMix, "Verina")), b.id).toBe(false);
      // someone in the game can hold it
      expect(Object.keys(buffsByCharacter).some((k) => canHold(b, one(anyMix, k))), b.id).toBe(true);
    }
  });

  it("a Shifting that kits without modes inflict counts for them: Luuk Herssen and Qingxiao, Lucy and Rebecca", () => {
    const holders = (b: FinderBuff): string[] => Object.keys(buffsByCharacter).filter((k) => canHold(b, one(anyMix, k))).sort();
    const strain = ["Denia", "LuukHerssen", "Lynae", "Qingxiao"];
    expect(holders(named("Denia", "OutroSkillUnfinishedLiesTuneStrain2"))).toEqual(strain);
    expect(holders(named("Denia", "SequenceNode2TossedintheTidesofRealityTuneStrain"))).toEqual(strain);
    expect(holders(named("Qingxiao", "SequenceNode4WhereverTheRoadLeadsSideBySide"))).toEqual(strain);
    for (const [from, key] of [["Rebecca", "InherentSkillTagYoureItTuneBreakBoost"], ["Rebecca", "SequenceNode2OhHeyChoomDMGDeepen"], ["Lucy", "OutroSkillCountermeasureProgramHack"]] as const) {
      const b = named(from, key);
      expect(b.inflict, key).toBe("Hack - Shifting");
      expect(holders(b), key).toEqual(["Lucy", "Rebecca"]);
    }
  });

  it("a buff worded for a Unison holder is offered to the kits that can hold Unison, and to nobody else", () => {
    const unison = bound.filter((b) => b.unison);
    expect(unison.length).toBeGreaterThan(0);
    for (const b of unison) {
      expect(canHold(b, one(anyMix, "Verina")), b.id).toBe(false);
      expect(canHold(b, one(anyMix, "Suoming")) || canHold(b, one(anyMix, "Hsin")), b.id).toBe(true);
    }
    // Suoming's Outro: "The incoming Resonator, while having Unison Boon, …"
    const canopy = named("Suoming", "OutroSkillCanopyRumbleUnison");
    expect(canopy.unison).toBe("boon");
    expect(canHold(canopy, one(anyMix, "Jinhsi"))).toBe(false);
    // Lily's Silvered Dream asks "can trigger Unison Response"; their Dream Aroma is the whole team's
    expect(named("Lily", "SilveredDreamATK").unison).toBe("boon");
    expect(named("Lily", "DreamAroma").unison).toBeNull();
  });

  it("adds what the calculator adds outside a definition, for exactly the keys its teamBuffs.ts hardcodes", () => {
    // teamBuffs.ts: `if (uniqueKey === "X") { data["Stat"] = 0.15; }` — a fixed base beside the definition's own figure
    const source: string = teamBuffsSource;
    expect(source).toContain("uniqueKey ===");
    const hardcoded: Record<string, Record<string, number>> = {};
    for (const m of source.matchAll(/if \(uniqueKey === "(\w+)"\) \{([^}]*)\}/g)) {
      for (const set of m[2]!.matchAll(/data\["(\w+)"\] = (\d+(?:\.\d+)?);/g)) (hardcoded[m[1]!] ??= {})[set[1]!] = Number(set[2]);
    }
    expect(hardcoded).toEqual(CALCULATOR_BASE);
    // and the rows read as the calculator gives them: 15 % and up to 15 % more, 10 % and 6 % a stack
    const pact = bound.find((b) => b.key === "PactofNeonlightLeap")!;
    expect(effectText(pact.effects[0]!)).toBe("+15 to 30% ATK");
    expect(rangeNote(pact, pact.effects[0]!)).toBe("grows with their Tune Break Boost");
    // Suoming's S2: 10 % with the Outro, and 6 % for each stack of Unison Boon the receiver holds (none, for most)
    const s2 = named("Suoming", "S2BreakingThunderSlayingEvil");
    const crit = s2.effects.find((e) => e.modifier === "CritDMG")!;
    expect(effectText(crit)).toBe("+10 to 34% Crit DMG");
    expect(rangeNote(s2, crit)).toBe("grows with the Unison Boon stacks its receiver holds");
    // the 10 % is anyone's
    expect(s2.unison).toBeNull();
  });

  it("a buff counted in the receiver's Unison Boon, with nothing beside the stacks, is for a Unison Boon holder", () => {
    for (const key of ["SunkenSealForgedLockUnison", "SequenceNode6NineShadowsAtHerSide"]) {
      const b = named("Suoming", key);
      expect(b.unison, key).toBe("boon");
      expect(canHold(b, one(anyMix, "Calcharo")), key).toBe(false);
      expect(canHold(b, one(anyMix, "Hsin")), key).toBe(true);
      for (const e of b.effects) expect(effectText(e), key).toMatch(/^up to \+/);
    }
    // every such buff in the lists says so, whoever brings it
    for (const b of bound) {
      if (!b.effects.some((e) => e.perBoon)) continue;
      if (b.effects.every((e) => !e.perBoon || e.min <= 0)) expect(b.unison, b.id).toBe("boon");
    }
  });

  it("a meter counted in points of a stat starts from nothing and names the stat", () => {
    const halo = bound.find((b) => b.kind === "set" && /Halo of Starry Radiance/.test(b.name))!;
    expect(effectText(halo.effects[0]!)).toBe("up to +25% ATK");
    expect(rangeNote(halo, halo.effects[0]!)).toBe("grows with their Off-Tune Buildup Rate");
    for (const b of bound) for (const e of b.effects) if (e.stacks > 5 && e.min <= 0 && !e.unlock) expect(effectText(e), b.id).toMatch(/^up to \+/);
  });

  it("marks a Rover's kit, so an account's Rover is read as holding every form", () => {
    for (const b of bound.filter((x) => x.kind === "resonator")) expect(b.rover, b.id).toBe(roverTwinOf(b.providerKey) != null);
    for (const b of bound.filter((x) => x.kind !== "resonator")) expect(b.rover, b.id).toBe(false);
  });

  it("reads a sequence buff's node, and tells a Sonata Effect from a main echo", () => {
    for (const b of index.filter((x) => x.kind === "resonator" && /^Sequence Node \d/.test(x.name))) expect(b.sequence, b.id).toBe(Number(/^Sequence Node (\d)/.exec(b.name)![1]));
    for (const b of index.filter((x) => x.kind !== "resonator")) expect(b.sequence, b.id).toBe(0);
    // by the calculator's own lists, not by the picture's address: the 4.0 sets' pictures don't say "sets"
    for (const b of index.filter((x) => x.kind === "set")) expect(b.providerKey in echoSetLabelMap, b.id).toBe(true);
    for (const b of index.filter((x) => x.kind === "echo")) expect(b.providerKey in mainEchoesData, b.id).toBe(true);
    for (const key of ["VowforTomorrow", "ThornsofAmbition"]) expect(index.find((x) => x.providerKey === key)?.kind, key).toBe("set");
  });
});
