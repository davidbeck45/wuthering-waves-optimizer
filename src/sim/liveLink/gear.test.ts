// Wuthering Tools+: what an edit wrote, and writing the old values over exactly that (gear.ts).
import { describe, expect, it } from "vitest";
import { canTakeBack, editOf, gearOf, gearText, takeBack, type Edit, type EditStores } from "./gear";

/* eslint-disable @typescript-eslint/no-explicit-any, no-unused-vars -- plain store data; the parameters of function types */
const echo = (id: string, stat = "CritRate") => ({ echoId: id, echo: `Echo ${id}`, stat, echoSubStatsType1: "ATK", echoSubStatsValue1: 10 });
const NODE = "SequenceNode6Last";

function account() {
  const character: any = {
    characters: {
      Aemeath: {
        weapon: "Everbright",
        weapons: { Everbright: { refinement: "5" }, Emerald: { refinement: "1" } },
        weaponPassives: { EverbrightCrit: { isEnabled: true, stacks: 3 } },
        resonanceChains: { [NODE]: { isEnabled: true } },
        buffs: { [NODE]: { isEnabled: true }, Inherent: { isEnabled: true } },
        echoSetBonus: { setBonusOne: "Star 2 Set", setBonusTwo: "Star 5 Set" },
        echoPresetId: "preset",
        echoes: Object.fromEntries(["a", "b", "c", "d", "e"].map((id, i) => [i, { echoId: id }])),
        customBuffs: { ATK: 1 },
      },
    },
  };
  const inventory: any = {
    echoes: ["a", "b", "c", "d", "e", "spare"].map((id) => echo(id)),
    equipped: { a: { Aemeath: 0 }, b: { Aemeath: 1, Lynae: 0 }, c: { Aemeath: 2 }, d: { Aemeath: 3 }, e: { Aemeath: 4 } },
    equippedPresets: { Aemeath: "preset" },
  };
  const stores = {
    character: { characters: character.characters, $patch: (fn: any) => fn(character) },
    inventory: { $patch: (fn: any) => fn(inventory) },
  } as EditStores;
  const record = character.characters.Aemeath;
  return { character, inventory, record, stores, gear: () => gearOf(record, inventory.echoes) };
}
type Account = ReturnType<typeof account>;

/** the kinds of edit the calculator has, each with everything it writes beside itself */
const EDITS: Record<string, (a: Account) => void> = {
  "a substat": (a) => void (a.inventory.echoes[0].echoSubStatsValue1 = 6.4),
  "a main stat": (a) => void (a.inventory.echoes[0].stat = "CritDMG"),
  "a set": (a) => void (a.record.echoSetBonus = { setBonusOne: "Moon 2 Set", setBonusTwo: null }),
  "a weapon": (a) => {
    a.record.weapon = "Emerald";
    a.record.weaponPassives.EmeraldATK = { isEnabled: true };
  },
  "a rank": (a) => void (a.record.weapons.Everbright = { refinement: "1" }),
  "a sequence": (a) => {
    a.record.resonanceChains[NODE].isEnabled = false;
    delete a.record.buffs[NODE];
  },
  "another echo": (a) => {
    a.record.echoes[0] = { echoId: "spare" };
    a.record.echoPresetId = null;
    delete a.inventory.equipped.a;
    a.inventory.equipped.spare = { Aemeath: 0 };
    delete a.inventory.equippedPresets.Aemeath;
  },
  "an echo taken off": (a) => {
    delete a.record.echoes[4];
    delete a.inventory.equipped.e;
  },
};

it("a change of stance is an edit: it can move the sequence, and its Undo puts the stance back", () => {
  const a = account();
  a.record.activeStance = "Tune Rupture";
  const before = a.gear();
  a.record.activeStance = "Fusion Burst";
  expect(gearText(a.record, a.inventory.echoes)).not.toBe(JSON.stringify(before));
  const edit = editOf(before, a.gear());
  expect(edit.record).toEqual([[["activeStance"], "Tune Rupture"]]);
  takeBack(a.stores, "Aemeath", edit);
  expect(a.record.activeStance).toBe("Tune Rupture");
});

describe("one step back", () => {
  it.each(Object.keys(EDITS))("puts everything %s wrote back", (kind) => {
    const a = account();
    const start = JSON.stringify([a.record, a.inventory]);
    const before = a.gear();
    EDITS[kind]!(a);
    expect(JSON.stringify([a.record, a.inventory])).not.toBe(start);
    const edit = editOf(before, a.gear());
    expect(canTakeBack(edit, a.inventory.echoes)).toBe(true);
    takeBack(a.stores, "Aemeath", edit);
    const sorted = (x: any): any => (x && typeof x === "object" ? (Array.isArray(x) ? x.map(sorted) : Object.fromEntries(Object.keys(x).sort().map((k) => [k, sorted(x[k])]))) : x);
    // `equipped` keeps an empty row for an echo nobody wears, as the echoes panel leaves one
    const worn = (inventory: any) => ({ ...inventory, equipped: Object.fromEntries(Object.entries<any>(inventory.equipped).filter(([, who]) => Object.keys(who).length)) });
    const [record, inventory] = JSON.parse(start);
    expect(sorted(a.record)).toEqual(sorted(record));
    expect(sorted(worn(a.inventory))).toEqual(sorted(worn(inventory)));
  });

  it("leaves alone what was changed later and was not part of the edit", () => {
    const a = account();
    const before = a.gear();
    EDITS["a weapon"]!(a);
    const edit = editOf(before, a.gear());
    a.record.weaponPassives.EverbrightCrit.stacks = 1;
    a.record.customBuffs.ATK = 50;
    a.inventory.echoes.push(echo("new"));
    takeBack(a.stores, "Aemeath", edit);
    expect(a.record.weapon).toBe("Everbright");
    expect(a.record.weaponPassives.EverbrightCrit.stacks).toBe(1);
    expect(a.record.customBuffs.ATK).toBe(50);
    expect(a.inventory.echoes.map((e: any) => e.echoId)).toContain("new");
  });

  it("does not write an old copy over an echo that is no longer worn", () => {
    const a = account();
    const before = a.gear();
    EDITS["another echo"]!(a);
    a.inventory.echoes[0].stat = "ATK"; // levelled up in the inventory meanwhile
    takeBack(a.stores, "Aemeath", editOf(before, a.gear()));
    expect(a.record.echoes[0].echoId).toBe("a");
    expect(a.inventory.echoes[0].stat).toBe("ATK");
    expect(a.inventory.equipped.b.Lynae).toBe(0); // the other wearer of a shared echo stays
  });

  it("is not offered once the echo that was swapped away is deleted", () => {
    const a = account();
    const before = a.gear();
    EDITS["another echo"]!(a);
    const edit: Edit = editOf(before, a.gear());
    expect(canTakeBack(edit, a.inventory.echoes)).toBe(true);
    expect(canTakeBack(edit, a.inventory.echoes.filter((e: any) => e.echoId !== "a"))).toBe(false);
  });
});
