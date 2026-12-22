<template>
  <!-- Wuthering Tools+ /today: what to know first — the two resets, when Waveplates are full, what ends next — and the
       server's clock under them with the choice of server -->
  <section class="td-now" aria-label="Right now" data-test-today-now>
    <div class="plus-stats td-now__tiles">
      <StatTile label="Daily reset" :value="fmtDuration(dailyLeft)" :sub="when(r.daily.nextMs)" :meter="r.daily.progress" :meter-tone="dailyLeft < 2 * HOUR ? 'warn' : undefined" data-test-today-daily />
      <StatTile label="Weekly reset" :value="fmtDuration(weeklyLeft)" :sub="when(r.weekly.nextMs)" :meter="r.weekly.progress" :meter-tone="weeklyLeft < 12 * HOUR ? 'warn' : undefined" data-test-today-weekly />
      <StatTile :label="wp && !wp.full ? 'Waveplates full in' : 'Waveplates'" :value="wpValue" :sub="wpSub" :meter="wp ? Math.min(1, wp.waveplates / W.max) : 0" :meter-tone="wp?.full ? 'warn' : undefined" to="/today#waveplates" data-test-today-wp-tile />
      <StatTile label="Ends next" :value="next ? fmtDuration(next.endMs - t.now.value) : t.newsLoading.value ? '…' : 'Nothing dated'" data-test-today-next>
        <template #sub><span class="td-now__next">{{ next?.name ?? "No event or cycle has an end date" }}</span></template>
      </StatTile>
    </div>

    <div class="td-now__clock">
      <span class="td-now__line">
        Server
        <b class="td-num" data-test-today-server-time>{{ clock.time }}<span class="td-now__sec">{{ secs }}</span>{{ clock.half ? ` ${clock.half}` : "" }}</b>
        <span>{{ fmtDay(t.nowSec.value, "server", offset) }}</span>
        <span v-if="showLocal" class="td-num">(your time {{ fmtClock(t.nowSec.value, "local", offset) }})</span>
      </span>
      <!-- while the server is only a guess the notice above asks for it: one choice at a time -->
      <label v-if="!t.regionGuessed.value" class="td-now__pick">
        <span class="sr-only">Your server</span>
        <select
          class="select select-bordered select-sm td-now__region"
          :value="t.serverId.value"
          data-test-today-region
          @change="t.setRegion(($event.target as HTMLSelectElement).value as ServerRegionId)">
          <option v-for="region in SERVER_REGIONS" :key="region.id" :value="region.id">{{ region.label }} · {{ utcLabel(region.offsetHours) }}</option>
        </select>
      </label>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, inject } from "vue";
import { SERVER_REGIONS } from "../../convene/banners";
import type { ServerRegionId } from "../../convene/prefs";
import StatTile from "../../ui/StatTile.vue";
import { clockParts, fmtClock, fmtDay, fmtDuration, fmtWhen } from "../format";
import { endingsOf } from "../nextEnd";
import { browserOffsetMinutes, HOUR_MS as HOUR, utcLabel } from "../resets";
import { RULES } from "../rules";
import { TODAY_KEY, type TodayModel } from "../useToday";

const t = inject(TODAY_KEY) as TodayModel;
const W = RULES.waveplates;
const offset = computed(() => t.offsetHours.value);
const r = computed(() => t.resets.value);
const clock = computed(() => clockParts(t.nowSec.value, "server", offset.value));
const secs = computed(() => `:${String(new Date(t.nowSec.value).getUTCSeconds()).padStart(2, "0")}`);
const dailyLeft = computed(() => r.value.daily.nextMs - t.nowSec.value);
const weeklyLeft = computed(() => r.value.weekly.nextMs - t.nowSec.value);
/** the device's clock differs from the server's */
const showLocal = computed(() => browserOffsetMinutes(t.now.value) !== offset.value * 60);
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
/* the kit draws its bar in ProgressCard.vue's styles, which this page does not load (reported to the kit, batch 31) */
.td-now__tiles :deep(.plus-meter) {
  position: relative;
  display: block;
  height: 0.38rem;
  border-radius: 9999px;
  background: oklch(var(--bc) / 0.1);
  overflow: hidden;
}
.td-now__tiles :deep(.plus-meter__fill) {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: oklch(var(--p));
}
.td-now__tiles :deep(.plus-meter--warn > .plus-meter__fill) {
  background: oklch(var(--wa));
}
.td-now__next {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.td-now__clock {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.35rem 1rem;
  margin-top: 0.6rem;
  font-size: var(--plus-fs-small, 0.8rem);
  color: oklch(var(--bc) / 0.72);
}
.td-now__line {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 0.4rem;
}
.td-now__line b {
  font-size: var(--plus-fs-body, 0.9rem);
  color: oklch(var(--bc));
}
.td-now__sec {
  font-weight: 500;
  color: oklch(var(--bc) / 0.65);
}
.td-now__region {
  max-width: 12rem;
}
</style>
