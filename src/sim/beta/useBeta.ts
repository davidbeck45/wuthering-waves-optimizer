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

export function isBetaOn(id: BetaId): boolean {
  return !betaPaused.value && isLabEnabled(useSettingsStore(), betaKey(id));
}

export function useBeta(id: BetaId): ComputedRef<boolean> {
  return computed(() => isBetaOn(id));
}

export function setBeta(id: BetaId, isEnabled: boolean): void {
  useSettingsStore().upsertLab({ [betaKey(id)]: { isEnabled } });
}
