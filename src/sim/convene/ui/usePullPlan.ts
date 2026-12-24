// Wuthering Tools+ — the pull plan on the player's preferences and server clock (batch 36, P1): the Advisor tab prices
// its rows by it and the plan card (ConvenePullPlan.vue) shows it, so both say one figure. The sum is pullBudget.ts (the
// Ask assistant reads the same); nothing here asks the network (the 28-day modes: what the game-data feed left in this
// browser, else their usual rhythm).
import { computed, type Ref } from "vue";
import type { AdviceTarget } from "../advisor";
import { pullBudget } from "../pullBudget";
import { emptyPullPlan, type PullPlan } from "../pullPlan";
import { readHeld } from "../../gameData/cache";
import { TOA_SEASONS, WASTES_SEASONS } from "../../gameData/seasons";
import { useBannerFeed, useConvenePrefs, useNow } from "./useConvene";

export function usePullPlan(targets: Readonly<Ref<readonly AdviceTarget[]>>) {
  const prefs = useConvenePrefs();
  const now = useNow();
  const { offsetHours } = useBannerFeed();
  const seasons = { toa: readHeld(TOA_SEASONS).data, ww: readHeld(WASTES_SEASONS).data };

  const plan = computed<PullPlan>(() => prefs.value.plan ?? emptyPullPlan());
  const have = computed(() => prefs.value.budgetAstrite ?? 0);
  const budget = computed(() => pullBudget({ have: have.value, plan: plan.value, targets: targets.value, now: now.value, offsetHours: offsetHours.value, seasons }));

  function change(over: Partial<PullPlan>): void {
    prefs.value = { ...prefs.value, plan: { ...plan.value, ...over } };
  }

  return {
    plan,
    have,
    ends: computed(() => budget.value.ends),
    end: computed(() => budget.value.end),
    lines: computed(() => budget.value.lines),
    income: computed(() => budget.value.income),
    astrite: computed(() => budget.value.astrite),
    pulls: computed(() => budget.value.pulls),
    astriteFor: (target: Pick<AdviceTarget, "endMs">): number => budget.value.astriteFor(target),
    astritePullsFor: (target: Pick<AdviceTarget, "endMs">): number => budget.value.astritePullsFor(target),
    pullsFor: (target: Pick<AdviceTarget, "endMs" | "kind">): number => budget.value.pullsFor(target),
    change,
    now,
    offsetHours,
  };
}
