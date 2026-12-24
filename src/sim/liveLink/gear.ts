// Wuthering Tools+: one resonator's build as the live line looks at it (README, "Live team damage in the calculator").
// `gearOf` copies the part of a character record an edit can move, `editOf` says what one edit wrote, `takeBack` writes
// the old values over exactly that. Pure on plain data; `takeBack` runs inside the stores' own `$patch`.

/* eslint-disable @typescript-eslint/no-explicit-any, no-unused-vars -- plain store data; the parameters of function types */
type Data = Record<string, any>;

/** What an edit in the calculator can change and wuwa_calc can see, with the switches such an edit turns off beside it. */
export interface Gear {
  /** the fields of the character's record, each by its own path */
  record: Data;
  /** the inventory's copy of each echo worn from it, by id */
  worn: Data;
}

const clone = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

const FIELDS = ["activeStance", "weapon", "setOverride", "echoSetBonus", "echoPresetId", "echoPresetSource"] as const;
/** maps whose entries are told apart: a passive's stacks set after a weapon swap stay when the swap is taken back */
const MAPS = ["echoes", "weapons", "resonanceChains", "buffs", "weaponPassives"] as const;

/** The gear as text: one string to watch, and the copy it is read back from (`gearOf`). */
export function gearText(record: Data | undefined, echoes: readonly any[]): string {
  const out: Data = {};
  for (const key of FIELDS) out[key] = record?.[key] ?? null;
  for (const key of MAPS) out[key] = { ...(record?.[key] ?? {}) };
  const ids = new Set(Object.values(out.echoes).map((slot: any) => slot?.echoId).filter(Boolean));
  const worn = Object.fromEntries(echoes.filter((e) => ids.has(e?.echoId)).map((e) => [e.echoId, e]));
  return JSON.stringify({ record: out, worn });
}

export const gearOf = (record: Data | undefined, echoes: readonly any[]): Gear => JSON.parse(gearText(record, echoes));

/** The record and the inventory as they were with `gear` on, everything else as it is now. */
export function withGear(record: Data | undefined, echoes: readonly any[], gear: Gear): { record: Data; echoes: any[] } {
  return {
    record: { ...record, ...gear.record },
    echoes: [...echoes.filter((e) => !gear.worn[e?.echoId]), ...Object.values(gear.worn)],
  };
}

/** One edit: the value each place had before it (`undefined`: nothing stood there). */
export interface Edit {
  record: Array<[path: readonly string[], before: unknown]>;
  worn: Array<[echoId: string, before: unknown]>;
}

const differs = (a: unknown, b: unknown): boolean => JSON.stringify(a) !== JSON.stringify(b);

export function editOf(before: Gear, after: Gear): Edit {
  const record: Edit["record"] = [];
  for (const key of FIELDS) if (differs(before.record[key], after.record[key])) record.push([[key], before.record[key]]);
  for (const key of MAPS)
    for (const entry of new Set([...Object.keys(before.record[key]), ...Object.keys(after.record[key])]))
      if (differs(before.record[key][entry], after.record[key][entry])) record.push([[key, entry], before.record[key][entry]]);
  // an echo that was swapped away keeps what the inventory says of it now; one worn before and after goes back
  const worn = Object.keys(before.worn).flatMap((id): Edit["worn"] => (after.worn[id] && differs(before.worn[id], after.worn[id]) ? [[id, before.worn[id]]] : []));
  return { record, worn };
}

export interface EditStores {
  character: { characters: Data; $patch(fn: (state: any) => void): void };
  inventory: { $patch(fn: (state: any) => void): void };
}

/** Whether an edit can still be taken back whole: an echo it swapped away has to be in the inventory yet. */
export function canTakeBack(edit: Edit, echoes: readonly any[]): boolean {
  const have = new Set(echoes.map((e) => e?.echoId));
  return edit.record.every(([path, before]) => path[0] !== "echoes" || !(before as Data | undefined)?.echoId || have.has((before as Data).echoId)) && edit.worn.every(([id]) => have.has(id));
}

export function takeBack(stores: EditStores, character: string, edit: Edit): void {
  const touches = (key: string): boolean => edit.record.some(([path]) => path[0] === key);
  stores.inventory.$patch((state) => {
    for (const [id, before] of edit.worn) {
      const at = state.echoes.findIndex((e: any) => e.echoId === id);
      if (at >= 0) state.echoes[at] = clone(before);
    }
    if (touches("echoPresetId")) {
      const preset = edit.record.find(([path]) => path[0] === "echoPresetId")![1];
      if (preset) state.equippedPresets[character] = preset;
      else delete state.equippedPresets[character];
    }
  });
  stores.character.$patch((state) => {
    const record = state.characters[character];
    for (const [[key, entry], before] of edit.record) {
      if (entry === undefined) record[key!] = clone(before);
      else if (before === undefined) delete record[key!]?.[entry];
      else (record[key!] ??= {})[entry] = clone(before);
    }
  });
  if (!touches("echoes")) return;
  // who wears which echo, as the echoes panel writes it: this resonator's five, in their slots
  const slots = stores.character.characters[character].echoes ?? {};
  stores.inventory.$patch((state) => {
    for (const wearers of Object.values<Data>(state.equipped)) delete wearers[character];
    for (let i = 0; i < 5; i++) {
      const id = slots[i]?.echoId;
      if (id) state.equipped[id] = { ...state.equipped[id], [character]: i };
    }
  });
}
