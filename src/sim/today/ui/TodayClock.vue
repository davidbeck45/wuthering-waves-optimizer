<template>
  <!-- Wuthering Tools+ /today: the server's clock, and which server -->
  <div class="td-clock">
    <span class="td-clock__line">
      Server
      <b class="td-num" data-test-today-server-time>{{ clock.time }}<span class="td-clock__sec">{{ secs }}</span>{{ clock.half ? ` ${clock.half}` : "" }}</b>
      <span>{{ fmtDay(t.nowSec.value, "server", offset) }}</span>
      <span v-if="showLocal" class="td-num">(your time {{ fmtClock(t.nowSec.value, "local", offset) }})</span>
    </span>
    <!-- while the server is only a guess the notice above asks for it: one choice at a time -->
    <label v-if="!t.regionGuessed.value" class="td-clock__pick">
      <span class="sr-only">Your server</span>
      <select
        class="select select-bordered select-sm td-clock__region"
        :value="t.serverId.value"
        data-test-today-region
        @change="t.setRegion(($event.target as HTMLSelectElement).value as ServerRegionId)">
        <option v-for="region in SERVER_REGIONS" :key="region.id" :value="region.id">{{ region.label }} · {{ utcLabel(region.offsetHours) }}</option>
      </select>
    </label>
  </div>
</template>

<script setup lang="ts">
import { computed, inject } from "vue";
import { SERVER_REGIONS } from "../../convene/banners";
import type { ServerRegionId } from "../../convene/prefs";
import { clockParts, fmtClock, fmtDay } from "../format";
import { browserOffsetMinutes, utcLabel } from "../resets";
import { TODAY_KEY, type TodayModel } from "../useToday";

const t = inject(TODAY_KEY) as TodayModel;
const offset = computed(() => t.offsetHours.value);
const clock = computed(() => clockParts(t.nowSec.value, "server", offset.value));
const secs = computed(() => `:${String(new Date(t.nowSec.value).getUTCSeconds()).padStart(2, "0")}`);
/** the device's clock differs from the server's */
const showLocal = computed(() => browserOffsetMinutes(t.now.value) !== offset.value * 60);
</script>

<style scoped>
.td-clock {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.35rem 1rem;
  font-size: var(--plus-fs-small, 0.8rem);
  color: oklch(var(--bc) / 0.72);
}
.td-clock__line {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 0.4rem;
}
.td-clock__line b {
  font-size: var(--plus-fs-body, 0.9rem);
  color: oklch(var(--bc));
}
.td-clock__sec {
  font-weight: 500;
  color: oklch(var(--bc) / 0.65);
}
.td-clock__region {
  max-width: 12rem;
}
</style>
