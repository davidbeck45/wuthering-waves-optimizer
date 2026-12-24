// Wuthering Tools+ — "Which skills first" on a brief: what raising each Forte skill from level 1 to 10 adds, and the next
// level to buy. My account's own plan (levels/levelPlan.ts) run twice, so the two pages name the same step: on the
// player's build where they have the resonator, else on wuwa_calc's build of the brief. It runs the calculator, so the page asks
// for it only when the player opens the section.
import { accountKeyOf } from "../rankings/rileyNames";
import { createLabSession, prepareCharacter } from "../echoLab/core";
import { isForteTrack, FORTE_KEYS, trackLabel } from "../levels/levelSteps";
import { levelPlan, type LevelPlan, type LevelRow } from "../levels/levelPlan";
import { costText, gainChips, stepChip } from "../levels/levelsView";
import { hasSavedProgress, savedProgressOf, type ForteKey } from "../materials/costToMax";
import { loadMaterials } from "../materials/materialsData";
import type { CharacterRank, TeamRank } from "../myRankings/rankRoster";
import type { KitLoadout } from "./kits";
import { standardRecord } from "./standardBuild";

export interface SkillRow {
  key: string;
  label: string;
  /** "+38.2%", or "+12.0% healing" for a skill that adds nothing to the basis; "" where no figure moves */
  gain: string;
  /** the player's saved level; null without one */
  at: number | null;
}
export interface SkillOrder {
  rows: SkillRow[];
  /** what the percentages are of, and on which build */
  basis: string;
  /** the next level to buy, by the same order as My account; what is missing without saved levels; null for a resonator not owned */
  next: string | null;
}

const OF: Record<LevelPlan["basis"], string> = { team: "the damage of your team", own: "the damage of the rotation", healing: "the healing of the rotation", shield: "the shield strength of the rotation" };

export interface SkillInput {
  appKey: string;
  name: string;
  build: Pick<KitLoadout, "pick" | "substats">;
  characters: Record<string, any>;
  echoes: any[];
  teams: any[];
  autoTeamBuffs: boolean;
  /** the roster ranking this browser holds for the account as it is now: its rotation and teams are then the plan's */
  ranking: { characters: CharacterRank[]; teams: TeamRank[] } | null;
  signal?: { cancelled: boolean };
}

/** A row's gain on the plan's basis; what it adds to healing or shields where that is all it adds (Verina's Skill). */
export function skillGain(row: Pick<LevelRow, "own" | "healing" | "shield" | "team" | "inert">, basis: LevelPlan["basis"]): string {
  if (row.inert) return "";
  const [first, ...rest] = gainChips(row, basis);
  if (first && first.gain >= 0.0005) return first.text;
  const other = rest.find((c) => (c.scope === "healing" || c.scope === "shield") && c.gain >= 0.0005);
  return other ? `${other.text} ${other.scope}` : "";
}

export async function skillOrder(input: SkillInput): Promise<SkillOrder> {
  const id = accountKeyOf(input.appKey, input.characters);
  const own = Boolean(input.characters[id]?.weapon);
  const record = own ? input.characters[id] : await standardRecord(input.appKey, input.build);
  if (!record) throw new Error(`This app has no build of ${input.name} to work the levels out on.`);
  const characters = own ? input.characters : { [id]: record };
  const echoes = own ? input.echoes : [];
  let rank: Pick<CharacterRank, "best" | "bestRotation"> | null = (own && input.ranking?.characters.find((r) => r.id === id)) || null;
  if (!rank?.bestRotation) {
    const lab = await prepareCharacter(createLabSession({ characters, echoes } as Parameters<typeof createLabSession>[0]), id);
    if (!lab) throw new Error(`No rotation scores for ${input.name} on this build.`);
    rank = { bestRotation: lab.rotation, best: { name: lab.rotationName, source: lab.rotationSource, avgDamage: lab.base, normalDamage: 0, critDamage: 0, dps: null } };
  }
  const plan = { characterId: id, characters, inventoryEchoes: echoes, teams: own ? input.teams : [], rank, rankingTeams: (own && input.ranking?.teams) || [], materials: await loadMaterials() };
  const options = { autoTeamBuffs: input.autoTeamBuffs, signal: input.signal };
  const full = await levelPlan(plan, { ...options, path: false, from: Object.fromEntries(FORTE_KEYS.map((k) => [k, "1"])) });
  if (full.noGain) throw new Error(`${full.noGain[0]!.toUpperCase()}${full.noGain.slice(1)}.`);
  const saved = own && hasSavedProgress(savedProgressOf(record)) ? await levelPlan(plan, { ...options, maxPathSteps: 1 }) : null;
  const levels = saved?.today?.state.talents as Partial<Record<ForteKey, number>> | undefined;
  const step = saved?.path[0];
  return {
    rows: full.rows
      .filter((r) => isForteTrack(r.track))
      .map((r) => ({ key: r.track, label: trackLabel(r.track), gain: skillGain(r, full.basis), at: levels?.[r.track as ForteKey] ?? null })),
    basis: `What each skill adds to ${OF[full.basis]} going from level 1 to 10 while the others stay at 1, by this app's calculator on ${own ? "your build" : "the build above"}.`,
    next: step
      ? `Next to buy: ${step.label}, ${stepChip(step, saved!.basis).text} for ${costText(step.cost)}.`
      : saved?.done
        ? "Nothing left to buy: every level is at the top."
        : own && !saved
          ? `Your own levels are not saved in this app, so the next one to buy is not known. Set them in the calculator, on ${input.name}'s page.`
          : null,
  };
}
