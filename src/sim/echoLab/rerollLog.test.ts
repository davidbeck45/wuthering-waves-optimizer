// Wuthering Tools+ Echo Lab — the re-roll log (rerollLog.ts): the "came back" count and its expectation worked by hand
// on small cases, the totals, the stored record, its Delete rule and its place in a backup.
import { describe, expect, it } from "vitest";
import { BACKUP_PLUS_KEYS, captureAccount } from "../backup/backupFile";
import { restorePlusKeys } from "../backup/plusRestore";
import { STORAGE_RULES } from "../storage/deleteAccount";
import {
  REROLL_LOG_KEY,
  afterLines,
  cameBack,
  cameBackOf,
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
  advice: { pImprove: 0.25, expectedGain: 0.01, canRepeat: true },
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

describe("the game's rule, from the log", () => {
  it("13 stats, three kept: ten open; two re-rolled, so each comes back with chance 2/10", () => {
    expect(statsOpen(["CritRate", "CritDMG", "ATK"])).toHaveLength(10);
    const t = cameBackOf(entry());
    expect(t).toMatchObject({ rerolled: 2, open: 10, seen: 0 });
    // two re-rolled stats, each back with chance 2/10: 0.4 expected
    expect(t.expected).toBeCloseTo(0.4, 12);
    // none back: C(8,2)/C(10,2) = 28/45
    expect(t.pNone).toBeCloseTo(28 / 45, 12);
  });

  it("counts a new line whose stat is one of the stats re-rolled in that try (in any of the re-rolled places)", () => {
    // HP and DEF_FLAT re-rolled; the game shows DEF_FLAT in field 3 (where HP was) and HP in field 4: two came back
    const swapped = entry({ after: [BEFORE[0], BEFORE[1], { field: 3, key: "DEF_FLAT", value: 40 }, { field: 4, key: "HP", value: 7.1 }, BEFORE[4]] });
    expect(cameBackOf(swapped).seen).toBe(2);
    const one = entry({ after: [BEFORE[0], BEFORE[1], { field: 3, key: "HP", value: 6.4 }, { field: 4, key: "ER", value: 8.4 }, BEFORE[4]] });
    expect(cameBackOf(one).seen).toBe(1);
  });

  it("one line re-rolled, four kept: nine open, chance 1/9, none by luck 8/9", () => {
    const t = cameBackOf(entry({ keptFields: [1, 2, 3, 5], after: [...BEFORE.slice(0, 3), { field: 4, key: "ATK_FLAT", value: 40 }, BEFORE[4]] }));
    expect(t).toMatchObject({ rerolled: 1, open: 9, seen: 0 });
    expect(t.expected).toBeCloseTo(1 / 9, 12);
    expect(t.pNone).toBeCloseTo(8 / 9, 12);
  });

  it("over the log: seen adds, expected adds, none-by-luck multiplies; one seen settles it", () => {
    const four = entry({ id: "b", keptFields: [1, 2, 3, 5], after: [...BEFORE.slice(0, 3), { field: 4, key: "ATK_FLAT", value: 40 }, BEFORE[4]] });
    const total = cameBack([entry(), four]);
    expect(total.tries).toBe(2);
    expect(total.seen).toBe(0);
    expect(total.expected).toBeCloseTo(0.4 + 1 / 9, 12);
    expect(total.pNone).toBeCloseTo((28 / 45) * (8 / 9), 12);
    expect(total.verdict).toBe("open");
    const back = entry({ id: "c", after: [BEFORE[0], BEFORE[1], { field: 3, key: "HP", value: 6.4 }, { field: 4, key: "EnergyRegen", value: 8.4 }, BEFORE[4]] });
    expect(cameBack([entry(), back]).verdict).toBe("seen");
  });

  it("reads 'unlikely' only once none-by-luck falls under 5 %", () => {
    // nothing kept, five re-rolled: 13 open, none back = C(8,5)/C(13,5) = 56/1287 ≈ 4.4 % in one try
    const all = entry({ keptFields: [], after: ["ATK_FLAT", "HP_FLAT", "EnergyRegen", "BasicAttackDMGBonus", "HeavyAttackDMGBonus"].map((key, i) => ({ field: i + 1, key, value: 1 })) });
    expect(cameBackOf(all).pNone).toBeCloseTo(56 / 1287, 12);
    expect(cameBack([all]).verdict).toBe("unlikely");
    // three of the two-line tries: (28/45)^3 ≈ 24 %: still open
    expect(cameBack([entry(), entry({ id: "b" }), entry({ id: "c" })]).verdict).toBe("open");
    // seven: (28/45)^7 ≈ 3.6 %
    expect(cameBack(Array.from({ length: 7 }, (_, i) => entry({ id: String(i) }))).verdict).toBe("unlikely");
  });
});

describe("the totals", () => {
  it("add Transducers, beat counts against Σ chance, gain kept against Σ expected", () => {
    const entries = [
      entry({ id: "1", cost: 2, measured: 0.03, advice: { pImprove: 0.25, expectedGain: 0.01, canRepeat: true } }),
      entry({ id: "2", cost: 1, keptFields: [1, 2], result: "discarded", measured: -0.02, advice: { pImprove: 0.4, expectedGain: 0.015, canRepeat: true } }),
      // kept but undone: its gain no longer counts
      entry({ id: "3", cost: 3, measured: 0.01, undone: true, advice: { pImprove: 0.1, expectedGain: 0.002, canRepeat: true } }),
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
    expect(measureScale("Aemeath", 111.22)).toBe("of Aemeath's rotation damage, counting their Energy Regen need of 111.2 %");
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
