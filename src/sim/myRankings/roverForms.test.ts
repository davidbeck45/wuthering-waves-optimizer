// Wuthering Tools+ — a male Rover is the same kit as the female one (2026-11-08 hunt, numbers 4). wuwa_calc has one
// Rover per element and everything generated from it is filed under the female key, so a male Rover read 0 wuwa_calc
// loops and 0 stock teams where the female form read 3 to 6: on a real account his best rotation was the curated
// "Standard" at 101,653 while the six Aero Rover loops scored 108,907 to 170,451 on the same build. Every Rover element,
// both forms.
import { describe, expect, it } from "vitest";
import { teamRotationPresets } from "../../teamRotations/presets";
import { accountStateOf } from "../account/accountState";
import { teamsForAccount } from "../buildTeam/teamForAccount";
import { calcTeam } from "../cli/engine";
import type { ExportFile } from "../cli/exportShape";
import { teamsOf } from "../liveLink/liveTeam";
import { hasWuwaCalcRotationPresets, loadWuwaCalcRotationPresets, loadWuwaCalcTeamPresets, teamPresetForAccount } from "../presets";
import { accountKeyOf, roverGenderOf, roverTwinOf } from "../rankings/rileyNames";
import { teamPayload } from "../share/buildCodec";
import { teamHeadline } from "../share/headline";
import { contentHash } from "../syncNotice/teamOrigin";
import { resolveTeamBuilds } from "../teamContext/resolveTeam";
import { rankRoster, rotationCandidates, teamCandidatesOf } from "./rankRoster";

/** element, the key the generated presets carry, the male key, wuwa_calc loops and stock teams at the time of writing */
const FORMS = [
  // Aero: stock loops, no stock team. Riley's c37c7f4 (2026-11-30) fielded Aero Rover in one (Cartethyia · Ciaccona +
  // Aero Rover at S6R5 DPS); his 4745416 (2026-12-01) adds a Cartethyia + Lynae line that takes that place
  { element: "Aero", female: "RoverAeroFemale", male: "RoverAeroMale", loops: true, teams: false },
  { element: "Electro", female: "Roverelectrofemale", male: "Roverelectromale", loops: true, teams: true },
  { element: "Spectro", female: "RoverSpectroFemale", male: "RoverSpectroMale", loops: true, teams: true },
  // Havoc: none until Riley's 2026-11-22 table, which fields her (Red Spring, Mornye + Lynae; six stock teams)
  { element: "Havoc", female: "RoverHavocFemale", male: "RoverHavocMale", loops: true, teams: true },
] as const;

const SWORD = "BloodpactsPledge";
const built = { weapon: SWORD };
const T = 60_000;

/** Every stock team with this Rover (the presets name the female key), and an account that owns all their members with
 *  the Rover under `key`. */
async function accountFor(female: string, key: string): Promise<{ characters: Record<string, any>; stock: number }> {
  const stock = [...teamRotationPresets, ...(await loadWuwaCalcTeamPresets())].filter((p) => (p.data.actions ?? []).length && p.data.characterIds.includes(female));
  const characters: Record<string, any> = {};
  for (const p of stock) for (const id of p.data.characterIds) if (id && id !== female) characters[id] = built;
  characters[key] = built;
  return { characters, stock: stock.length };
}

describe("the two keys of a Rover", () => {
  it("names each form's other gender, and nobody else's", () => {
    for (const f of FORMS) {
      expect(roverTwinOf(f.female)).toBe(f.male);
      expect(roverTwinOf(f.male)).toBe(f.female);
    }
    expect(roverTwinOf("Cartethyia")).toBeNull();
    expect(roverTwinOf("YangyangXuanling")).toBeNull();
  });

  it("reads a generated key as the form the account plays", () => {
    for (const f of FORMS) {
      expect(accountKeyOf(f.female, { [f.male]: built })).toBe(f.male);
      expect(accountKeyOf(f.female, { [f.female]: built })).toBe(f.female);
      // both records there: the one with a weapon is the one played; the generated key on a tie
      expect(accountKeyOf(f.female, { [f.female]: {}, [f.male]: built })).toBe(f.male);
      expect(accountKeyOf(f.female, { [f.female]: built, [f.male]: built })).toBe(f.female);
      expect(accountKeyOf(f.female, { [f.female]: {}, [f.male]: {} })).toBe(f.female);
      // not in the account at all: the key as it came
      expect(accountKeyOf(f.female, {})).toBe(f.female);
    }
    expect(accountKeyOf("Cartethyia", { Cartethyia: built })).toBe("Cartethyia");
  });

  it("reads an element the account has not set up in the gender of the Rover it plays", () => {
    // Rover is one resonator who changes element: a male Aero Rover's account plays the Electro Rover as the male one
    for (const has of FORMS) {
      for (const f of FORMS) {
        if (f === has) continue;
        expect(accountKeyOf(f.female, { [has.male]: built }), `${has.element} male → ${f.element}`).toBe(f.male);
        expect(accountKeyOf(f.male, { [has.male]: built })).toBe(f.male);
        expect(accountKeyOf(f.female, { [has.female]: built })).toBe(f.female);
        expect(accountKeyOf(f.male, { [has.female]: built }), `${has.element} female → ${f.element}`).toBe(f.female);
        // an empty female record beside a set-up male one: the set-up one says who is played
        expect(accountKeyOf(f.female, { [has.male]: built, [has.female]: {} })).toBe(f.male);
      }
    }
    expect(roverGenderOf({ RoverAeroMale: built })).toBe("male");
    expect(roverGenderOf({ RoverAeroFemale: built, Cartethyia: built })).toBe("female");
    // both genders set up across elements, or no Rover at all: nothing to go on, the key as it came
    expect(roverGenderOf({ RoverAeroMale: built, RoverHavocFemale: built })).toBeNull();
    expect(accountKeyOf("Roverelectrofemale", { RoverAeroMale: built, RoverHavocFemale: built })).toBe("Roverelectrofemale");
    expect(roverGenderOf({ Cartethyia: built })).toBeNull();
    expect(roverGenderOf(null)).toBeNull();
  });
});

describe.each(FORMS)("$element Rover", (f) => {
  it("gets the same wuwa_calc loops in both forms", async () => {
    const female = await loadWuwaCalcRotationPresets(f.female);
    const male = await loadWuwaCalcRotationPresets(f.male);
    expect(male.map((p) => p.name)).toEqual(female.map((p) => p.name));
    expect(female.length > 0).toBe(f.loops);
    expect(hasWuwaCalcRotationPresets(f.male)).toBe(f.loops);
    expect(hasWuwaCalcRotationPresets(f.female)).toBe(f.loops);
    const loopsOf = async (key: string): Promise<string[]> => (await rotationCandidates(key, {})).filter((c) => c.source === "wuwa_calc").map((c) => c.name);
    expect(await loopsOf(f.male)).toEqual(await loopsOf(f.female));
    expect((await loopsOf(f.male)).length > 0).toBe(f.loops);
  });

  it(
    "ranks the same in both forms: as many rotations tried, the same best one, the same damage",
    async () => {
      const rank = async (key: string) => (await rankRoster({ [key]: built }, [], [], { investment: false, yieldToUi: false })).characters[0];
      const female = await rank(f.female);
      const male = await rank(f.male);
      expect(male.id).toBe(f.male);
      expect(male.rotationsEvaluated).toBe(female.rotationsEvaluated);
      expect(female.best!.avgDamage).toBeGreaterThan(0);
      expect(male.best!.name).toBe(female.best!.name);
      expect(male.best!.source).toBe(female.best!.source);
      expect(male.best!.avgDamage).toBeCloseTo(female.best!.avgDamage, 6);
      expect(male.rotations.map((r) => [r.name, r.source])).toEqual(female.rotations.map((r) => [r.name, r.source]));
      // with loops to try, the pick is no longer the lone curated rotation a male Rover was left with
      if (f.loops) expect(male.rotationsEvaluated).toBeGreaterThan(1);
    },
    T,
  );

  it(
    "fields the same stock teams in both forms, each team naming the form the account plays",
    async () => {
      const her = await accountFor(f.female, f.female);
      const his = await accountFor(f.female, f.male);
      expect(her.stock > 0).toBe(f.teams);
      const hers = (await teamCandidatesOf(her.characters, [])).candidates.filter((c) => c.team.characterIds.includes(f.female));
      const mine = (await teamCandidatesOf(his.characters, [])).candidates.filter((c) => c.team.characterIds.includes(f.male));
      expect(hers).toHaveLength(her.stock);
      expect(mine.map((c) => c.id)).toEqual(hers.map((c) => c.id));
      for (const c of mine) {
        // his key in the members and in who hands off to whom; the female key nowhere in the team that gets scored
        expect(JSON.stringify([c.team.characterIds, c.team.handoffs ?? null])).not.toContain(f.female);
        const hersOf = hers.find((h) => h.id === c.id)!;
        expect(c.team.actions).toBe(hersOf.team.actions);
        expect(JSON.stringify(c.team.handoffs ?? null).split(f.male).join(f.female)).toBe(JSON.stringify(hersOf.team.handoffs ?? null));
      }
    },
    T,
  );

  it(
    "counts a saved team that names the form the account does not play, with its pins and handoffs (batch 36)",
    async () => {
      const saved = { id: "mine", name: "Mine", characterIds: [f.female, "Mornye", "Lynae"], buildIds: ["plan", null, null], handoffs: { Mornye: [f.female] }, actions: [{}] };
      const { candidates, skipped } = await teamCandidatesOf({ [f.male]: built, Mornye: built, Lynae: built }, [saved]);
      expect(skipped).toBe(0);
      expect(candidates.find((c) => c.id === "mine")!.team).toMatchObject({ characterIds: [f.male, "Mornye", "Lynae"], buildIds: ["plan", null, null], handoffs: { Mornye: [f.male] } });
      expect(saved.characterIds[0]).toBe(f.female); // the saved team itself stays as it is
    },
    T,
  );

  it("is found by every other reader of such a team: the counts, the build a slot is pinned to, the live line, a shared picture", () => {
    const plan = { id: "plan", name: "Plan", weapon: SWORD };
    const characters = { [f.male]: { ...built, activeBuildId: "open", builds: [{ id: "open", name: "Open", weapon: SWORD }, plan] }, Mornye: built, Lynae: built };
    const saved = { id: "mine", name: "Mine", characterIds: [f.female, "Mornye", "Lynae"], buildIds: ["plan", null, null], actions: [{ slot: 0, key: "x" }] };
    const own = [f.male, "Mornye", "Lynae"];
    expect(accountStateOf(characters, {}, [saved])).toMatchObject({ teams: [{ characterIds: own, fieldable: true }], summary: { teams: 1, teamsFieldable: 1 } });
    expect(resolveTeamBuilds(saved, characters).slots.map((s) => [s.characterId, s.buildId])).toEqual([[f.male, "plan"], ["Mornye", null], ["Lynae", null]]);
    expect(teamsOf(f.male, [saved], { characters, echoes: [], auto: true })).toMatchObject([{ team: { id: "mine", characterIds: own }, onOpenBuild: false }]);
    const card = teamPayload(saved, characters, []);
    expect(card.team!.characterIds).toEqual(own);
    expect(card.members.map((m) => m.charId)).toEqual(own);
    // read under the other form, the team is not one the player edited
    expect(contentHash({ ...saved, characterIds: own })).toBe(contentHash(saved));
    expect(contentHash({ ...saved, characterIds: ["Aemeath", "Mornye", "Lynae"] })).not.toBe(contentHash(saved));
  });
});

it("a saved team with the other form of a Rover scores as the same team with the account's own (Teams, a shared picture, the command line)", { timeout: T }, async () => {
  const stock = (await loadWuwaCalcTeamPresets()).find((p) => p.data.characterIds.includes("Roverelectrofemale"))!;
  const data = stock.data;
  const own = teamPresetForAccount(stock, { Roverelectromale: built }).data;
  const characters = Object.fromEntries(own.characterIds.map((id) => [id, built])) as Record<string, any>;
  const exp = { characters, inventory: { echoes: [], equipped: {} }, teams: [] } as unknown as ExportFile;
  const [saved, same] = [await calcTeam(data, exp), await calcTeam(own, exp)];
  expect(saved.characterIds).toEqual(own.characterIds);
  expect(saved.perCharacter.Roverelectromale!.avg).toBeGreaterThan(0);
  expect(saved.avg).toBeCloseTo(same.avg, 6);
  const card = await teamHeadline(data, characters, []);
  expect(card!.avgDamage).toBeGreaterThan(0);
  expect(card!.avgDamage).toBeCloseTo((await teamHeadline(own, characters, []))!.avgDamage, 6);
});

it("a list of saved teams comes back as it is where the account plays every form in it", () => {
  const teams = [{ characterIds: ["RoverAeroFemale", "Mornye", null] }, { characterIds: ["Aemeath"] }];
  expect(teamsForAccount(teams, { RoverAeroFemale: built })).toBe(teams);
  expect(teamsForAccount(teams, {})).toBe(teams);
  const his = teamsForAccount(teams, { RoverAeroMale: built });
  expect(his.map((t) => t.characterIds)).toEqual([["RoverAeroMale", "Mornye", null], ["Aemeath"]]);
  expect(his[1]).toBe(teams[1]);
  expect(teamsForAccount(null, {})).toEqual([]);
});

describe("a stock team for the account", () => {
  it("comes back untouched when the account plays the form it names, and never changes the preset itself", async () => {
    const preset = (await loadWuwaCalcTeamPresets()).find((p) => p.data.characterIds.includes("Roverelectrofemale"))!;
    const before = JSON.stringify(preset);
    expect(teamPresetForAccount(preset, { Roverelectrofemale: built })).toBe(preset);
    expect(teamPresetForAccount(preset, {})).toBe(preset);
    const his = teamPresetForAccount(preset, { Roverelectromale: built });
    expect(his).not.toBe(preset);
    expect(his.name).toBe(preset.name);
    expect(his.data.characterIds).toEqual(preset.data.characterIds.map((id) => (id === "Roverelectrofemale" ? "Roverelectromale" : id)));
    expect(JSON.stringify(his.data)).not.toContain("Roverelectrofemale");
    expect(JSON.stringify(preset)).toBe(before);
  });
});
