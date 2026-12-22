// Wuthering Tools+ — the warning over a headline damage that counts no weapon, because the weapon's file has not arrived
// (batch 31; heroSettling.ts says when). It speaks of the figure on screen, so it goes with it: another resonator, the
// weapon in after all, or another page. Left to its fifteen seconds it stood over the next resonator, who had no weapon.
import { getCurrentInstance, onBeforeUnmount, watch, type Ref } from "vue";
import { useToast } from "../../composables/useToast";

export const WITHOUT_WEAPON = "This damage is without the weapon: its data has not loaded. If it stays like this, reload the page.";

/** Returns what shows the warning. */
export function useWeaponWarning(character: Ref<string>, weaponIn: Ref<boolean>): () => void {
  const { toasts, showToast, dismissToast } = useToast();
  const takeDown = (): void => toasts.value.filter((t) => t.message === WITHOUT_WEAPON).forEach((t) => dismissToast(t.id));
  watch([character, weaponIn], takeDown);
  if (getCurrentInstance()) onBeforeUnmount(takeDown);
  return () => void showToast(WITHOUT_WEAPON, "warning", 15000);
}
