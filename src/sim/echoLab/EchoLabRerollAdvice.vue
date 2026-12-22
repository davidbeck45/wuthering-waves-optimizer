<template>
  <template v-if="lines.length < 5">
    <p class="rounded-lg bg-base-200 px-3 py-2 text-sm opacity-80">{{ lines.length }} of 5 lines: finish tuning it first (see Tune or Feed).</p>
  </template>
  <template v-else-if="advice && 'error' in advice">
    <p class="rounded-lg bg-base-200 px-3 py-2 text-sm text-error">{{ errorWords((advice as { error: string }).error) }}</p>
  </template>
  <template v-else>
    <!-- table-fixed: the line cell truncates instead of widening the card; below sm Fresh sits under Worth -->
    <table class="reroll__lines w-full table-fixed text-sm">
      <thead>
        <tr class="text-[0.65rem] uppercase tracking-wide opacity-60">
          <th class="pb-1 text-left align-bottom font-semibold">Line</th>
          <th class="w-[4.1rem] pb-1 text-right align-bottom font-semibold sm:w-[4.75rem]" title="what the build loses without this line">Worth<span class="block font-normal normal-case tracking-normal sm:hidden">fresh</span></th>
          <th class="w-[4.75rem] pb-1 text-right align-bottom font-semibold max-sm:hidden" title="what a fresh random line in its place is worth on average">Fresh</th>
          <th class="w-[3.2rem] pb-1 text-right align-bottom font-semibold sm:w-[6.25rem]"><span class="sr-only">Advice</span></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="line in rows" :key="line.key" class="border-t border-base-200" :data-test-echo-lab-reroll-line="line.chip ?? 'pending'" :data-test-echo-lab-reroll-er-floor="line.erFloor ? '' : undefined">
          <td class="py-1 pr-1">
            <span class="flex min-w-0 items-center gap-1.5">
              <img v-if="substatIcon(line.key)" :src="substatIcon(line.key) ?? undefined" alt="" class="el-icon" loading="lazy" />
              <span class="truncate">{{ lineText(line.key, line.value) }}</span>
            </span>
          </td>
          <td class="py-1 text-right font-mono text-xs tabular-nums">
            <span class="block">{{ line.worth === null ? "…" : signedPct(line.worth, 2) }}</span>
            <span class="block opacity-60 sm:hidden">{{ line.fresh === null ? "…" : signedPct(line.fresh, 2) }}</span>
          </td>
          <td class="py-1 pl-2 text-right font-mono text-xs tabular-nums opacity-70 max-sm:hidden">{{ line.fresh === null ? "…" : signedPct(line.fresh, 2) }}</td>
          <td class="py-1 pl-1 text-right sm:pl-2">
            <!-- the chips follow the plan headlined under the table (planChips): its re-rolled lines, numbered, and its locks -->
            <span v-if="line.chip === 'reroll'" class="el-chip el-chip--reroll max-sm:px-1.5" :title="`Re-roll this line (${ordinal(line.order ?? 1)} of the plan's ${plan?.rerolledFields.length ?? 1})`" :aria-label="`Re-roll, line ${line.order} of the plan`">
              <svg viewBox="0 0 24 24" class="size-3 sm:hidden" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" /></svg><span class="max-sm:hidden">Re-roll</span><span class="opacity-60">#{{ line.order }}</span>
            </span>
            <span v-else-if="line.chip === 'lock'" class="el-chip el-chip--lock max-sm:px-1.5" :aria-label="line.erFloor ? erChipLabel('Lock', line.erUnknown) : 'Lock'" :title="line.erFloor ? erChipTitle('Lock', line.erUnknown) : 'Lock this line when you re-roll'">
              <svg viewBox="0 0 24 24" class="size-3" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg><span class="max-sm:hidden">Lock</span><span v-if="line.erFloor" class="text-[0.65rem]">ER</span>
            </span>
            <span v-else-if="line.chip === 'keep'" class="el-chip el-chip--lock max-sm:px-1.5" :aria-label="line.erFloor ? erChipLabel('Keep', line.erUnknown) : 'Keep: no re-roll pays on this echo'" :title="line.erFloor ? erChipTitle('Keep', line.erUnknown) : 'Keep: no re-roll pays on this echo'">
              <svg viewBox="0 0 24 24" class="size-3 sm:hidden" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10" /></svg><span class="max-sm:hidden">Keep</span><span v-if="line.erFloor" class="text-[0.65rem]">ER</span>
            </span>
            <span v-else class="loading loading-dots loading-xs opacity-50"></span>
          </td>
        </tr>
      </tbody>
    </table>
    <p v-if="erNote" class="mt-1 text-xs leading-snug opacity-80" data-test-echo-lab-reroll-er-note>
      {{ erNote }}
    </p>

    <div v-if="result" class="mt-auto pt-3">
      <div v-if="plan" class="rounded-lg bg-base-200 px-3 py-2 text-sm" data-test-echo-lab-reroll-plan>
        <div class="font-semibold">{{ planTitle(plan!) }}</div>
        <div class="text-xs" data-test-echo-lab-reroll-plan-lines>{{ planLinesText(plan!, result!.lines) }}</div>
        <div class="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs tabular-nums opacity-80">
          <span>{{ pct(plan!.pImprove, 0) }} {{ improveLabel }}</span>
          <span class="el-up">{{ signedPct(plan!.expectedGain, 2) }} expected</span>
          <span>{{ plan!.cost }} Transducer{{ plan!.cost === 1 ? "" : "s" }} / try</span>
          <span v-if="plan!.transducersPerSuccess">≈ {{ plan!.transducersPerSuccess!.toFixed(1) }} Transducers per success</span>
        </div>
      </div>
      <div v-else class="rounded-lg bg-base-200 px-3 py-2 text-sm opacity-80" data-test-echo-lab-reroll-keep>{{ keepText }}</div>
      <details class="reroll__plans mt-2 text-xs">
        <summary class="cursor-pointer select-none opacity-70 hover:opacity-100">All lock plans</summary>
        <table class="mt-1 w-full table-fixed tabular-nums">
          <thead>
            <tr class="align-bottom leading-tight opacity-60">
              <!-- below lg a card is too narrow for the long headers ("Transducers" broke mid-word): one short
              word each, spelled out in the line under the table -->
              <th class="w-[3.5rem] pb-1 text-left font-medium"><span class="max-lg:hidden">Lines locked</span><span class="lg:hidden">Locks</span></th>
              <th class="pb-1 text-right font-medium"><span class="max-lg:hidden">Transducers a try</span><span class="lg:hidden">Cost</span></th>
              <th class="pb-1 text-right font-medium"><span class="max-lg:hidden">Chance to improve</span><span class="lg:hidden">Odds</span></th>
              <th class="pb-1 text-right font-medium"><span class="max-lg:hidden">Expected gain</span><span class="lg:hidden">Gain</span></th>
              <th class="pb-1 text-right font-medium"><span class="max-lg:hidden">Transducers per success</span><span class="lg:hidden">Per win</span></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in result!.plans" :key="p.locks" :class="{ 'font-semibold text-primary': p === plan }">
              <td>{{ p.locks }}</td>
              <td class="text-right">{{ p.cost }}</td>
              <td class="text-right">{{ pct(p.pImprove, 0) }}</td>
              <td class="text-right">{{ signedPct(p.expectedGain, 2) }}</td>
              <td class="text-right">{{ p.transducersPerSuccess ? p.transducersPerSuccess.toFixed(1) : "—" }}</td>
            </tr>
          </tbody>
        </table>
        <p class="mt-1 opacity-60 lg:hidden" data-test-echo-lab-reroll-plans-legend>
          Locks = lines locked · Cost = Transducers a try · Odds = chance to improve · Gain = expected damage gain · Per win = Transducers per success.
        </p>
        <p class="mt-1 opacity-60">Each row is the best set of lines to keep at that count, out of every way to keep that many. Expected gain keeps the better of the old and new lines. A try costs 1 Transducer with up to two lines kept, 2 with three, 3 with four: the game's rule since version 3.1.</p>
      </details>
    </div>
  </template>
</template>

<script setup lang="ts">
// Wuthering Tools+ Echo Lab — one echo's re-roll advice: its lines marked lock or re-roll against a fresh line's worth, the
// Energy Regen note, and the lock plan that pays best per Transducer with every other plan under it. Drawn for each echo a
// resonator wears (EchoLabReroll.vue) and for a spare echo judged on them (EchoLabRerollSpares.vue, 2026-12-01), where a
// plan's chance and gain are against the echo worn in that slot.
import { computed } from "vue";
import type { LockPlan, RerollAdviceResult } from "./rerollAdvice";
import { planChips, type PlanChip } from "./rerollPick";
import { shortBy, showNeed } from "../energy/energyNeed";
import { characterName, lineText, pct, planLinesText, signedPct, substatIcon, worthwhilePlan, errorWords } from "./echoLabView";

const props = withDefaults(
  defineProps<{
    /** the echo's lines as it is (shown while the advice runs) */
    lines: ReadonlyArray<{ key: string; value: number }>;
    advice: RerollAdviceResult | { error: string } | null;
    /** what a plan's chance is a chance of */
    improveLabel?: string;
    /** the box when no plan pays */
    keepText?: string;
  }>(),
  { improveLabel: "to improve", keepText: "Keep as is: no re-roll gains even 0.05% on average." },
);

const result = computed<RerollAdviceResult | null>(() => (props.advice && !("error" in props.advice) ? props.advice : null));
const plan = computed<LockPlan | null>(() => worthwhilePlan(result.value?.recommended));

interface LineRow {
  key: string;
  value: number;
  worth: number | null;
  fresh: number | null;
  /** the chip, from the plan the card headlines (planChips); null while the advice runs */
  chip: PlanChip | null;
  /** a re-rolled line's place in the plan (1 = most worth replacing) */
  order: number | null;
  /** an Energy Regen line the advice keeps: the build needs it to stay at its ER need, or no need is known */
  erFloor: boolean;
  /** kept because the app knows no Energy Regen need for the character (in no saved team and no team marked as played), not because one says so */
  erUnknown: boolean;
}
const rows = computed<LineRow[]>(() => {
  const r = result.value;
  if (!r) return props.lines.map((l) => ({ ...l, worth: null, fresh: null, chip: null, order: null, erFloor: false, erUnknown: false }));
  const chips = planChips(r.lines, plan.value);
  return [...r.lines]
    .sort((a, b) => a.field - b.field)
    .map((l) => ({ key: l.key, value: l.value, worth: l.worth, fresh: l.freshWorth, chip: chips.get(l.field)?.chip ?? "lock", order: chips.get(l.field)?.order ?? null, erFloor: !!l.erFloor, erUnknown: !!l.erFloor && r.erNeed == null }));
});
/** the words on a chip that keeps an Energy Regen line: a need holds it, or the app knows none and takes no chance */
const erChipLabel = (verb: "Lock" | "Keep", unknown: boolean): string => (unknown ? `${verb}: Energy Regen is kept, the app knows no need for this resonator` : `${verb}: the build needs this Energy Regen`);
const erChipTitle = (verb: "Lock" | "Keep", unknown: boolean): string =>
  unknown ? `${verb}: the app knows no Energy Regen need for this resonator (in no saved team and no team you play), so it never advises re-rolling this line` : `${verb}: without this line the build falls under its Energy Regen need`;
const ordinal = (n: number): string => (n === 1 ? "first" : n === 2 ? "second" : n === 3 ? "third" : n === 4 ? "fourth" : "fifth");

/** the sentence under an echo whose ER line the floor locks */
const erNote = computed<string | null>(() => {
  const r = result.value;
  const line = r?.lines.find((l) => l.erFloor);
  if (!r || !line) return null;
  const keep = `Keep ${lineText(line.key, line.value)}`;
  // no need the app knows: the line is kept because nothing says the build can lose it
  if (r.erNeed == null)
    return `${keep}: the app knows no Energy Regen need for ${characterName(r.characterId)} (in no saved team and no team you play), so it never advises re-rolling this line. Mark the team you play them in on the Transducers tab or the Energy check (or save it) and the app will know; the Transducers tab can also read the echoes without this rule.`;
  const need = `${showNeed(r.erNeed).toFixed(1)}%`;
  if (r.erHave == null) return `${keep}: the build needs ${need} Energy Regen, and re-rolling this line would leave it short.`;
  const have = `${(Math.round(r.erHave * 10) / 10).toFixed(1)}%`;
  // how short the build would be without the line, and whether it is short already
  const without = shortBy(r.erNeed, r.erHave - line.value).toFixed(1);
  const already = shortBy(r.erNeed, r.erHave);
  return already > 0
    ? `${keep}: the build has ${have} Energy Regen against a need of ${need}, already ${already.toFixed(1)} points short; re-rolling this line would leave it ${without} points short.`
    : `${keep}: the build has ${have} Energy Regen against a need of ${need}; re-rolling this line would leave it ${without} points short.`;
});

const planTitle = (p: LockPlan): string => (p.locks ? `Lock ${p.locks}, re-roll ${p.rerolledFields.length}` : `Re-roll all ${p.rerolledFields.length}`);
</script>
