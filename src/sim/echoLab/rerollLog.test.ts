// Wuthering Tools+ Echo Lab — the re-roll log (rerollLog.ts): the totals, the stored record, its Delete rule and its place in a backup.
import { describe, expect, it } from "vitest";
import { BACKUP_PLUS_KEYS, captureAccount } from "../backup/backupFile";
import { restorePlusKeys } from "../backup/plusRestore";
import { STORAGE_RULES } from "../storage/deleteAccount";
import {
  REROLL_LOG_KEY,
  afterLines,
  costOfTry,
  logTotals,
  measureScale,
  newestFirst,
  parseLog,
  readLog,
  statsOpen,
  validTry,
  withEntry,
  withUndone,
  withoutEntry,
  writeLog,
  type LogLine,
  type RerollLogEntry,
} from "./rerollLog";

const BEFORE: LogLine[] = [
  { field: 1, key: "CritRate", value: 8.1 },
  { field: 2, key: "CritDMG", value: 16.2 },
  { field: 3, key: "HP", value: 8.6 },
  { field: 4, key: "DEF_FLAT", value: 50 },
  { field: 5, key: "ATK", value: 7.9 },
];

const entry = (over: Partial<RerollLogEntry> = {}): RerollLogEntry => ({
  id: "a",
  at: 1_764_300_000_000,
  characterId: "Cartethyia",
  slot: 0,
  echoId: "e1",
  echo: "ReminiscenceFleurdelys",
  before: BEFORE,
  keptFields: [1, 2, 5],
  after: [BEFORE[0], BEFORE[1], { field: 3, key: "HP_FLAT", value: 430 }, { field: 4, key: "EnergyRegen", value: 8.4 }, BEFORE[4]],
  result: "kept",
  cost: 2,
  advice: { pImprove: 0.25, expectedGain: 0.01 },
  measured: -0.004,
  written: true,
  ...over,
});

const memory = (): Storage & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return {
    data,
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    key: (i: number) => [...data.keys()][i] ?? null,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, String(v)),
    removeItem: (k: string) => void data.delete(k),
  };
};

it("a re-rolled line may take any stat the locked lines do not hold", () => {
  expect(statsOpen(["CritRate", "CritDMG", "ATK"])).toHaveLength(10);
});

describe("the totals", () => {
  it("add Transducers, beat counts against Σ chance, gain kept against Σ expected", () => {
    const entries = [
      entry({ id: "1", cost: 2, measured: 0.03, advice: { pImprove: 0.25, expectedGain: 0.01 } }),
      entry({ id: "2", cost: 1, keptFields: [1, 2], result: "discarded", measured: -0.02, advice: { pImprove: 0.4, expectedGain: 0.015 } }),
      // kept but undone: its gain no longer counts
      entry({ id: "3", cost: 3, measured: 0.01, undone: true, advice: { pImprove: 0.1, expectedGain: 0.002 } }),
      // not measured: counted in Transducers only
      entry({ id: "4", cost: 2, measured: null }),
    ];
    const t = logTotals(entries);
    expect(t).toMatchObject({ tries: 4, transducers: 8, beat: 2, compared: 3 });
    expect(t.beatExpected).toBeCloseTo(0.75, 12);
    expect(t.gainKept).toBeCloseTo(0.03, 12);
    expect(t.gainExpected).toBeCloseTo(0.027, 12);
  });

  it("the game's cost by lines kept", () => {
    expect([0, 1, 2, 3, 4].map(costOfTry)).toEqual([1, 1, 1, 2, 3]);
  });
});

describe("a try the game could show", () => {
  const picks = (pairs: Array<[number, string, number]>) => new Map(pairs.map(([f, key, value]) => [f, { key, value }]));
  it("needs a stat and a value on every re-rolled line, no stat twice, at least one line re-rolled", () => {
    expect(validTry(BEFORE, [1, 2, 5], picks([[3, "HP_FLAT", 430], [4, "EnergyRegen", 8.4]]))).toBe(true);
    expect(validTry(BEFORE, [1, 2, 5], picks([[3, "HP_FLAT", 430]]))).toBe(false);
    expect(validTry(BEFORE, [1, 2, 5], picks([[3, "HP_FLAT", 430], [4, "HP_FLAT", 390]]))).toBe(false);
    expect(validTry(BEFORE, [1, 2, 5], picks([[3, "CritRate", 6.3], [4, "EnergyRegen", 8.4]]))).toBe(false);
    expect(validTry(BEFORE, [1, 2, 3, 4, 5], new Map())).toBe(false);
    expect(afterLines(BEFORE, [1, 2, 5], picks([[3, "HP_FLAT", 430], [4, "EnergyRegen", 8.4]])).map((l) => l.key)).toEqual(["CritRate", "CritDMG", "HP_FLAT", "EnergyRegen", "ATK"]);
  });
});

describe("the stored log", () => {
  it("writes, reads back, removes, marks undone, newest first", () => {
    const store = memory();
    let log = withEntry(readLog(store), entry({ id: "old", at: 1 }));
    log = withEntry(log, entry({ id: "new", at: 2 }));
    expect(writeLog(log, store)).toBe(true);
    const back = readLog(store);
    expect(newestFirst(back.entries).map((e) => e.id)).toEqual(["new", "old"]);
    expect(withUndone(back, "old").entries.find((e) => e.id === "old")?.undone).toBe(true);
    expect(withoutEntry(back, "old").entries.map((e) => e.id)).toEqual(["new"]);
  });

  it("an unreadable record is an empty log, an unreadable entry is dropped, a refused write says so", () => {
    expect(parseLog("{nope").entries).toEqual([]);
    expect(parseLog(JSON.stringify({ v: 1, entries: [entry(), { id: 3 }] })).entries).toHaveLength(1);
    const full = { getItem: () => null, setItem: () => { throw new Error("QuotaExceededError"); } };
    expect(writeLog(withEntry(parseLog(null), entry()), full)).toBe(false);
    expect(readLog({ getItem: () => { throw new Error("blocked"); }, setItem: () => {} }).entries).toEqual([]);
  });

  it("keeps the Energy Regen need a try was measured with, and the label says the figure counts it", () => {
    const back = parseLog(JSON.stringify({ v: 1, entries: [entry({ id: "er", erNeed: 111.22 }), entry({ id: "no" })] })).entries;
    expect(back.find((e) => e.id === "er")?.erNeed).toBe(111.22);
    expect(back.find((e) => e.id === "no")).not.toHaveProperty("erNeed");
    expect(measureScale("Aemeath", 111.22)).toBe("of Aemeath's rotation damage, counting their Energy Regen need of 111.2%");
    expect(measureScale("Zani", undefined)).toBe("of Zani's rotation damage");
  });

  it("goes with Delete your data, and is in every backup, which puts it back", () => {
    expect(STORAGE_RULES.find((r) => r.key === REROLL_LOG_KEY)).toMatchObject({ area: "local", fate: "goes", backup: "account" });
    expect(BACKUP_PLUS_KEYS).toContain(REROLL_LOG_KEY);
    const store = memory();
    writeLog(withEntry(parseLog(null), entry()), store);
    const capture = captureAccount(() => ({ meta: { version: "10", source: "WutheringTools" }, data: {} }) as any, store);
    expect(capture.keys[REROLL_LOG_KEY]).toBe(store.getItem(REROLL_LOG_KEY));
    const fresh = memory();
    const result = restorePlusKeys(capture.keys, fresh);
    expect(result.written).toContain(REROLL_LOG_KEY);
    expect(readLog(fresh).entries.map((e) => e.id)).toEqual(["a"]);
  });
});
