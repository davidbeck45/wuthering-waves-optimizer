// Wuthering Tools+ — the saved teams as the team lists show them (TeamRow.vue; batch 36): one name, the main DPS first,
// one DPS figure, one order. Build my team listed them by the length of their action lists, the cue cards as they were
// saved. The figure is the energy check's kept measurement (useEnergyNeeds), or one run after the other while the list
// is on screen. The team last looked at stands first, then the strongest; the order is taken once every figure is in and
// kept for the tab, so rows do not change places under a finger.
import { computed, onBeforeUnmount, ref, watch, type ComputedRef } from "vue";
import { useCharacterStore } from "../../stores/character";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import { teamTitle } from "../display/teamName";
import { characterShortName } from "../display/names";
import { ownKeyOf, teamsForAccount } from "../buildTeam/teamForAccount";
import { memberIdOf } from "../energy/energyCheck";
import { useEnergyNeeds } from "../energy/useEnergyNeeds";
import { isLastTeam, lastTeam } from "./currentTeam";
import { twinNote } from "./teamRef";

export interface TeamRowEntry {
  id: string;
  /** the name as stored */
  name: string;
  title: string;
  note: string;
  chars: string[];
  main: string | null;
  /** null: not worked out (yet) */
  dps: number | null;
  /** nothing more will come: measured, or not one of wuwa_calc's teams */
  settled: boolean;
  last: boolean;
  /** the members not set up in the calculator, by name */
  unset: string[];
  team: SavedTeam;
}
export interface SavedTeam {
  id: string;
  name: string;
  characterIds: Array<string | null>;
  actions?: unknown[];
}

let keptOrder: string[] = [];

/** last looked at first, then by DPS; teams without a figure after those with one, as they were saved */
export function orderRows<T extends { id: string; dps: number | null; last: boolean }>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => Number(b.last) - Number(a.last) || (b.dps ?? -1) - (a.dps ?? -1));
}

/** the members with no weapon in the calculator, by name; a Rover counts in either form, as on Energy check */
export const unsetOf = (chars: readonly string[], characters: Record<string, { weapon?: string } | undefined> | undefined): string[] =>
  chars.filter((c) => !characters?.[ownKeyOf(c, characters)]?.weapon).map(characterShortName);

export function useTeamRows(options: { keep?: (team: SavedTeam) => boolean; ready?: () => boolean } = {}): { rows: ComputedRef<TeamRowEntry[]> } {
  const store = useTeamRotationsStore() as unknown as { teams?: SavedTeam[] };
  const characters = useCharacterStore() as unknown as { characters?: Record<string, { weapon?: string } | undefined> };
  const energy = useEnergyNeeds();
  const last = lastTeam(store.teams ?? []);
  const listed = computed<TeamRowEntry[]>(() => {
    // a Rover in the form the account plays: its face, its name and the energy check's own key
    const teams = teamsForAccount(store.teams, characters.characters);
    const owned = Object.keys(characters.characters ?? {});
    return teams
      .filter((t) => (t.characterIds ?? []).some(Boolean) && (options.keep?.(t) ?? true))
      .map((t) => {
        const chars = t.characterIds.filter((c): c is string => !!c);
        const view = energy.savedTeams.value.find((v) => v.id === t.id);
        const member = view?.energy?.members?.find((m) => m.mainDps);
        return {
          id: t.id,
          name: String(t.name ?? ""),
          title: teamTitle(t.name, chars, null, { owned }),
          note: twinNote(t, teams),
          chars,
          main: member ? memberIdOf(member, chars) : null,
          dps: view?.energy?.total ?? null,
          settled: !!view?.state && view.state.status !== "loading",
          last: isLastTeam(last, t),
          unset: unsetOf(chars, characters.characters),
          team: t,
        };
      });
  });

  let left = false;
  onBeforeUnmount(() => (left = true));
  let measuring = false;
  let again = false;
  /** one after the other: a kept figure is read at once, and nothing goes on after the list is left */
  async function measure(): Promise<void> {
    if (measuring) {
      again = true;
      return;
    }
    measuring = true;
    do {
      again = false;
      for (const t of listed.value) {
        if (left) break;
        await energy.measure(t.chars, { teamId: t.id });
      }
    } while (again && !left);
    measuring = false;
  }
  // a new list, or an account changed in another tab (its figures go): the teams without one are worked out
  const ready = computed(() => options.ready?.() ?? true);
  const unread = computed(() => listed.value.filter((t) => !energy.savedTeams.value.find((v) => v.id === t.id)?.state).map((t) => t.id));
  watch([ready, unread], ([on, now], [was, before]) => {
    if (on && (!was || now.some((id) => !before?.includes(id)))) void measure();
  }, { immediate: true });

  const order = ref<string[]>(keptOrder);
  watch(
    () => (listed.value.every((t) => t.settled) ? orderRows(listed.value).map((t) => t.id).join("|") : ""),
    (ids) => {
      if (!ids) return;
      keptOrder = ids.split("|");
      order.value = keptOrder;
    },
    { immediate: true },
  );
  const rows = computed(() => {
    const at = new Map(order.value.map((id, i) => [id, i]));
    return [...listed.value].sort((a, b) => Number(b.last) - Number(a.last) || (at.get(a.id) ?? 1e9) - (at.get(b.id) ?? 1e9));
  });
  return { rows };
}
