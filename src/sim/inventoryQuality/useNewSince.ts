// Wuthering Tools+ (beta, "newEchoes"): "New since the last import" for the inventory's bar and Echo Lab's verdicts. The one
// place that asks whether the feature is on. The backup it compares with holds the whole account, so it is read only
// while one of the two is on the screen; once per import, and only its echoes are kept.
import { computed, onMounted, shallowRef, watch, type ComputedRef } from "vue";
import { useInventoryStore } from "../../stores/inventory";
import { getImportData, parseStorePayload } from "../../utils/settingsBackup";
import { backups, backupsChanged, type Backups } from "../backup/autoBackup";
import { isBetaOn } from "../beta/useBeta";
import type { EchoRow } from "../wavescan/newEchoes";
import { newSince, type NewSince } from "./newSince";

export interface SinceImport extends NewSince {
  /** when the import was made, ms since epoch */
  at: number;
}

const before = shallowRef<{ id: string; at: number; echoes: EchoRow[] } | null>(null);

/** Finds the newest backup taken before an import and keeps its echoes. */
export async function readBeforeImport(from: Pick<Backups, "list" | "read"> = backups): Promise<void> {
  const newest = (await from.list()).find((m) => m.reason === "before-import"); // newest first
  if (newest && newest.id === before.value?.id) return;
  const file = newest && (await from.read(newest.id));
  if (!file?.ok) {
    before.value = null;
    return;
  }
  // in today's shape: Ryan renames keys between versions, and an echo under its old name would read as new
  const { inventory, dataVersion } = getImportData(file.text, true);
  const { echoes } = (parseStorePayload(inventory, dataVersion) ?? {}) as { echoes?: EchoRow[] };
  before.value = { id: newest!.id, at: newest!.at, echoes: Array.isArray(echoes) ? echoes : [] };
}

const isOn = (): boolean => isBetaOn("newEchoes");

/** What the last import brought; null while the feature is off, and when there is nothing to list. */
export const sinceImport: ComputedRef<SinceImport | null> = computed(() => {
  if (!isOn() || !before.value) return null;
  const found = newSince((useInventoryStore() as unknown as { echoes: EchoRow[] }).echoes ?? [], before.value.echoes);
  return found && { ...found, at: before.value.at };
});

/** For a component that shows it: reads the backup while it is on the screen, again after another import. */
export function useNewSince(): ComputedRef<SinceImport | null> {
  const read = (): void => {
    // a browser that keeps no backups, or a damaged one: there is nothing to compare with
    if (isOn()) readBeforeImport().catch(() => (before.value = null));
  };
  onMounted(read);
  watch([isOn, backupsChanged], read);
  return sinceImport;
}
