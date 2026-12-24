// Wuthering Tools+ Echo Lab — the echo of "Tuning one now?" (tuneNow.ts), one for the page and the same in every tab: it is
// written on the player's presses only, and another tab's press is taken over as it comes.
import { ref } from "vue";
import type { SubstatKey } from "../substats/substatWeights";
import { followStorage } from "../storage/followStorage";
import { TUNE_NOW_KEY, readTuneNow, writeTuneNow, type EchoOnTheWay } from "./tuneNow";

const echo = ref<EchoOnTheWay>(readTuneNow(null));
/** the last press could not be written (a full or closed storage): what is stored is older than what is on screen */
let unwritten = false;

function load(): void {
  followStorage(TUNE_NOW_KEY, take);
  if (unwritten) return;
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(TUNE_NOW_KEY);
  } catch {
    // no storage: it lasts for this visit
  }
  take(raw);
}
function take(raw: string | null): void {
  echo.value = readTuneNow(raw);
  unwritten = false;
}

function change(next: Partial<EchoOnTheWay>): void {
  echo.value = { ...echo.value, ...next };
  try {
    localStorage.setItem(TUNE_NOW_KEY, writeTuneNow(echo.value));
    unwritten = false;
  } catch {
    unwritten = true;
    // no storage: it lasts for this visit
  }
}

export const useTuneNow = () => ({
  echo,
  load,
  choose: (characterId: string, slot: number): void => change({ characterId, slot }),
  /** `on`: the resonator and slot on screen. The first line ties the echo to them, chosen by hand or not: the card opens
   *  on the calculator's resonator, and another one opened there meanwhile would take the echo over */
  addLine: (key: SubstatKey, value: number, on: Pick<EchoOnTheWay, "slot"> & { characterId: string }): void => {
    const { lines } = echo.value;
    if (lines.length < 5 && !lines.some((l) => l.key === key)) change({ characterId: on.characterId, slot: on.slot, lines: [...lines, { key, value }] });
  },
  takeBack: (): void => change({ lines: echo.value.lines.slice(0, -1) }),
  startOver: (): void => change({ lines: [] }),
});
