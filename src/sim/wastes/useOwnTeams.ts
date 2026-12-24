// Wuthering Tools+ — /wastes: the player's own teams out of the roster ranking this browser saved (batch 31). A page about
// the season must not start a run of minutes, so without a ranking for the account as it is now it takes the saved
// teams, the strongest first by the energy check's kept DPS (a second each at most; batch 36), and names the ranking as
// the way to every team the account can field.
import { computed, onScopeDispose, reactive, ref, toRaw, watch } from "vue";
import { storeToRefs } from "pinia";
import { useCharacterStore } from "../../stores/character";
import { useInventoryStore } from "../../stores/inventory";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import { characterElement } from "../echoPlan/names";
import { rankingFingerprint, rankingInFlight, readCachedRanking, readSavedRanking } from "../myRankings/rankingCache";
import type { TeamRank } from "../myRankings/rankRoster";
import { autoTeamBuffs } from "../teamContext/autoTeamBuffs";
import { useTeamRows, type TeamRowEntry } from "../teamLinks/useTeamRows";
import { withCues, type OwnTeam } from "./halfTeams";

export interface OwnTeams {
  teams: OwnTeam[];
  /** while they are being read, what `comingTeams` expects: not shown as teams, each half keeps their room */
  coming: OwnTeam[];
  /** why there are none, or what the list is; "" while it is being read */
  note: string;
  link: { to: string; label: string } | null;
}

/** The ranking's teams of three as this page needs them, in its order (strongest first): the player's saved teams and
 *  the stock teams they own every member of, a trio once. The member dealing the most is the main DPS. */
export function ownTeamsOf(ranked: readonly TeamRank[]): OwnTeam[] {
  const seen = new Set<string>();
  return [...ranked]
    .sort((a, b) => b.avgDamage - a.avgDamage)
    .filter((t) => {
      const trio = [...t.characterIds].sort().join("+");
      if (t.characterIds.length !== 3 || seen.has(trio)) return false;
      seen.add(trio);
      return true;
    })
    .map((t) => {
      const main = t.perSlot.indexOf(Math.max(...t.perSlot));
      const members = [t.characterIds[main]!, ...t.characterIds.filter((_, i) => i !== main)];
      return { id: t.id, name: t.name, members, element: characterElement(members[0]!) ?? "" };
    })
    .filter((t) => t.element);
}

/** The saved teams as this page needs them, the strongest first: those wuwa_calc could play, their main DPS known. */
export const savedAsOwn = (rows: ReadonlyArray<Pick<TeamRowEntry, "id" | "title" | "chars" | "main" | "dps">>): OwnTeam[] =>
  [...rows]
    .filter((r) => r.main && r.dps != null && r.chars.length === 3)
    .sort((a, b) => b.dps! - a.dps!)
    .map((r) => ({ id: r.id, name: r.title, members: [r.main!, ...r.chars.filter((c) => c !== r.main)], element: characterElement(r.main!) ?? "", cue: true }))
    .filter((t) => t.element);

/** The saved teams before their figures are in, their first member taken for the main DPS (a synced team starts with that
 *  one): enough to know how many rows each half will show, or that it will have none. */
export const comingTeams = (rows: ReadonlyArray<Pick<TeamRowEntry, "id" | "title" | "chars">>): OwnTeam[] =>
  rows
    .filter((r) => r.chars.length === 3)
    .map((r) => ({ id: r.id, name: r.title, members: [...r.chars], element: characterElement(r.chars[0]!) ?? "", cue: true }))
    .filter((t) => t.element);

export function useOwnTeams(): OwnTeams {
  const { characters } = storeToRefs(useCharacterStore()) as unknown as { characters: { value: Record<string, unknown> } };
  const inventory = useInventoryStore();
  const { teams } = storeToRefs(useTeamRotationsStore()) as unknown as { teams: { value: unknown[] } };
  /** no ranking kept: the saved teams answer */
  const fromSaved = ref(false);
  const { rows } = useTeamRows({ ready: () => fromSaved.value });
  /** nothing known yet, but teams will come: the stages keep room for them, or the enemies under them jumped down (batch 36) */
  const reading = ref(true);
  const coming = computed(() => (reading.value ? comingTeams(rows.value) : []));
  const out = reactive({ teams: [] as OwnTeam[], coming, note: "", link: null as OwnTeams["link"] });
  const saved = computed(() => (fromSaved.value && rows.value.length && rows.value.every((r) => r.settled) ? savedAsOwn(rows.value) : null));
  const RANK = { to: "/my-rankings", label: "Rank my teams" };
  const fromSavedNow = (): void => {
    if (!fromSaved.value) return;
    reading.value = rows.value.length > 0 && !saved.value;
    if (reading.value) Object.assign(out, { teams: [], note: "Looking at your saved teams.", link: null });
    else if (saved.value?.length) Object.assign(out, { teams: saved.value, note: "These are your saved teams. Rank your teams once to see every team you can field.", link: RANK });
    else Object.assign(out, { teams: [], note: "Rank your teams once to see which of them suit each half.", link: RANK });
  };
  watch(saved, fromSavedNow);
  let turn = 0;
  let again: ReturnType<typeof setTimeout> | undefined;

  async function read(): Promise<void> {
    const mine = ++turn;
    clearTimeout(again);
    const say = (note: string, link: OwnTeams["link"], list: OwnTeam[] = [], more = false): void => {
      if (mine !== turn) return;
      fromSaved.value = false;
      reading.value = more;
      Object.assign(out, { teams: list, note, link });
    };
    if (!Object.keys(characters.value ?? {}).length) return say("Set up your resonators to see which of your own teams suit each half.", { to: "/account", label: "My account" });
    // /account and /my-rankings score with the investment estimates on; a player can have them off on /my-rankings
    let ranking = null;
    for (const investment of [true, false]) {
      const fp = rankingFingerprint({ characters: toRaw(characters.value ?? {}), echoes: toRaw(inventory.echoes ?? []), teams: toRaw(teams.value ?? []), investment, autoTeamBuffs: autoTeamBuffs.value });
      ranking = readCachedRanking(fp) ?? (await readSavedRanking(fp).catch(() => null))?.ranking ?? null;
      if (mine !== turn) return;
      if (ranking) break;
      if (rankingInFlight(fp)) {
        // started on another page and still going there: look again until it is done
        again = setTimeout(() => void read(), 1500);
        return say("Your teams are being ranked now. They show here once that is done.", null, [], true);
      }
    }
    if (!ranking) {
      fromSaved.value = true;
      return fromSavedNow();
    }
    const list = ownTeamsOf(ranking.teams);
    if (!list.length) return say("No team of yours has a rotation the rankings can score yet.", { to: "/teams", label: "Teams" });
    say("", null, list);
    // which of them have a cue card to open; not known (the engine did not load), no link is offered
    try {
      const { rileyClient } = await import("../engine/rileyClient");
      const known = await withCues(list, (members) => rileyClient().teamKeysFor(members));
      say("", null, known);
    } catch {
      /* the list stands without the links */
    }
  }
  watch([characters, () => inventory.echoes, teams, autoTeamBuffs], () => void read(), { immediate: true });
  onScopeDispose(() => {
    turn++;
    clearTimeout(again);
  });
  return out;
}
