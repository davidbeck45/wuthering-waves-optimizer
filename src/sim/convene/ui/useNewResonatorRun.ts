// Wuthering Tools+ — the run behind "Check <name> on my account" and "Compare them" (batch 36): the weapon page's
// selector asks wuwa_calc what one copy of each resonator would add. Only when asked: a few hundred team runs in the
// app's one solver worker, a few seconds on a phone. Nothing is stored: the solves stay in the selector's session
// memory (selectorRiley.ts), so the second press on either button is instant.
import { onBeforeUnmount, ref, toRaw } from "vue";
import { useCharacterStore } from "../../../stores/character";
import { useInventoryStore } from "../../../stores/inventory";
import { useTeamRotationsStore } from "../../../stores/teamRotations";
import { useRileyAccount } from "../../engine/useRileyAccount";
import type { ResonatorPickRow } from "../../weaponValue/selector";

const plain = <T,>(value: T): T => JSON.parse(JSON.stringify(toRaw(value ?? null)));

export function useNewResonatorRun() {
  const characterStore = useCharacterStore();
  const inventoryStore = useInventoryStore();
  const teamStore = useTeamRotationsStore();
  const rileyAccount = useRileyAccount();

  const running = ref(false);
  const progress = ref({ done: 0, total: 0 });
  /** why the last run failed, null otherwise */
  const failed = ref<string | null>(null);
  let controller: AbortController | null = null;

  /** the selector's rows in its rank order; null when the run was stopped or failed */
  async function run(items: readonly string[]): Promise<ResonatorPickRow[] | null> {
    if (running.value) return null;
    controller = new AbortController();
    const signal = controller.signal;
    running.value = true;
    failed.value = null;
    progress.value = { done: 0, total: 0 };
    try {
      // loaded on the press: the selector pulls in the roster ranking, which the Convene page does not need to open
      const [{ rankResonatorPool }, { browserSelectorRiley }] = await Promise.all([import("../../weaponValue/selector"), import("../../weaponValue/selectorRiley")]);
      const riley = await browserSelectorRiley(toRaw(rileyAccount.value), signal);
      const rows = await rankResonatorPool(
        {
          items,
          characters: plain(characterStore.characters) ?? {},
          echoes: plain(inventoryStore.echoes) ?? [],
          teams: plain(teamStore.teams) ?? [],
          // no roster ranking: that side scores the next copy of a resonator the account owns, which these are not
          ranking: null,
        },
        riley,
        { signal, onProgress: (p) => (progress.value = { done: p.done, total: p.total }) },
      );
      if (signal.aborted) return null;
      if (!rows.length) throw new Error("no answer came back");
      return rows;
    } catch (err) {
      if (!signal.aborted) failed.value = err instanceof Error ? err.message : String(err);
      return null;
    } finally {
      if (controller?.signal === signal) {
        controller = null;
        running.value = false;
      }
    }
  }

  function cancel(): void {
    controller?.abort();
    controller = null;
    running.value = false;
  }
  onBeforeUnmount(cancel);

  return { running, progress, failed, run, cancel };
}
