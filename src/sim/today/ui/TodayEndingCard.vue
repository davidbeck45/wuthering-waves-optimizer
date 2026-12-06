<template>
  <!-- Wuthering Tools+ /today: events ending within 3 days -->
  <section class="td-card" aria-labelledby="td-ending-title" data-test-today-ending>
    <div class="td-card__head td-card__head--tight">
      <h2 id="td-ending-title" class="td-eyebrow">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 2h12M6 22h12M7 2v4a5 5 0 005 5 5 5 0 005-5V2M7 22v-4a5 5 0 015-5 5 5 0 015 5v4" /></svg>
        Ending soon
        <span v-if="list.length + cycles.length" class="td-count">{{ list.length + cycles.length }}</span>
      </h2>
      <button
        v-if="t.buckets.value.endingSoon.length + t.buckets.value.live.length > 0"
        type="button"
        class="td-head-actions td-btn"
        title="Every running event's end, plus Waveplates full, as one calendar file"
        data-test-today-ics-all
        @click="t.downloadAllIcs()">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M5 21h14" /></svg>
        All deadlines
      </button>
    </div>

    <!-- the endgame cycles come from the page's own dates, not from Kuro's news: they show while the news loads -->
    <template v-if="!t.hasNews.value && t.newsLoading.value">
      <div class="td-skel"></div>
      <div class="td-skel"></div>
    </template>
    <ul v-if="list.length || cycles.length" class="td-list">
      <TodayEventRow v-for="e in list" :key="e.id" :event="e" :now="t.now.value" mode="ending" :time-mode="t.timeMode.value" :offset-hours="t.offsetHours.value" @calendar="t.downloadEventIcs" />
      <!-- an endgame cycle whose rewards reset within 3 days: the Endgame card's own dates (gear-more-02) -->
      <li v-for="c in cycles" :key="c.rule.id" class="td-row td-ev" :data-test-today-ending-cycle="c.rule.id">
        <span class="td-dot" aria-hidden="true"></span>
        <span class="td-row__name">
          <RouterLink v-if="c.rule.link && isAppRoute(router, c.rule.link)" :to="c.rule.link" class="td-eg__name--link">{{ c.rule.name }}</RouterLink>
          <template v-else>{{ c.rule.name }}</template>
        </span>
        <span class="td-row__when" :class="{ 'td-urgent': c.window.nextMs - t.now.value < DAY_MS }">
          {{ fmtDuration(c.window.nextMs - t.now.value) }}
          <small>to reset</small>
        </span>
        <span class="td-row__sub">{{ c.rule.detail }} · rewards reset {{ fmtWhen(c.window.nextMs, t.now.value, t.timeMode.value, t.offsetHours.value) }}</span>
      </li>
    </ul>
    <template v-if="t.hasNews.value || !t.newsLoading.value">
      <p v-if="!list.length && t.hasNews.value" class="td-empty" data-test-today-ending-none>
        No event ends in the next 3 days.
        <template v-if="next">Next: <b>{{ next.name }}</b>, {{ fmtIn(next.endMs, t.now.value) }}.</template>
      </p>
      <p v-else-if="!list.length" class="td-empty">Events appear once Kuro's news has been read.</p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, inject } from "vue";
import { RouterLink, useRouter } from "vue-router";
import { fmtDuration, fmtIn, fmtWhen } from "../format";
import { DAY_MS } from "../resets";
import { TODAY_KEY, type TodayModel } from "../useToday";
import { isAppRoute } from "../../shell/navigation";
import TodayEventRow from "./TodayEventRow.vue";

const t = inject(TODAY_KEY) as TodayModel;
const router = useRouter();
const list = computed(() => t.buckets.value.endingSoon);
const cycles = computed(() => t.endingCycles.value);
const next = computed(() => t.buckets.value.live[0] ?? null);
</script>

<style scoped>
/* a cycle's name links to its page: the page's own text colour, not the browser's leftover link blue (#646cff in
   Ryan's style.css: 3.2 to 4.1 : 1 on the card, batch 21 check-a11y); the › and a hover in the theme's primary, as
   on the Endgame card */
.td-eg__name--link {
  color: oklch(var(--bc));
}
.td-eg__name--link::after {
  content: " ›";
  color: oklch(var(--p));
}
.td-eg__name--link:hover {
  color: oklch(var(--p));
}
</style>
