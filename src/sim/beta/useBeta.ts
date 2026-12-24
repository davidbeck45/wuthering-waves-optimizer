// Wuthering Tools+: is a beta feature on? (betaFeatures.ts; the switches: PlusBetaLabs.vue.)
//
// Ask at ONE place per feature, where its component is mounted or its work is started, never in ten files: that keeps
// "turn it off and the site is as it was" true, and it is one line to delete when the feature is for everyone.
//
// `/?beta=off` on any address turns every beta feature off for the visit (until the next full load), whatever the
// switches say: the way out when one of them keeps a page from opening.
import { computed, ref, type ComputedRef } from "vue";
import { useSettingsStore } from "../../stores/settings";
import { isLabEnabled } from "../../utils/labs";
import { betaKey, type BetaId } from "./betaFeatures";

const asksForOff = (): boolean => typeof location !== "undefined" && new URLSearchParams(location.search).get("beta") === "off";

/** every beta feature is off for this visit, by the address */
export const betaPaused = ref(asksForOff());

/** turned off in another tab, found out right before a write (`isBetaStillOn`) */
const offElsewhere = ref<ReadonlySet<string>>(new Set());

export function isBetaOn(id: BetaId): boolean {
  return !betaPaused.value && !offElsewhere.value.has(id) && isLabEnabled(useSettingsStore(), betaKey(id));
}

export function useBeta(id: BetaId): ComputedRef<boolean> {
  return computed(() => isBetaOn(id));
}

/** Is it still on in what the browser holds? The settings of two tabs do not follow each other, so a feature that writes by
 *  itself asks this right before it writes: turned off in another tab, it is off here too, until this tab turns it on. */
export function isBetaStillOn(id: BetaId): boolean {
  if (!isBetaOn(id)) return false;
  try {
    const raw = localStorage.getItem("settings");
    if (!raw || isLabEnabled(JSON.parse(raw), betaKey(id))) return true;
  } catch {
    return true; // nothing to read: this tab's own switch counts
  }
  offElsewhere.value = new Set([...offElsewhere.value, id]);
  return false;
}

export function setBeta(id: BetaId, isEnabled: boolean): void {
  offElsewhere.value = new Set([...offElsewhere.value].filter((x) => x !== id));
  useSettingsStore().upsertLab({ [betaKey(id)]: { isEnabled } });
}
