// Wuthering Tools+ — a saved team under the keys this account plays. A Rover is one resonator with two app keys (one per
// form): a team saved from Team rankings before the import knew that names the female form on a male Rover's account, and
// Build my team then found nobody in that slot ("not set up: Aero Rover", 2026-12-24) where Energy check and Rotation
// read the account's own. The same rule as theirs (`accountKeyOf`). Pure.
import { accountKeyOf } from "../rankings/rileyNames";

/* eslint-disable @typescript-eslint/no-explicit-any */
interface TeamKeys {
  characterIds?: Array<string | null> | null;
  handoffs?: Record<string, string[]> | null;
}

/** The key `id` is set up under in this account; `id` itself when the account has neither form. */
export function ownKeyOf(id: string, characters: Record<string, any> | null | undefined): string {
  const own = accountKeyOf(id, characters);
  return characters?.[own] ? own : id;
}

/** The team with its members, and who hands off to whom, under the account's keys; the same object where nothing changes. */
export function teamForAccount<T extends TeamKeys>(team: T, characters: Record<string, any> | null | undefined): T {
  const key = (id: string): string => ownKeyOf(id, characters);
  const ids = team.characterIds ?? [];
  if (ids.every((id) => !id || key(id) === id)) return team;
  const handoffs = team.handoffs ? Object.fromEntries(Object.entries(team.handoffs).map(([from, to]) => [key(from), (to ?? []).map(key)])) : team.handoffs;
  return { ...team, characterIds: ids.map((id) => (id ? key(id) : id)), ...(team.handoffs ? { handoffs } : {}) };
}
