<template>
  <section class="plus-card plan" aria-labelledby="pull-plan" data-test-convene-plan>
    <h2 id="pull-plan" class="plan__head" data-test-convene-plan-answer>
      About <b class="plus-num" data-test-convene-plan-pulls>{{ fmtInt(pulls) }}</b> {{ pulls === 1 ? "pull" : "pulls" }} by {{ endDay }}
    </h2>
    <div class="plan__have">
      <label class="plan__field plan__field--wide">
        <span>Astrite + Lunite</span>
        <input type="number" inputmode="numeric" min="0" class="input input-bordered input-sm plus-num" placeholder="0" :value="shown('have', have)" data-test-convene-advisor-budget @input="type('have', $event)" @change="leave('have', $event)" @blur="leave('have', $event)" />
      </label>
      <label class="plan__field">
        <span>Radiant Tides</span>
        <input type="number" inputmode="numeric" min="0" class="input input-bordered input-sm plus-num" placeholder="0" :value="shown('radiant', plan.radiant)" data-test-convene-plan-radiant @input="type('radiant', $event)" @change="leave('radiant', $event)" @blur="leave('radiant', $event)" />
      </label>
      <label class="plan__field">
        <span>Forging Tides</span>
        <input type="number" inputmode="numeric" min="0" class="input input-bordered input-sm plus-num" placeholder="0" :value="shown('forging', plan.forging)" data-test-convene-plan-forging @input="type('forging', $event)" @change="leave('forging', $event)" @blur="leave('forging', $event)" />
      </label>
    </div>

    <!-- under the fields: it grows by a line with the first amount, and pushed the field away from the finger typing in it -->
    <p class="plan__sum" data-test-convene-plan-sum>
      {{ sumText }}<template v-if="tidesText">, plus {{ tidesText }}</template>. {{ endText }}
    </p>

    <div class="plan__by">
      <SegControl v-model="by" label="Save until" :options="byOptions" data-test-convene-plan-by />
      <input v-if="by === OWN" type="date" class="input input-bordered input-sm" aria-label="Your own day" :min="serverDay(now, offsetHours)" :max="serverDay(now + 730 * DAY_MS, offsetHours)" :value="ownDay" data-test-convene-plan-own @change="setOwnDay" @blur="showOwnDay" />
      <label class="plan__switch">
        <input type="checkbox" class="toggle toggle-primary toggle-sm" :checked="plan.subscription" data-test-convene-plan-subscription @change="change({ subscription: checked($event) })" />
        <span>Lunite Subscription</span>
      </label>
    </div>

    <Fold title="Where they come from" data-test-convene-plan-income>
      <ul class="plan__lines">
        <li v-for="l in lines" :key="l.id">
          <label class="plan__line" :class="{ 'plan__line--off': isOff(l, plan.off) }" :data-test-convene-plan-line="l.id">
            <input type="checkbox" class="checkbox checkbox-xs" :checked="!isOff(l, plan.off)" @change="setLine(l, checked($event))" />
            <span class="min-w-0 flex-1">
              {{ l.lateMs == null ? l.label : `${INCOME[l.source].name}, last reset` }}
              <small v-if="l.lateMs != null">Resets {{ fmtDuration(end.endMs - l.lateMs) }} before the end: only if you play it in that time.</small>
              <small v-else>{{ l.count }} × {{ l.each }}</small>
            </span>
            <span class="plus-num">{{ fmtInt(l.total) }}</span>
          </label>
        </li>
        <li class="plan__line">
          <label for="plan-extra" class="min-w-0 flex-1">Events, codes and the rest <small>Not forecast: type your own number.</small></label>
          <input id="plan-extra" type="number" inputmode="numeric" min="0" class="input input-bordered input-sm w-24 plus-num" placeholder="0" :value="shown('extra', plan.extra)" data-test-convene-plan-extra @input="type('extra', $event)" @change="leave('extra', $event)" @blur="leave('extra', $event)" />
        </li>
      </ul>
      <p class="plan__note">
        Counts the resets still to come on your server. What is open now counts as done. Amounts from the wiki, read on {{ fmtDate(INCOME_CHECKED) }}:
        <template v-for="(s, i) in sources" :key="s.url"><a :href="s.url" target="_blank" rel="noopener noreferrer" class="plus-link">{{ s.name }}</a>{{ i < sources.length - 1 ? ", " : "" }}</template>; the Matrix from
        <a :href="INCOME.matrix.url" target="_blank" rel="noopener noreferrer" class="plus-link">Kuro's 4.0 notice</a>.
      </p>
    </Fold>

    <div class="plan__order">
      <h3 class="plan__sub">In this order</h3>
      <ol v-if="queue.length" ref="list" class="plan__targets" data-test-convene-plan-targets>
        <li v-for="(t, i) in queue" :key="t.key" class="plan__target" :data-test-convene-plan-target="t.target.item.name">
          <ConveneItemIcon :name="t.target.item.name" :item-key="t.target.item.key" :kind="t.target.kind" size="sm" />
          <span class="plan__wish">
            <span class="plan__name">{{ t.target.item.name }}<template v-if="t.copy > 1">, copy {{ t.copy }}</template></span>
            <span class="plan__chance"><b class="plus-num" data-test-convene-plan-chance>{{ fmtChance(chances[i] ?? 0) }}</b> by {{ dayOf(Math.min(t.target.endMs, end.endMs)) }}</span>
          </span>
          <span class="plan__moves">
            <button type="button" class="plus-btn plus-btn--ghost plus-btn--icon" :disabled="i === 0" :aria-label="`Move ${t.target.item.name} up`" data-test-convene-plan-up @click="move(i, -1)"><svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 15l6-6 6 6" stroke-linecap="round" stroke-linejoin="round" /></svg></button>
            <button type="button" class="plus-btn plus-btn--ghost plus-btn--icon" :disabled="i === queue.length - 1" :aria-label="`Move ${t.target.item.name} down`" data-test-convene-plan-down @click="move(i, 1)"><svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 9l6 6 6-6" stroke-linecap="round" stroke-linejoin="round" /></svg></button>
            <button type="button" class="plus-btn plus-btn--ghost plus-btn--icon" :aria-label="`Remove ${t.target.item.name}`" data-test-convene-plan-remove @click="remove(i)"><svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke-linecap="round" /></svg></button>
          </span>
        </li>
      </ol>
      <select v-if="queue.length < PLAN_LIMITS.targets" ref="picker" class="select select-bordered select-sm plan__add" :aria-label="queue.length ? 'Add the next target' : 'Add what you want first'" data-test-convene-plan-add @change="add">
        <option value="">{{ queue.length ? "Add the next one" : "Add what you want first" }}</option>
        <option v-for="t in choices" :key="t.id" :value="t.id">{{ t.item.name }}{{ t.bannerId ? `, ${t.kind}` : "" }}</option>
      </select>
      <p v-if="queue.length" class="plan__note">The chance to have it and everything above it<template v-if="endsDiffer">, each by the day its own banner ends</template>, from your pity.</p>
    </div>
  </section>
</template>

<script setup lang="ts">
// Wuthering Tools+ — "How far do my pulls get me?" on the Pull advisor (batch 36, P1), where the Budget field was. The
// answer first; under it what the player has, until when, and the wishes in order with one chance each. The income it
// counts on is income.ts, the chances pullQueue.ts; the inputs live in Convene's preferences (usePullPlan.ts).
import { computed, nextTick, onBeforeUnmount, ref, toRef } from "vue";
import type { AdviceTarget, PoolPityInput } from "../advisor";
import { INCOME, INCOME_CHECKED, isOff, type IncomeLine } from "../income";
import { PLAN_LIMITS, serverDay, unnamedTargets, wholeAmount } from "../pullPlan";
import { queueChances, type QueueTarget } from "../pullQueue";
import { fmtDate, fmtDuration, fmtInt } from "../../display/format";
import { DAY_MS } from "../../today/resets";
import Fold from "../../ui/Fold.vue";
import SegControl from "../../ui/SegControl.vue";
import ConveneItemIcon from "./ConveneItemIcon.vue";
import { fmtChance, fmtServerTime } from "./format";
import { useConvenePrefs } from "./useConvene";
import { usePullPlan } from "./usePullPlan";

const props = defineProps<{
  /** the featured items on the running banners; empty between two banners */
  targets: readonly AdviceTarget[];
  pity: Record<number, PoolPityInput>;
}>();

const OWN = "own";
const prefs = useConvenePrefs();
const { plan, ends, end, lines, have, income, pulls, astritePullsFor, change, now, offsetHours } = usePullPlan(toRef(props, "targets"));

const checked = (e: Event): boolean => (e.target as HTMLInputElement).checked;
const typed = (e: Event): string => (e.target as HTMLInputElement).value;
const dayOf = (ms: number): string => fmtServerTime(ms, offsetHours.value, { time: false });

// ── the answer ──
const endDay = computed(() => dayOf(end.value.endMs).replace(" ", "\u00a0"));
const sumText = computed(() => {
  const toCome = income.value + plan.value.extra;
  return have.value ? `${fmtInt(have.value)} Astrite and Lunite you have, ${fmtInt(toCome)} Astrite to come` : `${fmtInt(toCome)} Astrite to come`;
});
const tidesText = computed(() => {
  const tides = [
    [plan.value.radiant, "Radiant", "resonators"],
    [plan.value.forging, "Forging", "weapons"],
  ] as const;
  return tides.flatMap(([n, name, use]) => (n ? [`${fmtInt(n)} ${name} ${n === 1 ? "Tide" : "Tides"} for ${use} only`] : [])).join(" and ");
});
const endText = computed(() => {
  const { what, endMs } = end.value;
  if (!what) return "";
  return `${what.charAt(0).toUpperCase()}${what.slice(1)} ${what.endsWith("s") ? "end" : "ends"} ${fmtServerTime(endMs, offsetHours.value, { time: plan.value.by !== "version" })}${plan.value.by === "version" ? "" : " server time"}.`;
});

// ── what the player types ──
type Amount = "have" | "extra" | "radiant" | "forging";
/** counted this long after the last key, so a long number is one count */
const COUNT_MS = 250;
/** the field being typed in keeps the player's own text (and their caret) until it is left; what is counted stands in it then */
const draft = ref<{ field: Amount; text: string } | null>(null);
let timer: ReturnType<typeof setTimeout> | undefined;
const shown = (field: Amount, n: number): string | number => (draft.value?.field === field ? draft.value.text : n || "");
function count(field: Amount, text: string): number {
  clearTimeout(timer);
  timer = undefined;
  const n = wholeAmount(text, field === "radiant" || field === "forging" ? PLAN_LIMITS.tides : PLAN_LIMITS.astrite);
  if (n === (field === "have" ? have.value : plan.value[field])) return n;
  if (field === "have") prefs.value = { ...prefs.value, budgetAstrite: n || null };
  else change({ [field]: n });
  return n;
}
function type(field: Amount, e: Event): void {
  const text = typed(e);
  draft.value = { field, text };
  clearTimeout(timer);
  timer = setTimeout(() => count(field, text), COUNT_MS);
}
/** "-5" or "12.5" would stay there beside a sum without it */
function leave(field: Amount, e: Event): void {
  const n = count(field, typed(e));
  draft.value = null;
  (e.target as HTMLInputElement).value = n ? String(n) : "";
}
onBeforeUnmount(() => {
  if (timer !== undefined && draft.value) count(draft.value.field, draft.value.text);
});
function setLine(line: IncomeLine, on: boolean): void {
  const rest = plan.value.off.filter((id) => id !== line.id && !(on && id === line.source));
  change({ off: on ? rest : [...rest, line.id] });
}
const sources = [
  { name: "Activity", url: INCOME.daily.url },
  { name: "Tower", url: INCOME.toa.url },
  { name: "Wastes", url: INCOME.ww.url },
  { name: "Subscription", url: INCOME.subscription.url },
];

// ── until when ──
const byOptions = computed(() => [
  ...ends.value.map((e) => (e.value === "version" ? { value: e.value, label: `End of ${e.what.replace("version ", "")}` } : { value: e.value, label: dayOf(e.endMs), title: e.what })),
  { value: OWN, label: "Other", title: "Another day" },
]);
const by = computed<string>({
  get: () => (end.value.value.startsWith("own:") ? OWN : end.value.value),
  set: (value) => change({ by: value === OWN ? `own:${serverDay(end.value.endMs, offsetHours.value)}` : value }),
});
const ownDay = computed(() => end.value.value.replace("own:", ""));
/** a half-typed year ("0002") is a day long gone: it waits for the rest of it, and the field shows the plan's day again when left */
function setOwnDay(e: Event): void {
  const day = typed(e);
  const last = serverDay(now.value + 730 * DAY_MS, offsetHours.value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(day) && day >= serverDay(now.value, offsetHours.value)) change({ by: `own:${day > last ? last : day}` });
}
function showOwnDay(e: Event): void {
  (e.target as HTMLInputElement).value = ownDay.value;
}

// ── the wishes in order ──
const choices = computed<readonly AdviceTarget[]>(() => (props.targets.length ? props.targets : unnamedTargets(end.value.endMs)));
/** the kept wishes that can be pulled now; a banner that ended takes its wishes off the list */
const queue = computed(() => {
  const copies = new Map<string, number>();
  return plan.value.targets.flatMap((id) => {
    const target = choices.value.find((c) => c.id === id);
    if (!target) return [];
    const copy = (copies.get(id) ?? 0) + 1;
    copies.set(id, copy);
    return [{ key: `${id}#${copy}`, target, copy }];
  });
});
const endsDiffer = computed(() => new Set(queue.value.map((t) => Math.min(t.target.endMs, end.value.endMs))).size > 1);
/** as text: the clock ticks every half minute, and the chances are only worked out again when a figure in it moved */
const question = computed(() =>
  JSON.stringify({
    targets: queue.value.map(({ target: t }): QueueTarget => ({ kind: t.kind, poolType: t.poolType, alwaysFeatured: t.alwaysFeatured, astritePulls: astritePullsFor(t) })),
    pity: props.pity,
    radiant: plan.value.radiant,
    forging: plan.value.forging,
  }),
);
const chances = computed(() => {
  const { targets, ...options } = JSON.parse(question.value);
  return queueChances(targets, options);
});

const list = ref<HTMLElement | null>(null);
const picker = ref<HTMLSelectElement | null>(null);
const keep = (order: { target: AdviceTarget }[]): void => change({ targets: order.map((t) => t.target.id) });
function add(e: Event): void {
  const select = e.target as HTMLSelectElement;
  if (select.value) change({ targets: [...queue.value.map((t) => t.target.id), select.value] });
  select.value = "";
}
/** focus goes with the wish that moved, onto the same arrow, or the other one at the end of the list */
async function move(i: number, step: -1 | 1): Promise<void> {
  const order = [...queue.value];
  order.splice(i + step, 0, ...order.splice(i, 1));
  keep(order);
  await nextTick();
  const row = list.value?.children[i + step];
  const [up, down] = [...(row?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
  const same = step < 0 ? up : down;
  (same?.disabled ? (step < 0 ? down : up) : same)?.focus();
}
async function remove(i: number): Promise<void> {
  keep(queue.value.filter((_, j) => j !== i));
  await nextTick();
  picker.value?.focus();
}
</script>

<style scoped>
.plan {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.6rem;
  align-content: start;
}
.plan__head {
  font-size: 1.25rem;
  font-weight: 700;
  line-height: 1.25;
}
.plan__sum,
.plan__note,
.plan small {
  font-size: var(--plus-fs-small, 0.8rem);
  line-height: 1.4;
  color: oklch(var(--bc) / 0.75);
}
.plan small {
  display: block;
}
.plan__have {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1fr);
  gap: 0.5rem;
  align-items: end;
}
.plan__field {
  display: grid;
  gap: 0.2rem;
  min-width: 0;
  font-size: var(--plus-fs-small, 0.8rem);
}
.plan__field .input {
  width: 100%;
  min-width: 0;
}
.plan__by {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1rem;
}
.plan__by > .plus-seg {
  max-width: 100%;
}
.plan__switch {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 2rem;
  cursor: pointer;
  font-size: var(--plus-fs-body, 0.9rem);
}
.plan__line {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  min-height: 2.25rem;
  padding-block: 0.2rem;
  font-size: var(--plus-fs-body, 0.9rem);
  line-height: 1.3;
}
label.plan__line {
  cursor: pointer;
}
.plan__line--off > :last-child {
  text-decoration: line-through;
}
.plan__order {
  display: grid;
  gap: 0.4rem;
}
.plan__sub {
  font-size: var(--plus-fs-body, 0.9rem);
  font-weight: 600;
}
.plan__targets {
  display: grid;
  gap: 0.35rem;
}
.plan__target {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem;
  padding: 0.35rem 0.25rem 0.35rem 0.6rem;
  border-radius: 0.5rem;
  background: oklch(var(--b1) / 0.55);
}
/* where the name would be squeezed under this, the three buttons take a row of their own */
.plan__wish {
  flex: 1 1 7rem;
  min-width: 0;
  line-height: 1.25;
}
.plan__moves {
  display: flex;
  margin-left: auto;
}
.plan__name,
.plan__chance {
  display: block;
  margin-left: 0.4rem;
  font-size: var(--plus-fs-body, 0.9rem);
  overflow-wrap: anywhere;
}
.plan__chance {
  font-size: var(--plus-fs-small, 0.8rem);
  color: oklch(var(--bc) / 0.75);
}
.plan__chance b {
  color: oklch(var(--bc));
}
.plan__add {
  width: 100%;
  max-width: 22rem;
}
@media (pointer: coarse) {
  .plan__line,
  .plan__switch {
    min-height: 44px;
  }
  .plan__target .plus-btn {
    min-width: 44px;
    min-height: 44px;
    padding: 0;
  }
}
</style>
