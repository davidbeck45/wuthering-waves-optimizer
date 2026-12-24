// Wuthering Tools+ Echo Lab — "Tuning one now?": the echo in the player's hands, line by line as it opens in the game, and
// what the rule (stopRule.ts) says about the next line. The echo on its way is kept in this browser, so a reload, a phone
// that threw the tab away or a second tab finds it again. Pure (no Vue, no engine): a press answers at once.
import { SUBSTAT_KEYS, type SubstatKey } from "../substats/substatWeights";
import type { TuneSlotResult } from "./tuneSlot";
import { lineFactor } from "./lineModel";
import { GO_ON_SHARE, MAX_LINES, goOn, neededChance, slotGoal, stateOf, winChance } from "./stopRule";
import { tierOdds, type NewLine } from "./rolls";

/** localStorage: the echo being tuned (the player's own input) */
export const TUNE_NOW_KEY = "wtplus:echoLab:tuneNow";

/** the rule's four shares, in words */
export const GO_ON_TEXT = `${GO_ON_SHARE.slice(1).map((s) => `${Math.round(s * 100)}%`).join(", ").replace(/, ([^,]+)$/, " and $1")} (after +5, +10, +15 and +20)`;

export interface EchoOnTheWay {
  /** whose echo it is to replace; null: not chosen yet */
  characterId: string | null;
  slot: number;
  lines: NewLine[];
}

export const NOTHING_ON_THE_WAY: Readonly<EchoOnTheWay> = Object.freeze({ characterId: null, slot: 0, lines: [] });

/** What this browser holds, read back with care: only lines the game can roll, each stat once, five at most. */
export function readTuneNow(raw: string | null): EchoOnTheWay {
  try {
    const saved = JSON.parse(raw ?? "null");
    if (!saved || typeof saved !== "object") return { ...NOTHING_ON_THE_WAY, lines: [] };
    const lines: NewLine[] = [];
    for (const line of Array.isArray(saved.lines) ? saved.lines : []) {
      const key = line?.key as SubstatKey;
      if (lines.length === MAX_LINES || !SUBSTAT_KEYS.includes(key) || lines.some((l) => l.key === key) || !tierOdds(key).values.includes(line.value)) continue;
      lines.push({ key, value: line.value });
    }
    const slot = Number.isInteger(saved.slot) && saved.slot >= 0 && saved.slot < 5 ? saved.slot : 0;
    return { characterId: typeof saved.characterId === "string" ? saved.characterId : null, slot, lines };
  } catch {
    return { ...NOTHING_ON_THE_WAY, lines: [] };
  }
}

export const writeTuneNow = (echo: EchoOnTheWay): string => JSON.stringify({ v: 1, characterId: echo.characterId, slot: echo.slot, lines: echo.lines });

/** A chance with as many places as it needs to be told from another: 24 %, 2.1 %, 0.13 %. */
export function oddsText(p: number): string {
  if (p <= 0) return "0%";
  if (p >= 1) return "100%";
  if (p < 0.0001) return "under 0.01%";
  if (p > 0.99) return "over 99%";
  return `${(p * 100).toFixed(p < 0.01 ? 2 : p < 0.1 ? 1 : 0)}%`;
}

export interface TuneAnswer {
  /** no line yet; the next line is worth it; it is not; +25 and better; no new echo of this kind can win here */
  kind: "start" | "go" | "feed" | "equip" | "never";
  headline: string;
  why: string;
  /** the chance this echo ends up better than the one worn, and a brand-new one's */
  pBeat: number;
  pNew: number;
}

/** under this a new echo wins less than once in a hundred: the card does not send the player to spend Tuners on it */
const HOPELESS = 0.01;

const changeText = (change: number): string => `${Math.abs(change * 100).toFixed(Math.abs(change) < 0.0095 ? 2 : 1)}%`;

export function tuneAnswer(slot: TuneSlotResult, lines: readonly NewLine[]): TuneAnswer {
  const goal = slotGoal(slot.model, slot.base);
  const pNew = slot.pNew;
  const pBeat = winChance(goal, stateOf(goal, lines));
  const level = lines.length * 5;
  const said = { pBeat, pNew };
  if (lines.length === MAX_LINES) {
    const change = (slot.model.ctx * lineFactor(slot.model, lines)) / slot.base - 1;
    if (pBeat === 1) return { ...said, kind: "equip", headline: "Equip it", why: `${changeText(change)} more damage than with the one worn.` };
    return { ...said, kind: "feed", headline: "Feed it", why: Math.abs(change) < 5e-5 ? "It does no more than the one worn." : `${changeText(change)} less damage than with the one worn.` };
  }
  if (pNew === 0 && pBeat === 0) return { ...said, kind: "never", headline: "Keep the one worn", why: "No new echo of this kind can beat it, whatever it rolls." };
  if (!lines.length) return { ...said, kind: "start", headline: pNew < HOPELESS ? "Hardly worth starting" : "Tune the first line", why: `A new echo's chance to beat the one worn is ${oddsText(pNew)}.` };
  if (pBeat === 1) return { ...said, kind: "go", headline: "Go on", why: "It already beats the one worn. The next lines can only add." };
  if (pBeat === 0) return { ...said, kind: "feed", headline: "Feed it", why: "It can no longer beat the one worn, whatever comes." };
  const why = `Its chance to beat the one worn is ${oddsText(pBeat)}, a new echo's is ${oddsText(pNew)}.`;
  return goOn(pBeat, pNew, lines.length)
    ? { ...said, kind: "go", headline: "Go on", why }
    : { ...said, kind: "feed", headline: "Feed it", why: `${why} At +${level} an echo needs ${oddsText(neededChance(pNew, lines.length))}.` };
}
