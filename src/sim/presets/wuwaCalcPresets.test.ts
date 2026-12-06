// Wuthering Tools+: gates the GENERATED wuwa_calc presets under ./data —
// every action must resolve on its character with this app's own resolver,
// exactly as the calculator would when the preset is imported.
import { describe, expect, it, vi } from "vitest";
import manifest from "./data/manifest.json";
import {
  WUWA_CALC_AUTHOR,
  describeBreakpoints,
  hasWuwaCalcRotationPresets,
  loadSequenceBreakpoints,
  loadWuwaCalcRotationPresets,
  loadWuwaCalcTeamPresets,
} from "./index";
import { allCharactersList, getCharByName } from "../../characters/characters";
import { resolveRotationActionToAttackData } from "../../calculator/resolveRotationAction";
import { teamRotationPresets } from "../../teamRotations/presets";
import { isRosterCharacter } from "../display/names";
import { isGeneratedTeamName } from "../rankings/importFromRankings";
import { parsePresetName, wuwaCalcTeamName } from "./presetName";
// Riley's tables grew (Sept 2026): this replay takes more than vitest's 5 s default under a full-suite run
vi.setConfig({ testTimeout: 60_000 });

type Action = Record<string, unknown>;
const characterKeys = new Set(allCharactersList.map((c) => c.key));

describe("wuwa_calc stock presets (generated data)", () => {
  it("manifest names real characters that all have a generated chunk", () => {
    expect(manifest.characters.length).toBeGreaterThan(40);
    for (const key of manifest.characters) {
      expect(characterKeys.has(key), key).toBe(true);
      expect(hasWuwaCalcRotationPresets(key), key).toBe(true);
    }
    expect(hasWuwaCalcRotationPresets("NotACharacter")).toBe(false);
  });

  it("every generated rotation action resolves on its character", async () => {
    let presetCount = 0;
    let actionCount = 0;
    for (const key of manifest.characters) {
      const chosenChar = (await getCharByName(key)) as Record<string, unknown>;
      const presets = await loadWuwaCalcRotationPresets(key);
      expect(presets.length, key).toBeGreaterThan(0);
      const names = new Set<string>();
      for (const preset of presets) {
        expect(preset.author).toBe(WUWA_CALC_AUTHOR);
        expect(names.has(preset.name), `${key}: duplicate ${preset.name}`).toBe(false);
        names.add(preset.name);
        expect(preset.data.name).toBe(preset.name);
        const actions = preset.data.actions as Action[];
        expect(actions.length, preset.name).toBeGreaterThan(0);
        for (const action of actions) {
          const resolved = resolveRotationActionToAttackData(action, chosenChar, 90);
          expect(resolved, `${preset.name}: ${String(action.type)}/${String(action.key)}`).not.toBeNull();
          actionCount += 1;
        }
        presetCount += 1;
      }
    }
    expect(presetCount).toBe(manifest.rotationPresets);
    expect(actionCount).toBeGreaterThan(1000);
  }, 60_000); // loads all 155 presets and resolves every action: 1.4 s on two pinned cores here, near vitest's 5 s default on CI's 2-core runner

  // 2026-11-02: Riley's loops beside a kit the app has no character for are renamed after a team of their own the app
  // can field, or left out (wuwa-tools rotation-port/map_rotations.py as_fieldable) — none may name it. That kit was
  // Lily until Ryan's 3.8 (2026-11-16); with her released the generator leaves nobody out, and the rule waits for the
  // next kit Riley has first
  it("no generated preset names a resonator the app has no character for", async () => {
    expect(manifest.notInApp, "the generator records who it left out").toEqual(expect.any(Array));
    for (const name of manifest.notInApp) expect(isRosterCharacter(name), name).toBe(false);
    const word = (name: string) => new RegExp(`\\b${name}\\b`);
    // the check below on a made-up resonator: it has to be able to fail
    expect(parsePresetName("Galbrena S6 Lux & Umbra R5 · Nobody + Qiuyuan · S6R5 (wuwa_calc)").teammateKeys.map((key) => isRosterCharacter(key))).toEqual([false, true]);
    const texts: Array<[string, string]> = [];
    for (const key of manifest.characters) {
      for (const preset of await loadWuwaCalcRotationPresets(key)) {
        const mates = parsePresetName(preset.name).teammateKeys;
        expect(mates, `${preset.name}: two teammates`).toHaveLength(2);
        for (const teammate of mates) expect(isRosterCharacter(teammate), `${preset.name}: ${teammate}`).toBe(true);
        texts.push([preset.name, `${preset.name} ${preset.description}`]);
      }
    }
    for (const preset of await loadWuwaCalcTeamPresets()) texts.push([preset.name, `${preset.name} ${preset.description}`]);
    for (const [label, text] of texts) {
      for (const name of manifest.notInApp) expect(word(name).test(text), `${label} names ${name}`).toBe(false);
    }
  });

  // Ryan's 3.8 (2026-11-16): Lily is a character of the app, so her loops and the teams she is in ship
  it("ships Lily's own loops and the teams she is in, under her name", async () => {
    expect(manifest.characters).toContain("Lily");
    const own = await loadWuwaCalcRotationPresets("Lily");
    expect(own.length).toBeGreaterThan(0);
    for (const preset of own) {
      expect(parsePresetName(preset.name).mainKey, preset.name).toBe("Lily");
      // her kit is the released game's since Riley's 7b4acd0 (2026-11-21): every press matches the app's row by its
      // motion value, so the loop names no value that differs between the two (the beta's four Basic Attack stages
      // did) and no multiplier; and her Woven heavy attack is pressed, which needs the 300 of her Forte gauge
      const keys = (preset.data.actions as Action[]).map((a) => String(a.key));
      // since c37c7f4 her Nightmare Blend branch plays too (beside Phrolova): Woven Phantasm in place of Woven Fairytale
      const blend = keys.filter((k) => /^ResonanceSkill/.test(k));
      expect(blend, preset.name).toHaveLength(1);
      expect(["ResonanceSkillReverieBlendDMG", "ResonanceSkillNightmareBlendDMG"], preset.name).toContain(blend[0]);
      expect(keys, preset.name).toContain(blend[0] === "ResonanceSkillNightmareBlendDMG" ? "HeavyAttackWovenPhantasmDMG" : "HeavyAttackWovenFairytaleDMG");
      expect(preset.description).not.toContain("differ");
      // since c37c7f4's export a press cut before all its hits land is pressed at the share that landed: her Woven
      // Fairytale lands 149.16 of its 497.2 % in Riley's run (it did on 211d7d0 too, which the export could not see
      // then, so the loop pressed it whole). That is the only multiplier her loops may carry
      const multipliers = /MV multipliers[^:]*: (.*?)\. Rotation time/.exec(preset.description ?? "")?.[1];
      for (const m of multipliers ? multipliers.split("; ") : []) expect(m, preset.name).toMatch(/\(cut at its cancel frame\)$/);
    }
    const teams = (await loadWuwaCalcTeamPresets()).filter((t) => (t.data.characterIds as string[]).includes("Lily"));
    expect(teams.length).toBeGreaterThan(0);
    for (const team of teams) expect(parsePresetName(team.name).teammateKeys.concat(parsePresetName(team.name).mainKey ?? ""), team.name).toContain("Lily");
  });

  // Ryan's Teams page shows a name as stored, and a saved team keeps the name it was imported under: a stock team reads
  // like the team the /rankings import writes, who is in it first and the engine last
  it("every stock team is named the way the app names a wuwa_calc team", async () => {
    const tags = Object.values(manifest.stateTags);
    for (const preset of await loadWuwaCalcTeamPresets()) {
      const parts = parsePresetName(preset.name);
      const tag = tags.find((t) => preset.name.endsWith(` · ${t} (wuwa_calc)`));
      expect(tag, preset.name).toBeDefined();
      expect(preset.name).toBe(wuwaCalcTeamName(parts.main!, parts.teammates, tag!));
      expect(isGeneratedTeamName(preset.name), preset.name).toBe(true);
    }
  });

  it("every generated team preset is a complete 3-slot team whose actions resolve on their slot", async () => {
    const teams = await loadWuwaCalcTeamPresets();
    expect(teams).toHaveLength(manifest.teamPresets);
    const curatedNames = new Set(teamRotationPresets.map((p) => p.name));
    const names = new Set<string>();
    const chosen = new Map<string, Record<string, unknown>>();
    for (const preset of teams) {
      expect(preset.author).toBe(WUWA_CALC_AUTHOR);
      expect(curatedNames.has(preset.name), preset.name).toBe(false);
      expect(names.has(preset.name), `duplicate ${preset.name}`).toBe(false);
      names.add(preset.name);
      expect(preset.data.name).toBe(preset.name);
      const ids = preset.data.characterIds;
      expect(ids).toHaveLength(3);
      for (const id of ids) {
        expect(Boolean(id) && characterKeys.has(id as string), `${preset.name}: ${id}`).toBe(true);
      }
      expect(preset.data.enemyConfig).toMatchObject({ enemyLevel: 100, enemyResist: 0.2, enemyType: "Calamity" });
      const actions = preset.data.actions as Action[];
      expect(actions.length, preset.name).toBeGreaterThan(3);
      const slotsSeen = new Set<number>();
      let lastOrder = 0;
      for (const action of actions) {
        const slot = action.slot as number;
        expect([0, 1, 2], `${preset.name}: slot ${slot}`).toContain(slot);
        slotsSeen.add(slot);
        expect(action.order as number, `${preset.name}: order`).toBeGreaterThan(lastOrder);
        lastOrder = action.order as number;
        const id = ids[slot] as string;
        if (!chosen.has(id)) {
          chosen.set(id, (await getCharByName(id)) as Record<string, unknown>);
        }
        const resolved = resolveRotationActionToAttackData(action, chosen.get(id), 90);
        expect(resolved, `${preset.name}: slot ${slot} ${String(action.type)}/${String(action.key)}`).not.toBeNull();
      }
      expect(slotsSeen.size, `${preset.name}: every slot acts`).toBe(3);
    }
  });

  // Riley's team DPS is a whole fight's, the opener included (since his 87afee7 a fight is 4 rotations, the opener and
  // loops 1 to 3; from c37c7f4 to f63d70a 2 minutes with the last rotation cut at 2:00): a stock loop is loop 3, and the
  // calculator's DPS for it is the loop's own, so every description that prints his DPS says which figure it is
  // (2026-11-30: they said "team DPS" and nothing more)
  it("every stock preset that prints Riley's DPS says it is the 4-rotation fight's, not the loop's own", async () => {
    const fight = /team DPS over a 4-rotation fight \(Riley's figure: the opener and loops 1 to 3, not this loop alone\)/;
    let checked = 0;
    for (const key of manifest.characters) {
      for (const preset of await loadWuwaCalcRotationPresets(key)) {
        if (!/team DPS/.test(preset.description ?? "")) continue;
        expect(preset.description, preset.name).toMatch(fight);
        checked += 1;
      }
    }
    for (const preset of await loadWuwaCalcTeamPresets()) {
      expect(preset.description, preset.name).toMatch(fight);
      checked += 1;
    }
    expect(checked).toBeGreaterThan(manifest.rotationPresets);
  });
});

describe("wuwa_calc sequence breakpoints (generated data)", () => {
  it("names the sequence at which a kit's loop switches, for both Rover forms alike", async () => {
    const xuanling = await loadSequenceBreakpoints("YangyangXuanling");
    // S1 until Riley's 2026-10-20 kit (9dbffa1) moved her second start-of-combat form to S2
    expect(xuanling?.loadouts.some((l) => l.loopChangesAt.includes(2) && l.changes["2"].kind === "chain"), "Xuanling's S2 changes her start of combat, not the loop").toBe(true);
    const denia = await loadSequenceBreakpoints("Denia");
    expect(denia?.loadouts.some((l) => l.changes["3"]?.kind === "loop"), "Denia's S3 switches the loop").toBe(true);
    expect(await loadSequenceBreakpoints("Jiyan"), "two identical Rotation objects are no breakpoint").toMatchObject({ loadouts: [{ loopChangesAt: [] }] });
    expect(xuanling?.sequences.map((s) => s.level)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(await loadSequenceBreakpoints("RoverAeroMale")).toEqual(await loadSequenceBreakpoints("RoverAeroFemale"));
    expect(await loadSequenceBreakpoints("NotACharacter")).toBeNull();
  });

  // the Rotation presets modal and the assistant's kit tool print these notes. Riley cites his source in some of them
  // ("…no sequence row on <site>, so multiplicative"); the generator leaves those clauses out of the app's copy
  // (wuwa-tools rotation-port/plain_note.mjs). Until 2026-11-16 25 notes on the site named one
  it("no sequence note names a datamine site", async () => {
    const file = (await import("./data/breakpoints.json")).default as unknown as { resonators: Record<string, { sequences: Array<{ level: number; note: string }> }> };
    const named = Object.entries(file.resonators).flatMap(([name, r]) => r.sequences.filter((s) => /nanoka|hakush|encore\.moe/i.test(s.note)).map((s) => `${name} S${s.level}`));
    expect(named).toEqual([]);
    // and the notes are still there: the filter drops a clause, not the note
    const notes = Object.values(file.resonators).flatMap((r) => r.sequences.map((s) => s.note));
    expect(notes.filter(Boolean).length).toBeGreaterThan(150);
    expect(file.resonators.Camellya.sequences.find((s) => s.level === 2)?.note).toContain("Ephemeral at x2.2 of its multiplier");
    // nor a U+FFFD replacement character from a mis-encoded dash in his source (Lingyang's S1 and S5, 2026-11-23)
    expect(notes.filter((n) => n.includes("\uFFFD"))).toEqual([]);
  });

  it("describes a loadout's loop map in one line", () => {
    expect(describeBreakpoints({ label: "", minSequence: 0, loopChangesAt: [], changes: {}, intendedTeams: 1 })).toBe("one loop at every sequence");
    expect(describeBreakpoints({ label: "", minSequence: 2, loopChangesAt: [], changes: {}, intendedTeams: 1 })).toBe("no loop below S2; one loop from S2 up");
    expect(
      describeBreakpoints({ label: "", minSequence: 0, loopChangesAt: [3], changes: { "3": { kind: "loop", added: ["Distributed Array ×1"], removed: ["Wide Field ×2"] } }, intendedTeams: 1 }),
    ).toBe("S0–S2 run the base loop; S3 switches it (adds Distributed Array ×1; drops Wide Field ×2)");
    expect(describeBreakpoints({ label: "", minSequence: 0, loopChangesAt: [1], changes: { "1": { kind: "chain", added: [], removed: [], note: "start of combat (position 1): adds Heavy - Aemeath: Charged II ×1" } }, intendedTeams: 1 })).toBe(
      "S0 runs the base loop; S1 changes only the opener / start of combat, the loop stays (start of combat (position 1): adds Heavy - Aemeath: Charged II ×1)",
    );
    expect(describeBreakpoints({ label: "", minSequence: 0, loopChangesAt: [6], changes: { "6": { kind: "order", added: [], removed: [] } }, intendedTeams: 1 })).toBe("S0–S5 run the base loop; S6 reorders it (same casts)");
  });
});
