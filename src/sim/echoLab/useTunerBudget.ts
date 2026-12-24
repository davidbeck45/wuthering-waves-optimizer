// Wuthering Tools+ Echo Lab — the Tuners and Echo EXP the player typed on "Level next": one form for the page, kept in
// this browser (tunerBudget.ts reads and writes the record). The fields and the lists that spend them are components of
// their own (EchoLabTunerFields.vue, EchoLabPlan.vue).
import { computed, reactive, ref } from "vue";
import { EMPTY_BUDGET, TUNER_BUDGET_KEY, normalizeBudget, readTunerBudget, writeTunerBudget, type TunerBudget } from "./tunerBudget";

const form = reactive<Record<keyof TunerBudget, string | number | null>>({ ...EMPTY_BUDGET });
const weeklyOpen = ref(false);
/** the numbers as typed, read as a budget */
const budget = computed(() => normalizeBudget(form));
const hasInput = computed(() => Object.values(budget.value).some((v) => v !== null));

/** read what this browser holds (when the page opens: another tab or an import may have changed it) */
function load(): void {
  let saved: TunerBudget;
  try {
    saved = readTunerBudget(typeof localStorage !== "undefined" ? localStorage.getItem(TUNER_BUDGET_KEY) : null);
  } catch {
    saved = { ...EMPTY_BUDGET };
  }
  Object.assign(form, saved);
  weeklyOpen.value = saved.weeklyTuners !== null || saved.weeklyExp !== null;
}
function save(): void {
  try {
    localStorage.setItem(TUNER_BUDGET_KEY, writeTunerBudget(budget.value));
  } catch {
    // no storage: the numbers still plan for this visit
  }
}
function clear(): void {
  Object.assign(form, EMPTY_BUDGET);
  weeklyOpen.value = false;
  try {
    localStorage.removeItem(TUNER_BUDGET_KEY);
  } catch {
    // nothing stored
  }
}

export const useTunerBudget = () => ({ form, budget, weeklyOpen, hasInput, load, save, clear });
