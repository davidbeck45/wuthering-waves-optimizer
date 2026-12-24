<template>
  <section class="season plus-card" :aria-label="`${mode}: the season`" v-bind="hook('season')">
    <span v-if="name" class="plus-tag season__name" v-bind="hook('season-badge')">{{ name }}</span>
    <span v-if="ended" class="season__over">ended</span>
    <span v-else-if="endsAt" class="season__left"><b class="plus-num" v-bind="hook('countdown')">{{ fmtDuration(endsAt - now) }}</b> left</span>
    <span v-else class="season__quiet" v-bind="waiting ? {} : hook('no-reset')">{{ waiting ? "Reading the season's dates" : "No season is running" }}</span>
    <span v-if="startsAt && endsAt" class="season__dates plus-num" v-bind="hook('dates')">{{ dates }}<template v-if="note"> ({{ note }})</template></span>
    <label class="season__server">
      <span class="season__word">Server</span>
      <span class="season__now" aria-hidden="true">{{ SERVER_REGIONS.find((r) => r.id === region)?.label }}<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M6 9l6 6 6-6" stroke-linecap="round" stroke-linejoin="round" /></svg></span>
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
.season__word {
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
.season__now {
  display: none;
}
.season__now svg {
  width: 0.9rem;
  height: 0.9rem;
}
@media (max-width: 639.98px) {
  /* the dates go under the season and its days left; the server is a quiet word at the line's end that opens the
     browser's own list (a boxed select took a line of its own over every page's answer) */
  .season {
    column-gap: 0.4rem;
  }
  .season__dates {
    order: 1;
    flex: 1 1 100%;
  }
  .season__word {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }
  /* 44 px to press without a taller line; where it takes a line of its own (360 px) the season keeps its distance to
     the card's edge */
  .season__server {
    position: relative;
    min-height: 44px;
    margin-block: -0.35rem;
  }
  .season__now {
    display: inline-flex;
    align-items: center;
    gap: 0.1rem;
    white-space: nowrap;
  }
  /* the list itself lies over the word, unseen: the whole 44 px opens it */
  .season__select.select {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    min-height: 44px;
    padding: 0;
    border-color: transparent;
    background: transparent;
    color: transparent;
  }
  .season__select option {
    color: oklch(var(--bc));
    background: oklch(var(--b1));
  }
}
</style>
