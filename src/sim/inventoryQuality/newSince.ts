// Wuthering Tools+ (beta, "newEchoes"): which echoes an account import brought. Pure. The inventory as it was is in the
// backup every import takes first (useNewSince.ts reads it); the comparison is the one "Add only new echoes" makes, so
// an echo stored under its Phantom skin or with its substats in another order is not new.
import { planNewEchoes, skinBaseOf, type EchoRow } from "../wavescan/newEchoes";

export interface NewSince {
  /** ids of echoes that were not there before */
  ids: ReadonlySet<string>;
  /** echoes that were there and have more substats now: not new, counted for the line that says so */
  levelled: number;
}

const LINES = [1, 2, 3, 4, 5] as const;
const field = (e: EchoRow, name: string): string => String((e as Record<string, unknown>)[name] ?? "");
const linesOf = (e: EchoRow): string[] => LINES.map((i) => [field(e, `echoSubStatsType${i}`), field(e, `echoSubStatsValue${i}`)]).filter(([type]) => type).map(([type, value]) => `${type}=${value}`);
const kindOf = (e: EchoRow): string => [skinBaseOf(field(e, "echo")), field(e, "echoSet"), field(e, "type"), field(e, "stat")].join(":");

/** Is `now` the echo `then` was, levelled since? The same entry, or the same kind of echo with every old line still on it. */
function isLevelled(now: EchoRow, then: EchoRow): boolean {
  if (now.echoId === then.echoId) return true;
  if (kindOf(now) !== kindOf(then)) return false;
  const lines = linesOf(now);
  return linesOf(then).every((l) => lines.includes(l));
}

/** Null when there is nothing worth a list: no inventory before, nothing new, or most of it new (another account, or
 *  the first real import), where "new" would say no more than the inventory does. */
export function newSince(now: readonly EchoRow[], then: readonly EchoRow[]): NewSince | null {
  const has = (e: EchoRow): boolean => !!e?.echo;
  const mine = now.filter(has);
  const before = then.filter(has);
  if (!before.length) return null;
  const plan = planNewEchoes(mine, before);
  const gone = [...plan.notInScan];
  const ids = new Set<string>();
  let levelled = 0;
  for (const echo of plan.toAdd) {
    // the closest old copy: the one with the most lines
    const at = gone.reduce((best, old, i) => (isLevelled(echo, old) && (best < 0 || linesOf(old).length > linesOf(gone[best]!).length) ? i : best), -1);
    if (at < 0) ids.add(echo.echoId);
    else {
      gone.splice(at, 1);
      levelled += 1;
    }
  }
  if (!ids.size || ids.size > mine.length / 2) return null;
  return { ids, levelled };
}
