// Wuthering Tools+ — a saved team under the keys this account plays. A Rover is one resonator with two app keys (one per
// form): a team saved from Team rankings before the import knew that names the female form on a male Rover's account, and
// every page that looks its members up by key found nobody in that slot (Build my team: "not set up: Aero Rover"; Teams:
// 5.9M beside the ranking's 6.9M; a shared picture with an empty slot; 2026-12-24) where Energy check and Rotation read
// the account's own. The same rule as theirs (`accountKeyOf`), but a form the account has set up stays the one the team
// names. The saved team itself stays as it is. Pure.
import { countsMore, roverTwinOf } from "../rankings/rileyNames";

/* eslint-disable @typescript-eslint/no-explicit-any */
interface TeamKeys {
  characterIds?: Array<string | null> | null;
  handoffs?: Record<string, string[]> | null;
}

/** The key `id` is set up under in this account; `id` itself when it is, when the account has neither form, or when both
 *  are only opened and alike. */
export function ownKeyOf(id: string, characters: Record<string, any> | null | undefined): string {
  const twin = roverTwinOf(id);
  const own = characters?.[id];
  const other = twin ? characters?.[twin] : null;
  if (!twin || !other || own?.weapon) return id;
  return !own || countsMore(other, own) ? twin : id;
}

/** The team with its members, and who hands off to whom, under the account's keys; the same object where nothing changes. */
export function teamForAccount<T extends TeamKeys | null | undefined>(team: T, characters: Record<string, any> | null | undefined): T {
  if (!team) return team;
  const key = (id: string): string => ownKeyOf(id, characters);
  const ids = team.characterIds ?? [];
  if (ids.every((id) => !id || key(id) === id)) return team;
  const handoffs = team.handoffs ? Object.fromEntries(Object.entries(team.handoffs).map(([from, to]) => [key(from), (to ?? []).map(key)])) : team.handoffs;
  return { ...team, characterIds: ids.map((id) => (id ? key(id) : id)), ...(team.handoffs ? { handoffs } : {}) };
}

/** `teamForAccount` over a list; the same list where no team changes, so nothing that watches it wakes. */
export function teamsForAccount<T extends TeamKeys | null | undefined>(teams: readonly T[] | null | undefined, characters: Record<string, any> | null | undefined): readonly T[] {
  const own = (teams ?? []).map((t) => teamForAccount(t, characters));
  return teams && own.every((t, i) => t === teams[i]) ? teams : own;
}
