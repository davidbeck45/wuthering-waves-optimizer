// Wuthering Tools+ — the pulls a player will have by a day, from the pull plan (pullPlan.ts) and the income until then
// (income.ts). One sum for the page (ui/usePullPlan.ts) and the Ask assistant (ai/tools/convene.ts), so both say one
// chance. Pure: the 28-day modes come in as `seasons`, what the game-data feed left in this browser.
import { pullsForAstrite, type AdviceTarget } from "./advisor";
import { incomeTotal, incomeUntil, type IncomeLine } from "./income";
import { chosenEnd, planEnds, type PlanEnd, type PullPlan } from "./pullPlan";
import type { SeasonWindow } from "../gameData/seasons";
import { resolveCycle } from "../today/cycleFeed";
import { matrixOpensMs } from "../today/durations";
import { RULES } from "../today/rules";

export interface PullBudgetQuery {
  /** Astrite the player has now */
  have: number;
  plan: PullPlan;
  /** what the running banners feature: their ends are the days one saves for */
  targets: readonly AdviceTarget[];
  now: number;
  offsetHours: number;
  seasons: { toa: SeasonWindow[] | null; ww: SeasonWindow[] | null };
}

export interface PullBudget {
  ends: PlanEnd[];
  end: PlanEnd;
  lines: IncomeLine[];
  income: number;
  /** what is there now, what comes in by the end, and what the player added */
  astrite: number;
  pulls: number;
  /** the Astrite there will be by the plan's date, or by the banner's own end when that comes first */
  astriteFor: (target: Pick<AdviceTarget, "endMs">) => number; // eslint-disable-line no-unused-vars -- the parameter of a function type
  /** the pulls it buys */
  astritePullsFor: (target: Pick<AdviceTarget, "endMs">) => number; // eslint-disable-line no-unused-vars -- the parameter of a function type
  /** all pulls for one target alone: a Radiant Tide is for resonators, a Forging Tide for weapons */
  pullsFor: (target: Pick<AdviceTarget, "endMs" | "kind">) => number; // eslint-disable-line no-unused-vars -- the parameter of a function type
}

export function pullBudget(q: PullBudgetQuery): PullBudget {
  const { now, offsetHours, plan } = q;
  const ends = planEnds(q.targets, now, offsetHours);
  const end = chosenEnd(plan.by, ends, now, offsetHours);
  const linesUntil = (endMs: number): IncomeLine[] =>
    incomeUntil({
      now,
      end: endMs,
      offsetHours,
      subscription: plan.subscription,
      cycles: (["toa", "ww"] as const).flatMap((id) => {
        const rule = RULES.cycles.find((c) => c.id === id);
        const cycle = rule && resolveCycle(rule, q.seasons[id], now, offsetHours);
        return cycle ? [{ id, nextMs: cycle.nextMs, periodDays: rule.periodDays }] : [];
      }),
      matrixOpens: Object.keys(RULES.matrix.phaseOpens ?? {}).flatMap((v) => matrixOpensMs(v, offsetHours) ?? []),
    });
  const lines = linesUntil(end.endMs);
  const income = incomeTotal(lines, plan.off);
  const astrite = q.have + income + plan.extra;
  const astriteFor = (target: Pick<AdviceTarget, "endMs">): number =>
    target.endMs >= end.endMs ? astrite : q.have + plan.extra + incomeTotal(linesUntil(target.endMs), plan.off);
  const astritePullsFor = (target: Pick<AdviceTarget, "endMs">): number => pullsForAstrite(astriteFor(target));
  return {
    ends,
    end,
    lines,
    income,
    astrite,
    pulls: pullsForAstrite(astrite),
    astriteFor,
    astritePullsFor,
    pullsFor: (target) => astritePullsFor(target) + (target.kind === "weapon" ? plan.forging : plan.radiant),
  };
}
