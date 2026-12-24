// Wuthering Tools+: which build each member of a ranked team really plays (batch 36, figures-01). A team can run a saved
// build that is not the one open in the calculator: pinned on Teams, or named after both teammates. That build keeps a
// sequence and a weapon rank of its own, so /account named the open build's "S5 R5" beside a figure worked out at S6.
import { toRaw } from "vue";
import { useCharacterStore } from "../../stores/character";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import { characterShortName } from "../display/names";
import { autoTeamBuffs } from "../teamContext/autoTeamBuffs";
import { resolveTeamBuilds } from "../teamContext/resolveTeam";
import { accountCharacterOf } from "./accountState";
import { ownBuildText } from "./accountView";

export interface PlayedBuild {
  /** "S6 R5" of the build the team runs; "" for a member who is not set up */
  gear: string;
  /** the saved build's name where it is not the open one, else null */
  other: string | null;
}

interface TeamSlots {
  characterIds: ReadonlyArray<string | null>;
  buildIds?: ReadonlyArray<string | null> | null;
}

/** Per member, the build a team runs, picked as the ranking picks it (`resolveTeamBuilds`). */
export function playedBuildsOf(team: TeamSlots, characters: Record<string, any>, auto: boolean): Map<string, PlayedBuild> {
  const { characters: resolved, slots } = resolveTeamBuilds({ characterIds: [...team.characterIds], buildIds: [...(team.buildIds ?? [])] }, characters, { auto });
  return new Map(
    slots.map((s) => [
      s.characterId,
      { gear: ownBuildText(accountCharacterOf(s.characterId, resolved[s.characterId])), other: s.buildId && s.buildId !== (characters[s.characterId]?.activeBuildId ?? null) ? (s.buildName ?? null) : null },
    ]),
  );
}

/** 'Aemeath plays the saved build "Fusion Burst (Denia + Chisa)"': one line for a team, "" when all play their open build. */
export const otherBuildsText = (played: ReadonlyMap<string, PlayedBuild> | null | undefined): string =>
  [...(played ?? [])]
    .filter(([, b]) => b.other)
    .map(([id, b]) => `${characterShortName(id)} plays the saved build "${b.other}"`)
    .join(" · ");

/** The same for a row of the ranking: a saved team's pins count, a ready-made team has none. */
export function usePlayedBuilds(): (row: { id: string; source: string; characterIds: ReadonlyArray<string | null> }) => Map<string, PlayedBuild> {
  const characters = useCharacterStore();
  const teams = useTeamRotationsStore();
  return (row) => {
    const saved = row.source === "yours" ? (teams.teams as Array<{ id?: unknown; buildIds?: Array<string | null> }>).find((t) => String(t.id) === row.id) : undefined;
    return playedBuildsOf({ characterIds: row.characterIds, buildIds: saved?.buildIds }, toRaw(characters.characters ?? {}) as Record<string, any>, autoTeamBuffs.value);
  };
}
