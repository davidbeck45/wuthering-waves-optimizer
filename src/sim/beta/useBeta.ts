// Wuthering Tools+: is a beta feature on? (betaFeatures.ts; the switches: PlusBetaLabs.vue.)
//
// Ask at ONE place per feature, where its component is mounted or its work is started, never in ten files: that keeps
// "turn it off and it stops" true, and it is one line to delete when the feature is for everyone.
//
// `/?beta=off` on any address turns every beta feature off for the visit (until the next full load), whatever the
// switches say: the way out when one of them keeps a page from opening.
import { computed, ref, type ComputedRef } from "vue";
import { useSettingsStore } from "../../stores/settings";
import { isLabEnabled } from "../../utils/labs";
import { persistStorage, withoutPersisting } from "../storage/persistGuard";
import { BETA_FEATURES, betaKey, type BetaId } from "./betaFeatures";

/** Read off the address the page was LOADED with: this file comes with the first page that needs it, and by then a click or
 *  two on the site's own links have taken the query off the address bar. */
export function asksForOff(): boolean {
  if (typeof location === "undefined") return false;
  const loaded = typeof performance === "undefined" ? undefined : performance.getEntriesByType?.("navigation")[0]?.name;
  return new URL(loaded || location.href, location.href).searchParams.get("beta") === "off";
}

/** every beta feature is off for this visit, by the address */
export const betaPaused = ref(asksForOff());

/** Takes the beta switches over from what another tab stored, without a write. The settings are written whole, so a tab that
 *  kept its own copy would turn a switch back on with the next thing it stores. A tab that is older than a switch (open since
 *  before a deploy) stores the settings without it. That says nothing about it: what is on here stays on, and is put
 *  back into what that tab stored. */
function takeOver(raw: string | null): void {
  if (!raw) return;
  let stored: { labs?: Record<string, unknown> | null } | null = null;
  try {
    stored = JSON.parse(raw);
  } catch {
    return;
  }
  if (!stored || typeof stored !== "object") return;
  const now = stored;
  const settings = useSettingsStore();
  const keys = BETA_FEATURES.map((f) => betaKey(f.id));
  const named = (k: string): boolean => now.labs?.[k] !== undefined;
  const moved = keys.filter((k) => named(k) && isLabEnabled(now, k) !== isLabEnabled(settings, k));
  if (moved.length) {
    const labs = Object.fromEntries(moved.map((k) => [k, { isEnabled: isLabEnabled(now, k) }]));
    withoutPersisting(() => settings.$patch((state: { labs?: object }) => void (state.labs = { ...state.labs, ...labs })));
  }
  const dropped = keys.filter((k) => !named(k) && isLabEnabled(settings, k));
  if (!dropped.length) return;
  try {
    persistStorage.setItem("settings", JSON.stringify({ ...now, labs: { ...now.labs, ...Object.fromEntries(dropped.map((k) => [k, { isEnabled: true }])) } }));
  } catch {
    // a full browser: they stay on for this visit
  }
}
if (typeof window !== "undefined") window.addEventListener("storage", (e) => e.key === "settings" && takeOver(e.newValue));

export function isBetaOn(id: BetaId): boolean {
  return !betaPaused.value && isLabEnabled(useSettingsStore(), betaKey(id));
}

export function useBeta(id: BetaId): ComputedRef<boolean> {
  return computed(() => isBetaOn(id));
}

/** Is it still on in what the browser holds? A feature that writes by itself asks this right before it writes: turned off in
 *  another tab, it is off here too, also when this tab has not heard of it yet. */
export function isBetaStillOn(id: BetaId): boolean {
  if (!isBetaOn(id)) return false;
  try {
    takeOver(localStorage.getItem("settings"));
  } catch {
    // nothing to read: this tab's own switch counts
  }
  return isBetaOn(id);
}

export function setBeta(id: BetaId, isEnabled: boolean): void {
  useSettingsStore().upsertLab({ [betaKey(id)]: { isEnabled } });
}
