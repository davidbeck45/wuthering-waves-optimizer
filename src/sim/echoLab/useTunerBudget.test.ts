// @vitest-environment jsdom
// Wuthering Tools+ Echo Lab — the Tuner fields with the page open in two tabs (useTunerBudget.ts).
import { effectScope } from "vue";
import { beforeEach, describe, expect, it } from "vitest";
import { TUNER_BUDGET_KEY, readTunerBudget } from "./tunerBudget";
import { useTunerBudget } from "./useTunerBudget";

const stored = (tuners: number | null, exp: number | null): string => JSON.stringify({ v: 1, tuners, exp, weeklyTuners: null, weeklyExp: null });
const fromAnotherTab = (raw: string): void => {
  const oldValue = localStorage.getItem(TUNER_BUDGET_KEY);
  localStorage.setItem(TUNER_BUDGET_KEY, raw);
  window.dispatchEvent(new StorageEvent("storage", { key: TUNER_BUDGET_KEY, oldValue, newValue: raw }));
};

describe("useTunerBudget", () => {
  beforeEach(() => localStorage.clear());

  it("takes what another tab typed, so the next save here does not put the old numbers back", () => {
    localStorage.setItem(TUNER_BUDGET_KEY, stored(10, null));
    const scope = effectScope();
    scope.run(() => {
      const budget = useTunerBudget();
      budget.load();
      expect(budget.budget.value.tuners).toBe(10);
      fromAnotherTab(stored(120, null));
      expect(budget.budget.value.tuners).toBe(120);
      budget.form.exp = 5000;
      budget.save();
      expect(readTunerBudget(localStorage.getItem(TUNER_BUDGET_KEY))).toMatchObject({ tuners: 120, exp: 5000 });
    });
    scope.stop();
  });
});
