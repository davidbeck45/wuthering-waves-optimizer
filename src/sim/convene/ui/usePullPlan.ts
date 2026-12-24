// Wuthering Tools+ — the pull plan on the player's preferences and server clock (batch 36, P1): the Advisor tab prices
// its rows by it and the plan card (ConvenePullPlan.vue) shows it, so both say one figure. The sums are income.ts,
// pullPlan.ts and pullQueue.ts; nothing here asks the network (the 28-day modes: what the game-data feed left in this
// browser, else their usual rhythm).
import { computed, type Ref } from "vue";
import { pullsForAstrite, type AdviceTarget } from "../advisor";
import { incomeTotal, incomeUntil, type IncomeLine } from "../income";
import { chosenEnd, emptyPullPlan, planEnds, type PlanEnd, type PullPlan } from "../pullPlan";
import { readHeld } from "../../gameData/cache";
import { TOA_SEASONS, WASTES_SEASONS } from "../../gameData/seasons";
import { resolveCycle } from "../../today/cycleFeed";
import { matrixOpensMs } from "../../today/durations";
import { RULES } from "../../today/rules";
import { useBannerFeed, useConvenePrefs, useNow } from "./useConvene";

export function usePullPlan(targets: Readonly<Ref<readonly AdviceTarget[]>>) {
  const prefs = useConvenePrefs();
  const now = useNow();
  const { offsetHours } = useBannerFeed();
  const seasons = { toa: readHeld(TOA_SEASONS).data, ww: readHeld(WASTES_SEASONS).data };

  const plan = computed<PullPlan>(() => prefs.value.plan ?? emptyPullPlan());
  const ends = computed<PlanEnd[]>(() => planEnds(targets.value, now.value, offsetHours.value));
  const end = computed<PlanEnd>(() => chosenEnd(plan.value.by, ends.value, now.value, offsetHours.value));

  function linesUntil(endMs: number): IncomeLine[] {
    const at = now.value;
    const offset = offsetHours.value;
    return incomeUntil({
      now: at,
      end: endMs,
      offsetHours: offset,
      subscription: plan.value.subscription,
      cycles: (["toa", "ww"] as const).flatMap((id) => {
        const rule = RULES.cycles.find((c) => c.id === id);
        const cycle = rule && resolveCycle(rule, seasons[id], at, offset);
        return cycle ? [{ id, nextMs: cycle.nextMs, periodDays: rule.periodDays }] : [];
      }),
      matrixOpens: Object.keys(RULES.matrix.phaseOpens ?? {}).flatMap((v) => matrixOpensMs(v, offset) ?? []),
    });
  }

  const have = computed(() => prefs.value.budgetAstrite ?? 0);
  const lines = computed(() => linesUntil(end.value.endMs));
  const income = computed(() => incomeTotal(lines.value, plan.value.off));
  const astrite = computed(() => have.value + income.value + plan.value.extra);
  const pulls = computed(() => pullsForAstrite(astrite.value));

  /** the pulls Astrite buys by the plan's date, or by the banner's own end when that comes first */
  function astritePullsFor(target: Pick<AdviceTarget, "endMs">): number {
    const until = Math.min(target.endMs, end.value.endMs);
    return pullsForAstrite(have.value + plan.value.extra + incomeTotal(linesUntil(until), plan.value.off));
  }
  /** all pulls for one target alone: a Radiant Tide is for resonators, a Forging Tide for weapons */
  const pullsFor = (target: AdviceTarget): number => astritePullsFor(target) + (target.kind === "weapon" ? plan.value.forging : plan.value.radiant);

  function change(over: Partial<PullPlan>): void {
    prefs.value = { ...prefs.value, plan: { ...plan.value, ...over } };
  }

  return { plan, ends, end, lines, have, income, astrite, pulls, astritePullsFor, pullsFor, change, now, offsetHours };
}
