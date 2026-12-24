// Wuthering Tools+ Echo Lab — the echo of "Tuning one now?" (tuneNow.ts), one for the page and the same in every tab: it is
// written on the player's presses only, and another tab's press is taken over as it comes.
import { ref } from "vue";
import type { SubstatKey } from "../substats/substatWeights";
import { followStorage } from "../storage/followStorage";
import { TUNE_NOW_KEY, readTuneNow, writeTuneNow, type EchoOnTheWay } from "./tuneNow";

const echo = ref<EchoOnTheWay>(readTuneNow(null));

function load(): void {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(TUNE_NOW_KEY);
  } catch {
    // no storage: it lasts for this visit
  }
  echo.value = readTuneNow(raw);
  followStorage(TUNE_NOW_KEY, (text) => (echo.value = readTuneNow(text)));
}

function change(next: Partial<EchoOnTheWay>): void {
  echo.value = { ...echo.value, ...next };
  try {
    localStorage.setItem(TUNE_NOW_KEY, writeTuneNow(echo.value));
  } catch {
    // no storage: it lasts for this visit
  }
}

export const useTuneNow = () => ({
  echo,
  load,
  choose: (characterId: string, slot: number): void => change({ characterId, slot }),
  addLine: (key: SubstatKey, value: number): void => {
    const { lines } = echo.value;
    if (lines.length < 5 && !lines.some((l) => l.key === key)) change({ lines: [...lines, { key, value }] });
  },
  takeBack: (): void => change({ lines: echo.value.lines.slice(0, -1) }),
  startOver: (): void => change({ lines: [] }),
});
