// Wuthering Tools+ Echo Lab — the Transducer re-roll advice kept across visits (batch 8). Each equipped echo's advice
// is saved in this browser's saved results (persist/savedResults.ts, cache `echoLabReroll`) and handed back without a
// worker job when the same question is asked again: the same app build (the store's own build id), the same echo in the
// same slot of the same resonator as the engine reads them, and the same options the job was sent with.
//
// What one advice reads (rerollAdvice.ts → core.ts `prepareCharacter` / `scoreBuild` → the calculator's
// `buildCharacterCalculationContext` and `calcCharacterRotationDamage`): the resonator's own record (`characters[id]`:
// weapon, talents, sequence, buffs, the team-buff panel, their saved rotations, their echo slots) and the inventory
// records their slot pointers name (`resolveCharacterEchoes`), on top of the game data the app build carries. Every
// `context.global.characters` read in src/calculator is keyed by the scored character, and the ER floor
// (energyHave.ts `menuEnergyRegen`) reads the same record and echoes. Another resonator, a spare echo, the `equipped`
// map and the saved teams do not enter it; the teams reach it only through the ER need, which is in the options. So a
// saved advice is keyed by that resonator's own fingerprint (`rerollCharacterFingerprint`), and an edit elsewhere on the
// account keeps it (rerollSaved.test.ts shows each case on the public fixture).
//
// A saved copy keeps the whole advice (`slimAdvice`; it once kept of `allPlans` only the crit-keeping plan, and the
// re-roll log's sheet reads the others). Pure: no Vue, no stores, no engine.
import { scoredCharacters, hashText, stableKey } from "./fingerprint";
import type { RerollAdviceResult, RerollOptions } from "./rerollAdvice";

/** the saved-results cache name (Settings › Saved results lists it as "Echo Lab re-roll advice") */
export const REROLL_SAVED_CACHE = "echoLabReroll";
/** bump when the saved advice's shape or its figures change. 2 (2026-11-28): `allPlans` is kept whole (a copy saved
 *  as 1 holds only the crit-keeping plan, and the re-roll log's sheet reads the others). 3 (2026-12-24): the assumptions say what
 *  Kuro publishes about the odds */
export const REROLL_SAVED_SCHEMA = 3;

/** The part of an account one resonator's re-roll advice reads: their own record as a fingerprint sees it (without the
 *  optimizer panel, `scoredCharacters`), and for each of their five slots the inventory record the slot's pointer names
 *  (null when the pointer names none, and the slot's inline data stands). */
export function rerollInputsOf(account: { characters?: unknown; echoes?: unknown }, characterId: string): unknown {
  const characters = (account.characters ?? {}) as Record<string, any>;
  const own = characters[characterId] ?? null;
  const record = own ? (scoredCharacters({ [characterId]: own }) as Record<string, unknown>)[characterId] : null;
  const echoes = Array.isArray(account.echoes) ? (account.echoes as any[]) : [];
  // as resolveCharacterEchoes reads them: by id, the last of a repeated id wins
  const byId = new Map<unknown, unknown>(echoes.filter((e) => e && typeof e === "object").map((e) => [e.echoId, e]));
  const slots = (own?.echoes ?? {}) as Record<string, any>;
  const worn: unknown[] = [];
  for (let i = 0; i < 5; i++) {
    const id = slots?.[i]?.echoId ?? null;
    worn.push(id ? (byId.get(id) ?? null) : null);
  }
  return [record, worn];
}

/** One resonator's fingerprint for their re-roll advice: a hash of `rerollInputsOf`. */
export function rerollCharacterFingerprint(account: { characters?: unknown; echoes?: unknown }, characterId: string): string {
  const text = JSON.stringify(rerollInputsOf(account, characterId));
  return `${hashText(text)}-${text.length.toString(36)}`;
}

/** The saved copy's key: the resonator's fingerprint, the resonator, the slot and the job's options exactly as sent. */
export function rerollSavedKey(account: { characters?: unknown; echoes?: unknown }, characterId: string, slot: number, options: RerollOptions): string {
  return `${rerollCharacterFingerprint(account, characterId)}|${characterId}|${slot}|${stableKey(options ?? {})}`;
}

/** What a saved advice keeps: all of it, `allPlans` included. Until the 2026-11-28 second check this kept of `allPlans`
 *  only the plan that keeps exactly the echo's crit lines; but the re-roll log's sheet (rerollLogStore.ts `adviceFor`)
 *  reads `allPlans` for "the advice of the time", the plan for exactly the lines the player kept, so after a reload a
 *  logged try lost it for 30 of the 31 ways to lock. The 31 plans are scalars (about 8 KB of a record). */
export function slimAdvice(advice: RerollAdviceResult): RerollAdviceResult {
  return { ...advice, allPlans: Array.isArray(advice.allPlans) ? [...advice.allPlans] : [] };
}

/** The record kept in the store. */
export interface SavedReroll {
  v: number;
  /** `rerollSavedKey`, repeated so a record is checked against the question it answers */
  key: string;
  advice: RerollAdviceResult;
}

const isNum = (v: unknown): boolean => typeof v === "number" && Number.isFinite(v);

/** A record a page may read: its own schema, an advice with the fields every reader uses. Anything else (a torn or
 *  hand-edited record) reads as a miss, and the echo is read again. */
export function isSavedReroll(value: unknown): boolean {
  const s = value as SavedReroll | null;
  if (!s || typeof s !== "object" || s.v !== REROLL_SAVED_SCHEMA || typeof s.key !== "string") return false;
  const a = s.advice;
  if (!a || typeof a !== "object" || typeof a.characterId !== "string" || !isNum(a.slot) || !isNum(a.base)) return false;
  if (!Array.isArray(a.lines) || a.lines.length !== 5 || !a.lines.every((l) => l && typeof l.key === "string" && isNum(l.field) && isNum(l.worth))) return false;
  if (!Array.isArray(a.plans) || !a.plans.every((p) => p && Array.isArray(p.lockedFields) && Array.isArray(p.rerolledFields) && Array.isArray(p.bestOf) && isNum(p.expectedGain))) return false;
  if (!Array.isArray(a.allPlans) || !Array.isArray(a.assumptions)) return false;
  if (!a.allPlans.every((p) => p && Array.isArray(p.lockedFields) && isNum(p.pImprove) && isNum(p.expectedGain))) return false;
  if (a.recommended !== null && (typeof a.recommended !== "object" || !Array.isArray(a.recommended.lockedFields))) return false;
  return true;
}

/** The store's fingerprint for a key (the store keys records `${cache}|${fingerprint}`): a short hash, so a record's
 *  name stays small; the full key sits in the record and is compared on every read. */
export const savedRerollId = (key: string): string => `${hashText(key)}-${hashText(key, 7)}`;
