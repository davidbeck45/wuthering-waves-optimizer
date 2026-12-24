// Wuthering Tools+ (beta, "newEchoes"): what counts as new since an import, and where the inventory before it is read from.
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it } from "vitest";
import { CURRENT_DATA_VERSION } from "../../migrations";
import { useInventoryStore } from "../../stores/inventory";
import { createBackups } from "../backup/autoBackup";
import { memoryBackupStore } from "../backup/backupStore";
import { setBeta } from "../beta/useBeta";
import type { EchoRow } from "../wavescan/newEchoes";
import { newSince } from "./newSince";
import { readBeforeImport, sinceImport } from "./useNewSince";

type Line = [string, number];
const echo = (echoId: string, lines: Line[], over: Record<string, unknown> = {}): EchoRow =>
  ({ echoId, echo: "Sigillum", echoSet: "TrailblazingStar", type: 4, rank: 5, stat: "CritRate", ...Object.fromEntries(lines.flatMap(([t, v], i) => [[`echoSubStatsType${i + 1}`, t], [`echoSubStatsValue${i + 1}`, v]])), ...over }) as EchoRow;
const FIVE: Line[] = [["CritDMG", 21], ["CritRate", 10.5], ["ATK", 11.6], ["EnergyRegen", 12.4], ["HP", 8.6]];
/** n unlike echoes: each has a figure of its own */
const many = (n: number, prefix = "k"): EchoRow[] => Array.from({ length: n }, (_, i) => echo(`${prefix}${i}`, [["ATK_FLAT", 1000 + i], ...FIVE.slice(1)], { echo: "Corrosaurus" }));
const read = (now: EchoRow[], then: EchoRow[]): { ids: string[]; levelled: number } | null => {
  const r = newSince(now, then);
  return r && { ids: [...r.ids], levelled: r.levelled };
};

describe("newSince", () => {
  it("lists what was not there; an import that gives every echo a new id changes nothing", () => {
    expect(read([...many(10, "again"), echo("n", FIVE)], many(10))).toEqual({ ids: ["n"], levelled: 0 });
    expect(read(many(10, "again"), many(10))).toBeNull();
  });
  it("an echo levelled since is not new, under its own id or a new one, whatever slot its lines are in", () => {
    const then = [...many(10), echo("a", FIVE.slice(0, 2)), echo("b", [], { echoSet: "MoonlitClouds" })];
    const now = [...many(10), echo("a", FIVE), echo("other", FIVE.slice(0, 1), { echoSet: "MoonlitClouds" }), echo("n", FIVE, { stat: "CritDMG" })];
    expect(read(now, then)).toEqual({ ids: ["n"], levelled: 2 });
    expect(read([...many(10), echo("c", [...FIVE].reverse())], [...many(10), echo("a", FIVE.slice(0, 2))])).toBeNull();
  });
  it("one old copy accounts for one echo: a second of the kind is new", () => {
    expect(read([...many(10), echo("x", FIVE), echo("y", [...FIVE.slice(0, 1), ["DEF", 9]])], [...many(10), echo("a", FIVE.slice(0, 1))])!.ids).toHaveLength(1);
  });
  it("the same roll on another main stat or set is another echo", () => {
    expect(read([...many(10), echo("x", FIVE, { stat: "ATK" })], [...many(10), echo("a", FIVE.slice(0, 2))])!.ids).toEqual(["x"]);
  });
  it("an echo stored under its Phantom skin is the same echo", () => {
    expect(read([...many(10), echo("s", FIVE, { echo: "PhantomSigillum" })], [...many(10), echo("a", FIVE)])).toBeNull();
  });
  it("no list for a first import, for most of it new, and for empty entries", () => {
    expect(newSince(many(5), [])).toBeNull();
    expect(newSince([...many(4), ...many(6, "z").map((e, i) => ({ ...e, echoSubStatsValue1: 1 + i }))], many(4))).toBeNull();
    expect(newSince([...many(5), { echoId: "blank", echo: null } as unknown as EchoRow], many(5))).toBeNull();
  });
});

describe("the inventory before the import", () => {
  let store: ReturnType<typeof memoryBackupStore>;
  let backups: ReturnType<typeof createBackups>;
  let at = Date.UTC(2026, 11, 8, 12);
  const keep = (reason: "before-import" | "daily", echoes: EchoRow[]) => {
    at += 60_000;
    return backups.take(reason, { meta: { version: String(CURRENT_DATA_VERSION), source: "wuthering-tools" }, data: { character: JSON.stringify({ characters: { Aemeath: { weapon: "x" } } }), inventory: JSON.stringify({ echoes }), teamRotations: null }, keys: {} } as never);
  };
  beforeEach(() => {
    setActivePinia(createPinia());
    store = memoryBackupStore();
    backups = createBackups({ store, channel: null, now: () => at } as never);
    (useInventoryStore() as any).echoes = [...many(10), echo("n", FIVE)]; // eslint-disable-line @typescript-eslint/no-explicit-any
  });

  it("is the newest one taken before an import, and says nothing while the feature is off", async () => {
    await keep("before-import", many(3));
    await keep("before-import", many(10));
    await keep("daily", [...many(10), echo("n", FIVE)]);
    await readBeforeImport(backups);
    expect(sinceImport.value).toBeNull();
    setBeta("newEchoes", true);
    expect([...sinceImport.value!.ids]).toEqual(["n"]);
    expect(new Date(sinceImport.value!.at).getTime()).toBeGreaterThan(Date.UTC(2026, 11, 8));
  });
  it("is read once per import", async () => {
    setBeta("newEchoes", true);
    await keep("before-import", many(10));
    let reads = 0;
    const counted = { list: backups.list, read: (id: string) => ((reads += 1), backups.read(id)) };
    await readBeforeImport(counted);
    await readBeforeImport(counted);
    expect(reads).toBe(1);
    await keep("before-import", [...many(10), echo("n", FIVE)]);
    await readBeforeImport(counted);
    expect(reads).toBe(2);
    expect(sinceImport.value).toBeNull();
  });
  it("without one there is nothing to compare with", async () => {
    setBeta("newEchoes", true);
    await keep("daily", many(10));
    await readBeforeImport(backups);
    expect(sinceImport.value).toBeNull();
  });
});
