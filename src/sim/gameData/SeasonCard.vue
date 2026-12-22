<template>
  <section class="season plus-card" :aria-label="`${mode}: the season`" v-bind="hook('season')">
    <span v-if="name" class="plus-tag season__name" v-bind="hook('season-badge')">{{ name }}</span>
    <span v-if="ended" class="season__over">ended</span>
    <span v-else-if="endsAt" class="season__left"><b class="plus-num" v-bind="hook('countdown')">{{ fmtDuration(endsAt - now) }}</b> left</span>
    <span v-else class="season__quiet" v-bind="waiting ? {} : hook('no-reset')">{{ waiting ? "Reading the season's dates" : "No season is running" }}</span>
    <span v-if="startsAt && endsAt" class="season__dates plus-num" v-bind="hook('dates')">{{ dates }}<template v-if="note"> ({{ note }})</template></span>
    <label class="season__server">
      <span>Server</span>
      <select v-model="region" class="season__select select select-bordered select-sm" v-bind="hook('region')">
        <option v-for="r in SERVER_REGIONS" :key="r.id" :value="r.id">{{ r.label }} ({{ utcLabel(r.offsetHours) }})</option>
      </select>
    </label>
  </section>
</template>

<script setup lang="ts">
// Wuthering Tools+ — an endgame mode's season in one row under the page's title (batch 31): which season, how long it
// still runs, its two days on the player's server clock, and that server. /endgame and /wastes drew it twice, with two
// ways to write a date ("2026-12-07 → 2027-01-04 04:00", "23 Nov – 21 Dec") and a countdown of their own.
//
// `hooks` names the page in the test ids: "toa" gives data-test-toa-season, -season-badge, -countdown, -dates, -region.
import { computed } from "vue";
import { SERVER_REGIONS } from "../convene/banners";
import { serverOffsetHours, type ServerRegionId } from "../convene/prefs";
import { fmtDateRange, fmtDuration } from "../display/format";
import { utcLabel } from "../today/resets";

const region = defineModel<ServerRegionId>("region", { required: true });
const props = withDefaults(
  defineProps<{
    /** the mode's name, for a screen reader */
    mode: string;
    hooks: string;
    name?: string;
    /** epoch ms */
    startsAt?: number | null;
    endsAt?: number | null;
    now: number;
    /** the season is over and the next one's data is not here yet */
    ended?: boolean;
    /** the dates have not been read yet */
    waiting?: boolean;
    resetHour?: number;
    /** a few words on where the dates come from, when that is not the game's own list */
    note?: string;
  }>(),
  { resetHour: 4 },
);

const hook = (part: string): Record<string, string> => ({ [`data-test-${props.hooks}-${part}`]: "" });
const dates = computed(
  () => `${fmtDateRange(props.startsAt, props.endsAt, { now: props.now, offsetHours: serverOffsetHours(region.value) })}, ${props.resetHour % 12 || 12}:00 ${props.resetHour < 12 ? "AM" : "PM"} server time`,
);
</script>

<style scoped>
.season {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.3rem 0.85rem;
  width: 100%;
  min-width: 0;
  padding: 0.45rem 0.75rem;
  font-size: var(--plus-fs-body, 0.9rem);
}
/* each part stays whole: at 360 px and 130 % text "Season 42" broke out of its pill */
.season__name,
.season__left,
.season__over {
  white-space: nowrap;
}
.season__over {
  font-weight: 600;
  color: var(--wt-text-wa, oklch(var(--bc)));
}
.season__quiet,
.season__dates,
.season__server > span {
  color: oklch(var(--bc) / 0.7);
}
.season__dates {
  font-size: var(--plus-fs-small, 0.8rem);
}
.season__server {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  min-width: 0;
  margin-inline-start: auto;
  font-size: var(--plus-fs-small, 0.8rem);
}
.season__select {
  min-width: 0;
  max-width: 100%;
}
@media (max-width: 639.98px) {
  .season__server {
    flex: 1 1 100%;
  }
  .season__select.select {
    flex: 1;
    height: 2.75rem;
    min-height: 44px;
  }
}
</style>
