// Wuthering Tools+ — the Pull advisor's answer, kept (batch 21, ideas-03). The advisor scores every featured 5★ on the
// running banners on the player's own builds; that takes seconds, so the answer is saved in this browser
// (persist/savedResults.ts: IndexedDB, stamped with the app build, which carries the wuwa_calc pin) and in module memory,
// the same pattern as account/investCache.ts. It is filed under one key made of everything the damage side reads: the
// roster ranking's fingerprint (myRankings/rankingCache.ts: every character, echo and team) and the ids of the banner
// targets. A changed build or a new banner is a different key, so an answer is never shown for other inputs.
//
// The cost side (pity, guarantee, budget) is cheap and is priced again on the Advisor tab from the inputs on screen; the
// saved copy also keeps the lines as last priced, with the pity and budget they were priced at, for the pages that only
// point at the answer (/today's Banners card): they show them as "from the Pull advisor", never re-price.
import { onSavedResultsCleared, savedResults, savedSlot, type SavedResults, type SavedSlot } from "../persist/savedResults";
import { rankingFingerprint } from "../myRankings/rankingCache";
import { fmtSignedPct } from "../display/format";
import { MAX_PULLS_SINCE_LAST_FIVE } from "../../convene/simulateConvene";
import type { AdviceDamage, AdviceRow, AdviceStatus, AdviceTarget, PoolPityInput } from "./advisor";
import type { ManualPity } from "./prefs";

/** bump when AdviceDamage's shape or the advisor's scoring changes */
export const ADVISOR_SAVED_VERSION = 1;

/** one target's answer as the other pages read it: no pmf, no ladder, just the headline */
export interface AdviceLine {
  targetId: string;
  bannerId: string;
  itemName: string;
  kind: "resonator" | "weapon";
  status: AdviceStatus;
  characterKey: string | null;
  characterName: string | null;
  /** "S2", "Lux & Umbra R5" */
  current: string | null;
  rank: number | null;
  /** the next copy's gain to the character's own damage (0.07 = +7 %) */
  gain: number | null;
  /** percentage points of damage per 1,000 Astrite, at `pricedAt` */
  perThousand: number | null;
}

export interface SavedAdvice {
  /** `adviceKey(…)`: what the damage was scored on */
  key: string;
  damage: AdviceDamage[];
  lines: AdviceLine[];
  /** the pity per pool and the budget the lines were priced at */
  pricedAt: { pity: Record<number, PoolPityInput>; budgetAstrite: number | null };
  /** when the damage was scored (a re-pricing saves again, and keeps this) */
  scoredAt: number;
}

const isSavedAdvice = (v: unknown): boolean => {
  const s = v as SavedAdvice | null;
  return typeof s?.key === "string" && Array.isArray(s.damage) && Array.isArray(s.lines) && typeof s.pricedAt === "object" && s.pricedAt !== null && typeof s.scoredAt === "number";
};

/** the slot in a saved-results store (the app's own by default; a test passes its own) */
export const adviceSlot = (results: SavedResults = savedResults): SavedSlot<SavedAdvice> => savedSlot<SavedAdvice>("pullAdvisor", ADVISOR_SAVED_VERSION, isSavedAdvice, results);
export const savedAdvice = adviceSlot();

export interface AdviceKeyInputs {
  characters: unknown;
  echoes: unknown;
  teams: unknown;
  targets: readonly Pick<AdviceTarget, "id">[];
}

/** One string that changes whenever anything the advisor's damage side reads changes: the account (the ranking
 *  fingerprint, with fixed options: the advisor reads neither) and the featured items on the running banners. */
export function adviceKey(inputs: AdviceKeyInputs): string {
  const fp = rankingFingerprint({ characters: inputs.characters, echoes: inputs.echoes, teams: inputs.teams, investment: true, autoTeamBuffs: false });
  const ids = inputs.targets.map((t) => t.id).sort();
  return `a${ADVISOR_SAVED_VERSION}|${fp}|${ids.join("~")}`;
}

/** the headline of every priced row, for the pages that point at the advisor */
export function adviceLines(rows: readonly AdviceRow[]): AdviceLine[] {
  return rows.map((r) => ({
    targetId: r.target.id,
    bannerId: r.target.bannerId,
    itemName: r.target.item.name,
    kind: r.target.kind,
    status: r.status,
    characterKey: r.characterKey,
    characterName: r.characterName,
    current: r.current,
    rank: r.rank,
    gain: r.status === "ok" && r.steps[0] ? r.steps[0].gain : null,
    perThousand: r.status === "ok" && r.steps[0] ? r.steps[0].perThousand : null,
  }));
}

let memory: { key: string; saved: SavedAdvice } | null = null;

/** this tab's copy first, then the browser's; null on a miss or for another key */
export async function readSavedAdvice(key: string, slot: SavedSlot<SavedAdvice> = savedAdvice): Promise<SavedAdvice | null> {
  if (memory?.key === key) return memory.saved;
  try {
    const hit = await slot.read(key);
    if (!hit || hit.value.key !== key) return null;
    memory = { key, saved: hit.value };
    return hit.value;
  } catch {
    return null;
  }
}

/** keep an answer (this tab and this browser); false when the browser refused it */
export function writeSavedAdvice(saved: SavedAdvice, slot: SavedSlot<SavedAdvice> = savedAdvice): Promise<boolean> {
  memory = { key: saved.key, saved };
  return slot.write(saved.key, saved).catch(() => false);
}

export function clearAdviceMemory(): void {
  memory = null;
}
// Settings › Clear saved results and Delete your data: this tab's copy goes too
onSavedResultsCleared(clearAdviceMemory);

// ── the pity an answer is priced at ──

/** The pity the advisor prices a pool at: what the player typed, else the imported history's, else 0 on a coin flip
 *  (capped at the last pull before the hard pity). The Advisor tab and the pages that read its saved lines use this one. */
export function poolPityNow(
  type: number,
  historyPools: readonly { poolType: number; pity5: number; guaranteed: boolean | null }[] | null | undefined,
  manualPity: Readonly<Record<string, ManualPity>>,
): PoolPityInput {
  const typed = manualPity[String(type)];
  const hist = historyPools?.find((p) => p.poolType === type) ?? null;
  const state: PoolPityInput = typed ?? (hist ? { pity: hist.pity5, guaranteed: hist.guaranteed === true } : { pity: 0, guaranteed: false });
  return { pity: Math.min(MAX_PULLS_SINCE_LAST_FIVE, state.pity), guaranteed: state.guaranteed };
}

/** The saved lines as a page that does not price may show them now: a line's "per 1,000 Astrite" was priced at the
 *  pity saved beside it, so it is dropped (never shown with the old pity's number) when that pool's pity or 50/50
 *  state is no longer the pity now. The gain does not depend on pity and stays. */
export function linesAtPityNow(
  saved: Pick<SavedAdvice, "lines" | "pricedAt">,
  targets: readonly Pick<AdviceTarget, "id" | "poolType">[],
  pityNow: (poolType: number) => PoolPityInput,
): AdviceLine[] {
  return saved.lines.map((line) => {
    if (line.perThousand == null) return line;
    const target = targets.find((t) => t.id === line.targetId);
    const priced = target ? saved.pricedAt.pity?.[target.poolType] : undefined;
    const now = target ? pityNow(target.poolType) : undefined;
    const same = !!priced && !!now && priced.pity === now.pity && priced.guaranteed === now.guaranteed;
    return same ? line : { ...line, perThousand: null };
  });
}

// ── the one line another page shows per featured item ──

/** "+7.0% to Xuanling's damage · 0.81% per 1,000 Astrite", "adds nothing: you have S6", "not set up in your calculator" */
export function adviceLineText(line: AdviceLine): string {
  switch (line.status) {
    case "ok": {
      const who = line.characterName ? `${line.characterName}'s damage` : "the resonator's damage";
      // under 0.05 %: what "+0.0%" means, in words (a support's own rotation; what it gives a team is not in it)
      if ((line.gain ?? 0) < 0.0005) return `adds no damage to ${line.characterName ? `${line.characterName}'s` : "the resonator's"} own rotation`;
      const per = line.perThousand != null ? ` · ${line.perThousand.toFixed(2)}% per 1,000 Astrite` : "";
      return `${fmtSignedPct(line.gain ?? 0)} to ${who}${per}`;
    }
    case "maxed":
      return line.kind === "weapon" ? `adds nothing: ${line.characterName ?? "its owner"} has it at R5` : "adds nothing: you have S6";
    case "not-set-up":
      return "not set up in your calculator";
    case "not-owned":
      return line.kind === "weapon" ? `you don't have ${line.characterName ?? "its owner"}` : `${line.itemName} isn't on your account`;
    case "no-owner":
      return "no resonator lists it as a signature";
    case "not-in-app":
      return "not in the calculator yet";
    default:
      return "couldn't be scored";
  }
}
