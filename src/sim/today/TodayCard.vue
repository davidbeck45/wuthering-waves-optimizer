<template>
  <!-- Wuthering Tools+: /today at a glance on /account: the resets, Waveplates, what ends soon. The strip opens /today;
       Waveplates open the count's own field there. -->
  <div class="td-strip" data-test-today-card>
    <span class="td-strip__item">
      <span class="td-strip__label">Daily reset</span>
      <span class="td-strip__value td-num" data-test-today-card-daily>{{ fmtDuration(t.resets.value.daily.nextMs - t.now.value) }}</span>
    </span>
    <span class="td-strip__item">
      <span class="td-strip__label">Weekly reset</span>
      <span class="td-strip__value td-num">{{ fmtDuration(t.resets.value.weekly.nextMs - t.now.value) }}</span>
    </span>
    <RouterLink to="/today#waveplates" class="td-strip__item td-strip__wp" data-test-today-card-waveplates>
      <span class="td-strip__label">Waveplates</span>
      <span v-if="wp && wp.fullAt && !wp.full" class="td-strip__value td-num">full {{ fmtClock(wp.fullAt, t.timeMode.value, t.offsetHours.value) }}</span>
      <span v-else-if="wp" class="td-strip__value td-strip__value--warn">full now</span>
      <span v-else class="td-strip__value td-strip__value--link">Enter yours</span>
    </RouterLink>
    <span class="td-strip__item td-strip__item--wide">
      <span class="td-strip__label">Ending soon</span>
      <span v-if="soon" class="td-strip__value">
        <span class="truncate">{{ soon.name }}</span>
        <span class="td-num td-strip__in">{{ fmtDuration(soon.endMs - t.now.value) }}</span>
        <span v-if="moreSoon" class="td-strip__more">+{{ moreSoon }}</span>
      </span>
      <span v-else class="td-strip__value td-strip__value--muted">{{ quiet }}</span>
    </span>
    <span v-if="t.liveDoubleDrops.value.length" class="td-strip__x2" title="A double-drop event is on">2× {{ t.liveDoubleDrops.value[0]!.event.name }}</span>
    <RouterLink to="/today" class="td-strip__go" data-test-today-card-open>Today ›</RouterLink>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { RouterLink } from "vue-router";
import { stripMayFetch } from "./cardNetwork";
import { fmtClock, fmtDuration } from "./format";
import { endingsOf } from "./nextEnd";
import { useToday } from "./useToday";
import "./today.css";

// Kuro's news is read here too, when this browser's copy is missing or a day old (cardNetwork.ts)
const t = useToday({ network: stripMayFetch(typeof window === "undefined" ? undefined : (window as object)) });
const wp = computed(() => t.waveplates.value);
/** what /today's Ending soon card lists, soonest first: the events ending within 3 days and the endgame cycles whose
 *  rewards reset within 3 days (the strip read "nothing in 3 days" while /today listed the Tower, batch 21 check) */
const ending = computed(() => endingsOf(t.buckets.value.endingSoon, t.endingCycles.value, t.now.value));
const soon = computed(() => ending.value[0] ?? null);
const moreSoon = computed(() => Math.max(0, ending.value.length - 1));
const quiet = computed(() => (t.hasNews.value ? "nothing in 3 days" : t.newsLoading.value ? "reading Kuro's news" : "news not read yet"));
</script>

<style scoped>
.td-strip {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1.25rem;
  padding: 0.6rem 0.9rem;
  border-radius: 0.9rem;
  color: oklch(var(--bc));
  text-decoration: none;
  background: oklch(var(--b2));
  box-shadow: inset 0 0 0 1px oklch(var(--bc) / 0.07);
  transition: box-shadow 0.15s;
}
.td-strip:hover {
  box-shadow: inset 0 0 0 1px oklch(var(--p) / 0.55);
}
/* the whole strip opens /today; the Waveplates part sits above that link and opens the field */
.td-strip__go::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: 0.9rem;
}
.td-strip__go:focus-visible {
  outline: none;
}
.td-strip__go:focus-visible::after {
  outline: 2px solid oklch(var(--p));
  outline-offset: 2px;
}
.td-strip__wp {
  position: relative;
  z-index: 1;
  justify-content: center;
  color: inherit;
  text-decoration: none;
  border-radius: 0.5rem;
}
.td-strip__wp:hover .td-strip__value {
  text-decoration: underline;
}
.td-strip__wp:focus-visible {
  outline: 2px solid oklch(var(--p));
  outline-offset: 2px;
}
@media (pointer: coarse) {
  .td-strip__wp {
    min-height: var(--plus-tap, 44px);
  }
}
.td-strip__item {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.td-strip__item--wide {
  flex: 1 1 10rem;
}
.td-strip__label {
  font-size: var(--plus-fs-micro, 0.74rem);
  font-weight: 600;
  color: oklch(var(--bc) / 0.68);
}
.td-strip__value {
  display: flex;
  align-items: baseline;
  gap: 0.4rem;
  min-width: 0;
  font-size: 0.88rem;
  font-weight: 700;
  white-space: nowrap;
}
.td-strip__value--muted {
  font-weight: 600;
  color: oklch(var(--bc) / 0.68);
}
.td-strip__value--link {
  color: var(--wt-text-p, oklch(var(--p)));
}
.td-strip__value--warn {
  color: oklch(var(--wa));
}
:root[data-theme-style="light"] .td-strip__value--warn {
  color: color-mix(in oklab, oklch(var(--wa)) 60%, black);
}
.td-strip__in {
  color: oklch(var(--bc) / 0.6);
  font-weight: 650;
}
.td-strip__more {
  font-size: var(--plus-fs-micro);
  color: oklch(var(--bc) / 0.68);
}
.td-strip__x2 {
  padding: 0.1rem 0.5rem;
  border-radius: 9999px;
  font-size: 0.72rem;
  font-weight: 750;
  color: oklch(var(--ac));
  background: oklch(var(--a));
}
.td-strip__go {
  margin-left: auto;
  font-size: 0.8rem;
  font-weight: 700;
  color: oklch(var(--p));
}
@media (max-width: 639px) {
  .td-strip {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.5rem 0.75rem;
  }
  .td-strip__item--wide {
    grid-column: 1 / 3;
  }
  .td-strip__go {
    align-self: end;
    margin-left: 0;
    text-align: right;
  }
  .td-strip__x2 {
    grid-column: 1 / -1;
    justify-self: start;
  }
  .td-strip__value {
    font-size: 0.82rem;
  }
}
/* a narrow phone at large text: two by two (batch 21 audit, account-08) */
@media (max-width: 449px) {
  .td-strip {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .td-strip__item--wide {
    grid-column: auto;
  }
  .td-strip__go {
    grid-column: 1 / -1;
  }
  /* an event's name, its time left and "+n" did not fit half a strip on one line: the time goes under the name */
  .td-strip__item--wide .td-strip__value {
    flex-wrap: wrap;
    row-gap: 0;
  }
  .td-strip__item--wide .td-strip__value > .truncate {
    max-width: 100%;
  }
  .td-strip__value--muted {
    white-space: normal;
  }
}
</style>
