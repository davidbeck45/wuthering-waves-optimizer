// Wuthering Tools+: whether this browser has an account for the Tier list and Roster value to speak of (a resonator with a
// weapon equipped, as everywhere). Without one their words must not say "your account" (batch 36, newcomer's small finds).
import { computed, type ComputedRef } from "vue";
import { useCharacterStore } from "../../stores/character";

export function useHasAccount(): ComputedRef<boolean> {
  const store = useCharacterStore();
  return computed(() => Object.values((store.characters ?? {}) as Record<string, { weapon?: unknown } | undefined>).some((c) => !!c?.weapon));
}
