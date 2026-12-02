// Wuthering Tools+ Echo Lab — the Re-roll advisor's spare echoes (2026-12-01, David: "for the rerolling I want it to include
// the echos not equipped as well. Where you can filter by sonata set"): the echoes nobody wears, judged on the resonator
// the tab shows, the pure half. Which spares a Transducer can go on, the sonata chips over them, and the order their
// answers read in. No engine imports (types only), so the page chunk stays light.
import type { EchoVerdict, LabCharacterSummary } from "./bestOwner";
import type { LockPlan } from "./rerollAdvice";
import type { SpareForAnswer } from "./spareRun";
import type { SpareRerollResult } from "./spareTransducers";
import { BETTER_AS_IS, costsUnknownEr } from "./spareView";

export type RerollSpareSkip = "held" | "unfinished" | "noCost" | "noFit";

export interface RerollSparePool {
  /** spares this resonator could take, the best ones as they are first (their best exact gain anywhere), then by id */
  candidates: EchoVerdict[];
  /** why the other unworn echoes are not (an echo counts once, under the first reason that holds) */
  skipped: Record<RerollSpareSkip, number>;
}

const wornNow = (e: Pick<EchoVerdict, "wornBy">): boolean => e.wornBy.some((w) => !w.stale && !w.build);

/**
 * Whether one of the resonator's slots takes the echo by the game's rules, as the engine's `slotChecks` reads them
 * before the swap rules: the same cost; the main-echo slot (0) only another copy of the main echo; a species once per
 * build. (Without this, nearly every 4-cost spare was listed, cost a job and came back "no slot": 4 costs fit the
 * main-echo slot only.)
 */
export function fitsASlot(e: Pick<EchoVerdict, "cost" | "echo">, character: Pick<LabCharacterSummary, "slots">): boolean {
  const slots = character.slots;
  return slots.some((s, i) => {
    if (!s || s.cost !== e.cost) return false;
    if (i === 0 && s.echo !== (e.echo ?? null)) return false;
    return !(e.echo && slots.some((o, j) => j !== i && o?.echo === e.echo));
  });
}

/**
 * The spares a Transducer can go on for this resonator: worn by nobody now, not held by a saved build (spoken for), a
 * 5-star echo with five lines (the game re-rolls only those), of a cost one of the resonator's slots takes, in a slot
 * the game's rules let it take (`fitsASlot`). Whether the swap rules close that slot (a set bonus it would break, the
 * Energy Regen or Healing Bonus it would cost) is the engine's to say (`spareRerollFor`).
 */
export function rerollSparePool(echoes: readonly EchoVerdict[], character: Pick<LabCharacterSummary, "slots">): RerollSparePool {
  const costs = new Set(character.slots.flatMap((s) => (s?.cost != null ? [s.cost] : [])));
  const skipped: Record<RerollSpareSkip, number> = { held: 0, unfinished: 0, noCost: 0, noFit: 0 };
  const candidates: EchoVerdict[] = [];
  for (const e of echoes) {
    if (wornNow(e)) continue;
    if (e.wornBy.some((w) => w.build)) skipped.held += 1;
    else if (e.rank !== 5 || e.lines < 5) skipped.unfinished += 1;
    else if (e.cost == null || !costs.has(e.cost)) skipped.noCost += 1;
    else if (!fitsASlot(e, character)) skipped.noFit += 1;
    else candidates.push(e);
  }
  candidates.sort((a, b) => (b.best?.gain ?? -Infinity) - (a.best?.gain ?? -Infinity) || a.echoId.localeCompare(b.echoId));
  return { candidates, skipped };
}

export interface SonataOption {
  set: string;
  /** spares of this set in the pool */
  count: number;
  /** pieces of it the resonator wears */
  worn: number;
}

/** The sonata chips: every set among the spares, those the resonator wears first (most pieces), then the most spares. */
export function sonataOptions(pool: readonly EchoVerdict[], character: Pick<LabCharacterSummary, "slots">): SonataOption[] {
  const worn = wornSets(character);
  const counts = new Map<string, number>();
  for (const e of pool) if (e.set) counts.set(e.set, (counts.get(e.set) ?? 0) + 1);
  return [...counts]
    .map(([set, count]) => ({ set, count, worn: worn.get(set) ?? 0 }))
    .sort((a, b) => b.worn - a.worn || b.count - a.count || a.set.localeCompare(b.set));
}

/** Pieces of each set the resonator wears. */
export function wornSets(character: Pick<LabCharacterSummary, "slots">): Map<string, number> {
  const out = new Map<string, number>();
  for (const s of character.slots) if (s?.set) out.set(s.set, (out.get(s.set) ?? 0) + 1);
  return out;
}

/** The chips on when the block opens: the set the resonator wears most pieces of, where it has spares (a 2 + 2 + 1 build
 *  opens on both twos). None at all (every spare shown) when no worn set has a spare. */
export function defaultSonatas(options: readonly SonataOption[]): string[] {
  const top = Math.max(0, ...options.map((o) => o.worn));
  return top > 0 ? options.filter((o) => o.worn === top).map((o) => o.set) : [];
}

/** The spares under the chips: an empty pick is every set. */
export const bySonata = (pool: readonly EchoVerdict[], sets: readonly string[]): EchoVerdict[] =>
  sets.length ? pool.filter((e) => e.set != null && sets.includes(e.set)) : [...pool];

/* ------------------------------------------------------------------------------------- answers */

export type RerollSpareKind = "equip" | "reroll" | "keep" | "erLoss" | "noSlot" | "error" | "pending";

export interface RerollSpareRow {
  echo: EchoVerdict;
  kind: RerollSpareKind;
  /** the engine's answer (a slot and the plans), when there is one */
  spare: SpareRerollResult | null;
  /** the plan the row headlines (a re-roll that pays), null otherwise */
  plan: LockPlan | null;
  /** what the plan adds a rotation per Transducer spent, in damage (equip: what equipping it as it is adds) */
  damage: number;
  error: string | null;
}

/**
 * Each spare with its answer, in the order the block lists them: the ones to equip as they are (`BETTER_AS_IS`, as
 * the Transducers tab's spares), then the ones a re-roll pays on, most damage per Transducer first, then those it does
 * not, the ones no plan can re-roll without taking Energy Regen the app knows no need for (`costsUnknownEr`: the
 * Transducers tab leaves them out of its rows and names them; their plans keep no Energy Regen, so none is shown), the
 * ones with no slot, errors, and the ones not read yet in the pool's order. `planOf` is the tab's `worthwhilePlan` (a
 * plan that gains at least 0.05 %).
 */
export function rerollSpareRows(
  pool: readonly EchoVerdict[],
  answerOf: (echoId: string) => SpareForAnswer | null,
  planOf: (spare: SpareRerollResult) => LockPlan | null,
): RerollSpareRow[] {
  const rows = pool.map((echo, i): RerollSpareRow & { i: number } => {
    const a = answerOf(echo.echoId);
    const none = { echo, spare: null, plan: null, damage: 0, error: null, i };
    if (!a) return { ...none, kind: "pending" };
    if ("error" in a) return { ...none, kind: "error", error: a.error };
    if ("noSlot" in a) return { ...none, kind: "noSlot" };
    if (a.asIs >= BETTER_AS_IS) return { ...none, kind: "equip", spare: a, damage: a.asIs * a.advice.base };
    if (costsUnknownEr(a)) return { ...none, kind: "erLoss", spare: a };
    const plan = planOf(a);
    if (!plan) return { ...none, kind: "keep", spare: a };
    return { ...none, kind: "reroll", spare: a, plan, damage: (plan.expectedGain * a.advice.base) / Math.max(1, plan.cost) };
  });
  const order: Record<RerollSpareKind, number> = { equip: 0, reroll: 1, keep: 2, erLoss: 3, noSlot: 4, error: 5, pending: 6 };
  return rows
    .sort((a, b) => order[a.kind] - order[b.kind] || b.damage - a.damage || a.i - b.i)
    .map(({ i: _i, ...row }) => row);
}
