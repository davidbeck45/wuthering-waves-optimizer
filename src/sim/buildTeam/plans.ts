// Wuthering Tools+ — "Build it for me": the plan per member, from Riley's best `mine` row when the team is one of his
// compositions, else from Ryan's curated echo presets. Shared by the page (rileyClient, the solver worker) and the
// CLI (rileyHeadless): the seam is passed in as `RileySource`, so this module never loads his engine itself.
import { getCharByName } from "../../characters/characters";
import { warningLine, wornBestOf, type MineSolve, type RileyPick, type RunLite } from "../engine/rileyRun";
import { wornOffLines } from "../engine/wornWords";
import { sameKit } from "../rankings/rileyNames";
import { emptyPlan, erNeedOf, planFromCurrent, planFromPreset, planFromRiley, type MemberPlan, type PresetEcho } from "./rileyPlan";

/** The Riley run seam as this feature uses it (rileyClient in the browser, rileyHeadless on Node). */
export interface RileySource {
  /** his keys for a composition (any order); [] when he has none */
  teamKeysFor(characterIds: Array<string | null>): Promise<string[]>;
  /** the best `mine` row per key ("mine" = the account's substats on the engine's own sets, "high" = wuwa_calc's High Invest spread) */
  solveMine(teamKeys: string[], subs?: "mine" | "high" | "standard"): Promise<MineSolve[]>;
  /** the solves with their `worn` rows: the team on the gear it wears today */
  wornOf(solves: MineSolve[]): Promise<MineSolve[]>;
  /** the traced run on these picks (its `needs` are the ER floors) */
  tracedRun(teamKey: string, picks: RileyPick[] | null): Promise<RunLite>;
}

export interface TeamPlans {
  plans: MemberPlan[];
  /** his best row for the composition at the account (null: not a Riley composition, or none solves) */
  riley: MineSolve | null;
  /** why there is no Riley plan, in words */
  rileyNote: string | null;
  /** the keys his list has for these three */
  teamKeys: string[];
  /** his warning on that row, as the page's line (`warningLine`): a member cannot fill their Energy bar with the ER
   *  rolls a spread carries, or shows under their Crit Rate floor; `dpsMine` stands but assumes the rotation as listed */
  rileyWarning: string | null;
  /** Riley's DPS for the team at the account today, and in his High Invest spread on the same team key */
  dpsMine: number | null;
  /** the members `dpsMine` counts on standard echoes because they wear none, each with Energy check's sentence for it */
  noEchoes: Array<{ characterId: string; text: string }>;
  dpsHigh: number | null;
}

/** Ryan's first curated echo preset as a plan (`src/characters/<Key>/presets.ts` `echoes[0]`). */
export async function presetPlanFor(characterId: string, mainDps: boolean): Promise<MemberPlan> {
  try {
    const chosen = (await getCharByName(characterId)) as { echoes?: Array<{ name?: string; data?: any }> } | null;
    const preset = chosen?.echoes?.find((p) => p?.data?.echoes) ?? null;
    return preset ? planFromPreset(characterId, preset, mainDps) : emptyPlan(characterId, mainDps);
  } catch {
    return emptyPlan(characterId, mainDps);
  }
}

/** One Energy Regen need for one team: wuwa_calc's run on the gear the plan picks and its run on the gear worn read a
 *  few points apart (Chisa 115.0 % here, 120.0 % on Energy check), so the plan asks for the higher of the two and a
 *  build made here is never short on Energy check of the gear it was read from (batch 36). */
export function withWornNeed(plan: MemberPlan, worn: Parameters<typeof erNeedOf>[0]): MemberPlan {
  const er = worn ? erNeedOf(worn) : null;
  return er?.need != null && er.need > (plan.erNeed ?? 0) ? { ...plan, erNeed: er.need, erSetBy: er.setBy } : plan;
}

/** Plans for a team, slot order. `pinnedKey`: a team key the player came from (a /rankings detail) — used when it is
 *  one of the composition's keys, else the best of them. */
export async function plansForTeam(
  characterIds: Array<string | null>,
  riley: RileySource | null,
  options: {
    pinnedKey?: string | null;
    currentEchoes?: (characterId: string) => ReadonlyArray<PresetEcho | null | undefined>;
    /** also solve his High Invest spread (`dpsHigh`, the page's "gap to High Invest"); default true */
    high?: boolean;
  } = {},
): Promise<TeamPlans> {
  const ids = characterIds.filter((id): id is string => !!id);
  let best: MineSolve | null = null;
  let run: RunLite | null = null;
  /** the run on the gear the team wears, the one Energy check reads the needs from */
  let wornRun: RunLite | null = null;
  let rileyNote: string | null = null;
  let teamKeys: string[] = [];
  let dpsHigh: number | null = null;
  let today: ReturnType<typeof wornBestOf> = null;
  if (riley && ids.length === 3) {
    try {
      teamKeys = await riley.teamKeysFor(characterIds);
      const keys = options.pinnedKey && teamKeys.includes(options.pinnedKey) ? [options.pinnedKey] : teamKeys;
      if (!keys.length) rileyNote = "Not a wuwa_calc composition: using Ryan's echo presets.";
      else {
        const solves = await riley.solveMine(keys, "mine");
        best = solves.filter((s) => s.best).sort((a, b) => b.best!.total - a.best!.total)[0] ?? null;
        if (!best) {
          const skipped = solves[0];
          rileyNote =
            skipped?.reason === "notInApp"
              ? "wuwa_calc's team has a resonator the game has not released yet: using Ryan's echo presets."
              : `wuwa_calc could not solve this team at your account (${skipped?.message ?? skipped?.reason ?? "no build"}): using Ryan's echo presets.`;
        } else {
          run = await riley.tracedRun(best.teamKey, best.best!.picks);
          // today's figure is another question than the plan (what to put on, the solver's own pick): the team on the
          // gear worn, as Energy check, Rotation and Teams show it. Every variant, the pinned one or not
          today = wornBestOf(await riley.wornOf(keys === teamKeys ? solves : await riley.solveMine(teamKeys, "mine")));
          if (today) {
            try {
              wornRun = await riley.tracedRun(today.teamKey, today.worn.picks);
            } catch {
              wornRun = null; // a press the engine refuses on that gear: the plan's own needs stand
            }
          }
          if (options.high !== false) {
            try {
              const [high] = await riley.solveMine([best.teamKey], "high");
              dpsHigh = high?.best?.total ?? null;
            } catch {
              dpsHigh = null;
            }
          }
        }
      }
    } catch (e) {
      rileyNote = `wuwa_calc's engine is unavailable (${e instanceof Error ? e.message : String(e)}): using Ryan's echo presets.`;
      best = null;
    }
  } else if (ids.length !== 3) {
    rileyNote = "A team needs three members for wuwa_calc: using Ryan's echo presets.";
  }

  const plans: MemberPlan[] = [];
  for (let slot = 0; slot < characterIds.length; slot++) {
    const id = characterIds[slot];
    if (!id) continue;
    // his run names a Rover by the female key; a male Rover's team holds him under his own (one kit, `sameKit`), and
    // the plan is for the member this team has
    const member = best?.best?.members.find((m) => sameKit(m.appKey, id)) ?? null;
    if (member) plans[slot] = withWornNeed({ ...planFromRiley(member, run?.needs?.[member.name] ?? null), characterId: id }, wornRun?.needs?.[member.name] ?? null);
    else {
      const preset = await presetPlanFor(id, slot === 0);
      plans[slot] = preset.source !== "none" ? preset : options.currentEchoes ? planFromCurrent(id, options.currentEchoes(id), slot === 0) : preset;
    }
  }
  const bare = (today?.worn.members ?? []).map((m, i) => ({ appKey: m.appKey, off: today!.worn.off[i] })).filter((m) => m.off?.some((o) => o.what === "echoes"));
  const noEchoes = wornOffLines(bare).map((l) => ({ characterId: ids.find((id) => sameKit(id, l.appKey)) ?? l.appKey, text: l.text }));
  const warned = today?.worn.warning ?? null;
  return { plans, riley: best, rileyNote, rileyWarning: warned ? warningLine(warned, today?.worn.warningFloor) : null, teamKeys, dpsMine: today?.worn.total ?? null, noEchoes, dpsHigh };
}
