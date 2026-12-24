<template>
  <!-- Wuthering Tools+ /today: what to know first — the two resets, when Waveplates are full, what ends next, and the
       server's clock under them (on a phone it is at the foot of the page) -->
  <section class="td-now" aria-label="Right now" data-test-today-now>
    <div class="plus-stats td-now__tiles">
      <StatTile label="Daily reset" :value="fmtDuration(dailyLeft)" :sub="when(r.daily.nextMs)" :meter="r.daily.progress" :meter-tone="dailyLeft < 2 * HOUR ? 'warn' : undefined" data-test-today-daily />
      <StatTile label="Weekly reset" :value="fmtDuration(weeklyLeft)" :sub="when(r.weekly.nextMs)" :meter="r.weekly.progress" :meter-tone="weeklyLeft < 12 * HOUR ? 'warn' : undefined" data-test-today-weekly />
      <StatTile :label="wp && !wp.full ? 'Waveplates full in' : 'Waveplates'" :value="wpValue" :sub="wpSub" :meter="wp ? Math.min(1, wp.waveplates / W.max) : 0" :meter-tone="wp?.full ? 'warn' : undefined" to="/today#waveplates" data-test-today-wp-tile />
      <StatTile label="Ends next" :value="next ? fmtDuration(next.endMs - t.now.value) : t.newsLoading.value ? '…' : 'Nothing dated'" data-test-today-next>
        <template #sub><span class="td-now__next">{{ next?.name ?? "No event or cycle has an end date" }}</span></template>
      </StatTile>
    </div>

    <TodayClock v-if="clock" class="td-now__clock" />
  </section>
</template>

<script setup lang="ts">
import { computed, inject } from "vue";
import StatTile from "../../ui/StatTile.vue";
import { fmtDuration, fmtWhen } from "../format";
import { endingsOf } from "../nextEnd";
import { HOUR_MS as HOUR } from "../resets";
import { RULES } from "../rules";
import { TODAY_KEY, type TodayModel } from "../useToday";
import TodayClock from "./TodayClock.vue";

withDefaults(defineProps<{ clock?: boolean }>(), { clock: true });

const t = inject(TODAY_KEY) as TodayModel;
const W = RULES.waveplates;
const offset = computed(() => t.offsetHours.value);
const r = computed(() => t.resets.value);
const dailyLeft = computed(() => r.value.daily.nextMs - t.nowSec.value);
const weeklyLeft = computed(() => r.value.weekly.nextMs - t.nowSec.value);
const when = (ms: number): string => fmtWhen(ms, t.now.value, t.timeMode.value, offset.value);

const wp = computed(() => t.waveplates.value);
const wpValue = computed(() => {
  const p = wp.value;
  if (!p) return "Not set";
  return p.fullAt && !p.full ? fmtDuration(p.fullAt - t.nowSec.value) : "Full now";
});
const wpSub = computed(() => {
  const p = wp.value;
  if (!p) return "Enter how many you have";
  return p.fullAt && !p.full ? `${p.waveplates} of ${W.max}, ${when(p.fullAt)}` : "Spend some to keep the full rate";
});

const next = computed(() => endingsOf([...t.buckets.value.endingSoon, ...t.buckets.value.live], t.cycles.value, t.now.value)[0] ?? null);
</script>

<style scoped>
.td-now {
  margin-bottom: var(--plus-gap-block, 1rem);
}
/* four in a row or two by two, never three and one */
.td-now__tiles {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
@media (min-width: 900px) {
  .td-now__tiles {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
.td-now__next {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
@media (max-width: 767px) {
  .td-now__next {
    white-space: normal;
  }
}
.td-now__clock {
  margin-top: 0.6rem;
}
</style>
