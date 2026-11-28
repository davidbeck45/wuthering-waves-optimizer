// Wuthering Tools+ Echo Lab — the re-roll log on the page (batch 8, lane `reroll-log`): one reactive copy of the stored
// log the sheet and the "Your re-rolls" section share, kept in step with other tabs through the `storage` event, and
// the three things a player does to it: log a try (measured by the engine, and for a kept result on an inventory echo
// the echo's five lines written through the inventory store's own `patchEcho`), Undo that write, remove an entry.
import { computed, ref } from "vue";
import { useInventoryStore } from "../../stores/inventory";
import { SUB_FIELDS, typeField, valueField } from "./core";
import { getEchoLabClient } from "./echoLabClient";
import { REROLL_NO_REPEAT_ASSUMPTION, type LockPlan, type RerollAdviceResult } from "./rerollAdvice";
import { REROLL_LOG_KEY, costOfTry, entryId, newestFirst, readLog, withEntry, withUndone, withWritten, withoutEntry, writeLog, type LogLine, type RerollLog, type RerollLogEntry } from "./rerollLog";
import { useEchoLab } from "./useEchoLab";

const log = ref<RerollLog>(readLog());
let listening = false;
function listen(): void {
  if (listening || typeof window === "undefined") return;
  listening = true;
  window.addEventListener("storage", (e) => {
    if (e.key === REROLL_LOG_KEY || e.key === null) log.value = readLog();
  });
}

/** the five fields of an inventory echo as the store keeps them */
const linesPatch = (lines: readonly LogLine[]): Record<string, unknown> => {
  const patch: Record<string, unknown> = {};
  SUB_FIELDS.forEach((n) => {
    const l = lines.find((x) => x.field === n);
    patch[typeField(n)] = l?.key ?? null;
    patch[valueField(n)] = l?.value ?? null;
  });
  return patch;
};

const sameLines = (echo: Record<string, any> | undefined, lines: readonly LogLine[]): boolean =>
  Boolean(echo) && lines.every((l) => echo![typeField(l.field)] === l.key && Number(echo![valueField(l.field)]) === l.value);

/** The advice of the time for exactly these lines kept (every way to lock is in `allPlans`). */
export function adviceFor(advice: RerollAdviceResult, keptFields: readonly number[]): RerollLogEntry["advice"] {
  const want = [...keptFields].sort((a, b) => a - b).join(",");
  const plan = advice.allPlans.find((p) => [...p.lockedFields].sort((a, b) => a - b).join(",") === want);
  return plan ? { pImprove: plan.pImprove, expectedGain: plan.expectedGain, canRepeat: !advice.assumptions.includes(REROLL_NO_REPEAT_ASSUMPTION) } : null;
}

export interface LogTryInput {
  advice: RerollAdviceResult;
  keptFields: number[];
  after: LogLine[];
  result: "kept" | "discarded";
}

export interface LogTryOutcome {
  entry: RerollLogEntry;
  /** the browser refused to keep the log */
  notKept: boolean;
  /** the echo is inline data in the build: logged, not written */
  inline: boolean;
  /** a kept result on an inventory echo: `writeLines` puts the new lines on it (the sheet does it when it closes) */
  writable: boolean;
}

interface InventoryActions {
  echoes: any[];
  // eslint-disable-next-line no-unused-vars -- the parameters of a method signature
  patchEcho: (echoId: string, data: Record<string, unknown>) => void;
  // eslint-disable-next-line no-unused-vars -- the parameters of a method signature
  getEchoById: (echoId: string) => any;
}

export function useRerollLog() {
  listen();
  // read on use, not on mount: a page (or a mount test) without the stores still renders the button and the log
  const inventory = (): InventoryActions | null => {
    try {
      return useInventoryStore() as unknown as InventoryActions;
    } catch {
      return null;
    }
  };
  const lab = useEchoLab();
  const entries = computed(() => newestFirst(log.value.entries));

  const save = (next: RerollLog): boolean => {
    log.value = next;
    return writeLog(next);
  };

  /** Is the echo an inventory echo (its id names one), whose lines can be written? */
  const inInventory = (echoId: string | null): boolean => Boolean(echoId && inventory()?.getEchoById(echoId));

  async function logTry(input: LogTryInput): Promise<LogTryOutcome> {
    const { advice, keptFields, after, result } = input;
    const before: LogLine[] = advice.lines.map((l) => ({ field: l.field, key: l.key, value: l.value })).sort((a, b) => a.field - b.field);
    let measured: number | null;
    // the need the measure really counted (the label says so only then)
    let measuredErNeed: number | null = null;
    try {
      // scored on the account as it is now, before anything is written
      const { account } = lab.snapshot();
      // on the advice's own scale: with the Energy Regen need it was read on, damage × the Energy Regen factor
      const job = { kind: "rerollOutcome" as const, characterId: advice.characterId, slot: advice.slot, lines: after.map((l) => ({ key: l.key, value: l.value })), erNeed: advice.erNeed };
      const out = await getEchoLabClient().run(job, account);
      measured = out.change;
      measuredErNeed = out.erNeed ?? null;
    } catch {
      measured = null; // logged unmeasured; the entry says so
    }
    const inline = !inInventory(advice.echoId);
    const at = Date.now();
    const entry: RerollLogEntry = {
      id: entryId(at),
      at,
      characterId: advice.characterId,
      slot: advice.slot,
      echoId: advice.echoId,
      echo: advice.echo,
      before,
      keptFields: [...keptFields].sort((a, b) => a - b),
      after,
      result,
      cost: costOfTry(keptFields.length),
      advice: adviceFor(advice, keptFields),
      measured,
      ...(measured != null && measuredErNeed != null && measuredErNeed > 0 ? { erNeed: measuredErNeed } : {}),
      written: false,
    };
    const kept = save(withEntry(log.value, entry));
    return { entry, notKept: !kept, inline, writable: result === "kept" && !inline };
  }

  /** The account changed: the Echo Lab reads it again, as it does when the page opens (a changed account drops its result). */
  const readAgain = (): void => void lab.refresh().catch(() => undefined);

  /** Writes a logged kept result's new lines on the inventory echo, through the store's own `patchEcho`, when the echo
   *  still has the lines it had before the try. */
  function writeLines(id: string): "done" | "changed" | "gone" {
    const entry = log.value.entries.find((e) => e.id === id);
    if (!entry || entry.written || entry.undone || entry.result !== "kept" || !entry.echoId) return "gone";
    const store = inventory();
    const echo = store?.getEchoById(entry.echoId);
    if (!store || !echo) return "gone";
    if (!sameLines(echo, entry.before)) return "changed";
    store.patchEcho(entry.echoId, linesPatch(entry.after));
    save(withWritten(log.value, id));
    readAgain();
    return "done";
  }

  /** A kept result the player chose not to write: the echo keeps its lines, the entry says so. */
  function skipWrite(id: string): void {
    save(withUndone(log.value, id));
  }

  /** Puts the old lines back on the echo, when it still has the lines the try wrote. */
  function undo(id: string): "done" | "changed" | "gone" {
    const entry = log.value.entries.find((e) => e.id === id);
    if (!entry || !entry.written || entry.undone || !entry.echoId) return "gone";
    const store = inventory();
    const echo = store?.getEchoById(entry.echoId);
    if (!store || !echo) return "gone";
    if (!sameLines(echo, entry.after)) return "changed";
    store.patchEcho(entry.echoId, linesPatch(entry.before));
    save(withUndone(log.value, id));
    readAgain();
    return "done";
  }

  function remove(id: string): void {
    save(withoutEntry(log.value, id));
  }

  /** the lines the plan keeps, as fields */
  const keptOfPlan = (plan: LockPlan | null): number[] => (plan ? [...plan.lockedFields] : []);

  return { entries, logTry, writeLines, skipWrite, undo, remove, inInventory, keptOfPlan };
}
