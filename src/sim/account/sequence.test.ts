import { describe, expect, it } from "vitest";
import { allCharactersList, getCharByName } from "../../characters/characters";
import { chainLevelUpdates, currentChainLevel, groupChainBuffs, type ResonanceChainConfig } from "../../calculator/resonanceChainLevels";
import { filterBuffsForStance, resolveActiveStance } from "../../calculator/stances";
import { GONE_KEYS, nodeOf, sequenceOf, stanceOfKey, type StoredSequence } from "./sequence";

type Def = { key: string; name?: string; stance?: string };
type Kit = { id: string; defs: Def[]; stances: string[] };

async function kits(): Promise<Kit[]> {
  const out: Kit[] = [];
  for (const { key: id } of allCharactersList as Array<{ key: string }>) {
    const kit = (await getCharByName(id)) as { resonanceChains?: Def[]; basic?: { stances?: string[] } } | null;
    if (kit?.resonanceChains?.length) out.push({ id, defs: kit.resonanceChains, stances: kit.basic?.stances ?? [] });
  }
  return out;
}
/** a press on `level` of the calculator's track, in `stance` */
const press = (chains: StoredSequence["resonanceChains"], defs: Def[], stance: string | null, level: number) => ({
  ...chains,
  ...chainLevelUpdates(groupChainBuffs(filterBuffsForStance(defs, stance)), level),
});
const allOn = (defs: Def[]) => Object.fromEntries(defs.map((d) => [d.key, { isEnabled: true }]));
/** levels no build can be read at, because the app's kit has no buff for that node: nothing says the resonator has it */
const NO_BUFF: Record<string, number[]> = { Lingyang: [1, 2], Yinlin: [2], Zhezhi: [2], RoverHavocFemale: [2, 3], RoverHavocMale: [2, 3] };

describe("the sequence of a stored resonator", () => {
  it("is the level pressed on the calculator's track, for every resonator, stance and level, going up and coming down", async () => {
    const wrong: string[] = [];
    let tried = 0;
    for (const { id, defs, stances } of await kits()) {
      for (const stance of stances.length ? stances : [null]) {
        for (const from of [{}, allOn(defs)]) {
          for (let level = 0; level <= 6; level++) {
            if (NO_BUFF[id]?.includes(level)) continue;
            const resonanceChains = press(from, defs, stance, level);
            const read = sequenceOf({ resonanceChains, ...(stance ? { activeStance: stance } : {}) });
            tried++;
            if (read !== level) wrong.push(`${id} ${stance ?? ""}: pressed S${level}, read S${read}`);
          }
        }
      }
    }
    expect(wrong).toEqual([]);
    expect(tried).toBeGreaterThan(900);
  });

  it("never reads higher than the track after a press in one stance and a switch to the other", async () => {
    for (const { id, defs, stances } of await kits()) {
      for (const stance of stances) {
        for (const other of stances.filter((s) => s !== stance)) {
          for (let level = 0; level <= 6; level++) {
            const resonanceChains = press(allOn(defs), defs, stance, level);
            const track = currentChainLevel(groupChainBuffs(filterBuffsForStance(defs, other)), resonanceChains as ResonanceChainConfig);
            expect(sequenceOf({ resonanceChains, activeStance: other }), `${id}: S${level} in ${stance}, then ${other}`).toBe(track);
          }
        }
      }
    }
  });

  it("knows every stance-bound buff of the app's kits by its key, and takes no other buff for one", async () => {
    for (const { id, defs, stances } of await kits()) {
      for (const d of defs) expect(stanceOfKey(d.key), `${id} ${d.key}`).toBe(d.stance ?? null);
      // a build without a stored stance is in the kit's first one, in the app and here
      if (!stances.length) continue;
      const first = resolveActiveStance(stances, undefined, {});
      const resonanceChains = press(allOn(defs), defs, first, 0);
      expect(sequenceOf({ resonanceChains }), `${id} without a stored stance`).toBe(0);
    }
  });

  it("knows the node of every chain key", async () => {
    for (const { id, defs } of await kits()) for (const d of defs) expect(nodeOf(d.key), `${id} ${d.key}`).toBeGreaterThan(0);
    expect(nodeOf("StatBonusCritRate1")).toBe(0);
  });

  it("is not held up by a buff the kit has no longer, which the track never switches off", async () => {
    const leftOver = { SequenceNode2ARopeTiedtoaLifeBeyondAftersound: { isEnabled: true } };
    const phrolova = (await kits()).find((k) => k.id === "Phrolova")!;
    for (let level = 0; level <= 6; level++) expect(sequenceOf({ resonanceChains: press({ ...allOn(phrolova.defs), ...leftOver }, phrolova.defs, null, level) })).toBe(level);
    // stored before the kit's keys changed and not touched since: the sequence the player set
    expect(sequenceOf({ resonanceChains: { SequenceNode1Anatomy: { isEnabled: true }, SequenceNode2Anatomy: { isEnabled: true } } })).toBe(2);
    for (const { id, defs } of await kits()) for (const d of defs) expect(GONE_KEYS.has(d.key), `${id} has ${d.key}`).toBe(false);
  });

  it("keeps a node the player owns with one of its effects switched off by hand", () => {
    const on = { isEnabled: true };
    // Roccia's S2 has two effects that stand alone; Aemeath's S6 has a plain one and one for each stance
    expect(sequenceOf({ resonanceChains: { SequenceNode1A: on, SequenceNode2WhentheLuceaniteGleamsHavoc: { isEnabled: false }, SequenceNode2WhentheLuceaniteGleamsHavocMaxed: on } })).toBe(2);
    const chains = Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`SequenceNode${n}X`, on]));
    expect(sequenceOf({ activeStance: "Tune Rupture", resonanceChains: { ...chains, SequenceNode6X: { isEnabled: false }, SequenceNode6XTuneRupture: on } })).toBe(6);
    expect(sequenceOf({ activeStance: "Fusion Burst", resonanceChains: { ...chains, SequenceNode6X: { isEnabled: false }, SequenceNode6XTuneRupture: on } })).toBe(5);
  });

  it("is 0 for no build, and follows the stance the build's buffs name", () => {
    expect(sequenceOf(undefined)).toBe(0);
    expect(sequenceOf({ resonanceChains: null })).toBe(0);
    const resonanceChains = { SequenceNode1WAbsolution: { isEnabled: false }, SequenceNode1WConfession: { isEnabled: true } };
    expect(sequenceOf({ resonanceChains })).toBe(0);
    expect(sequenceOf({ resonanceChains, buffs: { Confession: { isEnabled: true } } })).toBe(1);
  });
});
