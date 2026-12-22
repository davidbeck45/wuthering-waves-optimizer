// Wuthering Tools+ — an open team has its own address: `/teams?team=<id>` (batch 21, ryan-rest-01 and -05).
//
// Ryan's TeamRotations.vue keeps the open team in a local `selectedTeamId` ref, so the address stayed `/teams`: a
// phone's Back gesture from a team left Teams altogether, and a reload dropped to the list (his sessionStorage
// memory covers a trip to the calculator and back, not Back). TeamRotations.vue calls `useTeamLink(selectedTeamId)`
// (one hook line). Opening a team pushes `?team=<id>`, so Back closes it; "Back to Teams" goes back through that same
// entry; a reload, a shared link or Forward opens the team the address names. A `?team=` that names no saved team
// (deleted here or in another tab) opens the list, drops the query and says so in one line.
//
// "+ New Team" saves a "Team 4" at once. Closed with nothing chosen, it stayed in the list as an empty card. A team
// "+ New Team" made in this visit to Teams, closed while it is still exactly as it was made (its default name, no
// character, no action, no note, no other setting, no star), is deleted on close. Anything the player did to it keeps
// it, and so does every team that was saved before this visit: an empty "Team 2" from a backup, an import or an
// earlier day is the player's, however empty (second check, batch 21: the first rule deleted any default-named team
// with no member and no action, a note or an enemy setting included).
import { onMounted, watch, type Ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useToast } from "../../composables/useToast";
import { useTeamRotationsStore } from "../../stores/teamRotations";

/** Said when a link names a team this browser no longer has (states-13). */
export const TEAM_GONE_TEXT = "That team is not in this browser's data any more. These are the teams you have.";

/** the `?team=` value as one id, or null */
export function teamIdOf(value: unknown): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  return typeof raw === "string" && raw.trim() ? raw.trim() : null;
}

interface TeamLike {
  id?: unknown;
  name?: unknown;
  characterIds?: unknown;
  actions?: unknown;
}

/** Exactly what "+ New Team" made (Ryan's store `createTeam("Team N")`): its default name, no character, no action,
 *  and not starred. */
export function isUntouchedNewTeam(team: TeamLike | null | undefined, starredIds: readonly string[] = [], madeName?: unknown): boolean {
  if (!team || typeof team !== "object") return false;
  if (typeof team.name !== "string") return false;
  // the name it was made with is in the chosen language ("チーム4", "Équipe 4"): the maker says which it was
  if (madeName === undefined ? !/^(Team \d+|New Team)$/.test(team.name) : team.name !== madeName) return false;
  if (typeof team.id === "string" && starredIds.includes(team.id)) return false;
  const ids = Array.isArray(team.characterIds) ? team.characterIds : [];
  if (ids.some((id) => id !== null && id !== undefined && id !== "")) return false;
  return !Array.isArray(team.actions) || team.actions.length === 0;
}

export function useTeamLink(selectedTeamId: Ref<string | null>): void {
  const route = useRoute();
  const router = useRouter();
  if (!route || !router) return; // mounted without a router (a unit test of Ryan's component): nothing to read
  const store = useTeamRotationsStore();
  const { showToast } = useToast();
  const path = route.path;
  const exists = (id: string | null): boolean => !!id && (store.teams as TeamLike[]).some((t) => t.id === id);
  /** the open team's entry was pushed here, on top of the list's: closing goes back through it */
  let pushed = false;
  /** the teams "+ New Team" made in this visit, each as it was made (bound to this component: a later visit knows none) */
  const madeHere = new Map<string, string>();
  store.$onAction(({ name, after }) => {
    if (name !== "createTeam") return;
    after((team: unknown) => {
      const id = (team as TeamLike | null)?.id;
      if (typeof id === "string") madeHere.set(id, JSON.stringify(team));
    });
  });

  const withTeam = (id: string | null) => {
    const query = { ...route.query };
    if (id) query.team = id;
    else delete query.team;
    return { path, query, hash: route.hash };
  };

  const prune = (id: string | null): void => {
    if (!id) return;
    const made = madeHere.get(id);
    if (made === undefined) return;
    const team = (store.teams as TeamLike[]).find((t) => t.id === id);
    if (team && JSON.stringify(team) === made && isUntouchedNewTeam(team, (store.favoriteTeamIds ?? []) as string[], team.name)) store.deleteTeam(id);
  };

  // the address says which team is open: on load, and on Back / Forward
  const fromAddress = (): void => {
    if (route.path !== path) return; // leaving /teams: the open team is kept for the way back (his sessionStorage)
    const wanted = teamIdOf(route.query.team);
    if (wanted && exists(wanted)) {
      if (selectedTeamId.value !== wanted) selectedTeamId.value = wanted;
      return;
    }
    if (wanted) {
      // a team deleted since the link was made: the list, and an address that no longer names it
      pushed = false;
      selectedTeamId.value = null;
      void router.replace(withTeam(null));
      showToast(TEAM_GONE_TEXT, "info", 6000);
      return;
    }
    if (selectedTeamId.value) {
      pushed = false;
      selectedTeamId.value = null;
    }
  };

  onMounted(() => {
    if (teamIdOf(route.query.team)) fromAddress();
    // his sessionStorage reopened a team on the way back from the calculator: the address names it too
    else if (selectedTeamId.value) void router.replace(withTeam(selectedTeamId.value));
  });

  watch(
    () => route.query.team,
    () => fromAddress(),
  );

  watch(selectedTeamId, (id, before) => {
    if (before && before !== id) prune(before);
    if (route.path !== path) return;
    const shown = teamIdOf(route.query.team);
    if (id === shown) return;
    if (id) {
      // a team opened from the list (or a new one): its own entry, so Back closes it
      const fromList = !shown;
      void router.push(withTeam(id));
      pushed = pushed || fromList;
      return;
    }
    // "Back to Teams" or a delete: back through the entry the team was opened with, else the list in place
    if (pushed) {
      pushed = false;
      router.back();
    } else void router.replace(withTeam(null));
  });
}
