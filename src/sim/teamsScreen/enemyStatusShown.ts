// Wuthering Tools+: a status set on a team's enemy is never hidden. Ryan's shared enemy panel (#775) shows only the
// statuses a teammate's kit names and puts the rest behind "Show more", uncounted. A team imported from wuwa_calc
// carries the stacks its run held (Xuanling + Suisui + Chisa: 13 Glacio Chafe, applied by none of their kit flags), so
// the panel read "1 active" while two were in the figure. Whatever is above 0 counts as relevant, and stays so while
// the team is open: a slider dragged to 0 must not vanish under the finger.
import { computed, ref, watch, type ComputedRef } from "vue";

const FIELDS = {
  spectroFrazzle: ["spectroFrazzleStacks"],
  aeroErosion: ["aeroErosionStacks"],
  fusionBurst: ["fusionBurstStacks"],
  electroFlare: ["electroFlareStacks", "electroRageStacks"], // the panel shows the two together
  glacioChafe: ["glacioChafeStacks"],
} as const;
type Status = keyof typeof FIELDS;
export type StatusRelevance = Partial<Record<Status, boolean>>;

export function statusesSet(enemy: Record<string, unknown> | null | undefined): Status[] {
  return (Object.keys(FIELDS) as Status[]).filter((s) => FIELDS[s].some((f) => Number(enemy?.[f]) > 0));
}

export function useEnemyStatusShown(
  teamId: () => unknown,
  enemy: () => Record<string, unknown> | null | undefined,
  kits: () => StatusRelevance,
): ComputedRef<StatusRelevance> {
  const seen = ref<Status[]>([]);
  watch(
    [teamId, () => statusesSet(enemy()).join()] as const,
    ([id], old) => {
      const kept = old && old[0] === id ? seen.value : [];
      seen.value = [...new Set([...kept, ...statusesSet(enemy())])];
    },
    { immediate: true },
  );
  return computed(() => ({ ...kits(), ...Object.fromEntries(seen.value.map((s) => [s, true])) }));
}
