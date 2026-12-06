<template>
<section class="wn-group" :aria-labelledby="`wn-day-${group.date}`" data-test-whats-new-group :data-date="group.date">
  <h2 :id="`wn-day-${group.date}`" class="wn-h2">
    {{ group.label }}
    <span class="wn-count">{{ group.entries.length }} {{ group.entries.length === 1 ? "thing" : "things" }}</span>
  </h2>
  <!-- a long day (splitDay): its first things, then the rest under one line. A <details>, so the browser's own
       find-in-page opens it on a match and a link to an entry inside can (WhatsNewView revealHash) -->
  <component
    :is="part.fold ? 'details' : 'div'"
    v-for="part in parts"
    :key="part.fold ? 'rest' : 'head'"
    :class="{ 'wn-more': part.fold }"
    :data-test-whats-new-more="part.fold ? '' : undefined">
    <summary v-if="part.fold" class="wn-more__sum">
      <span>{{ part.entries.length }} more from this day</span>
      <span v-if="part.fresh" class="wn-chip wn-chip--new" data-test-whats-new-more-fresh>{{ part.fresh }} new</span>
    </summary>
    <ul class="wn-list">
      <li v-for="e in part.entries" :key="e.id" class="wn-entry" :class="{ 'wn-entry--new': fresh.has(e.id) }" :data-test-whats-new-entry="e.id">
        <div class="wn-entry__top">
          <h3 class="wn-entry__title">{{ e.title }}</h3>
          <span v-if="fresh.has(e.id)" class="wn-chip wn-chip--new" data-test-whats-new-fresh>New</span>
          <span v-if="e.tag" class="wn-chip" data-test-whats-new-tag>{{ TAG_LABELS[e.tag] }}</span>
        </div>
        <p class="wn-entry__text">{{ e.text }}</p>
        <div class="wn-entry__foot">
          <p class="wn-entry__where" data-test-whats-new-where><span class="wn-label">Where</span>{{ e.where }}</p>
          <RouterLink v-if="e.link" :to="linkOf(e.link)" class="btn btn-primary btn-sm wn-entry__open" :aria-label="`Open: ${e.title}`" data-test-whats-new-open>Open</RouterLink>
        </div>
      </li>
    </ul>
  </component>
</section>
</template>

<script setup lang="ts">
// Wuthering Tools+ — one release day on /whats-new: its date, how many things, and each entry with where it is and an
// Open link (WhatsNewView.vue lays the days out: the newest open, older ones folded by month, or the matches of a search).
// A day with a great many things lists its first few and keeps the rest under one line (`fold`, whatsNew.ts splitDay).
import { computed } from "vue";
import { TAG_LABELS, type WhatsNewEntry } from "./entries";
import { splitDay, type DateGroup } from "./whatsNew";

const props = defineProps<{
  group: DateGroup;
  /** the ids new on this visit: they keep a "New" chip */
  fresh: ReadonlySet<string>;
  linkOf: (link: string) => string;
  /** a long day shows its first things and folds the rest (not while a search lists its matches) */
  fold?: boolean;
}>();

/** the day's list in one or two parts; `fresh` = how many of a folded part's things are new on this visit */
const parts = computed<{ fold: boolean; entries: readonly WhatsNewEntry[]; fresh: number }[]>(() => {
  const { head, rest } = props.fold ? splitDay(props.group.entries) : { head: props.group.entries, rest: [] };
  const out = [{ fold: false, entries: head, fresh: 0 }];
  if (rest.length) out.push({ fold: true, entries: rest, fresh: rest.filter((e) => props.fresh.has(e.id)).length });
  return out;
});
</script>

<style scoped>
.wn-group {
  margin-top: 1.25rem;
}
.wn-group + .wn-group {
  margin-top: 1.75rem;
}
.wn-h2 {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.25rem 0.6rem;
  margin-bottom: 0.6rem;
  font-size: 1.05rem;
  font-weight: 700;
}
.wn-count {
  font-size: 0.72rem;
  font-weight: 600;
  color: oklch(var(--bc) / 0.55);
}
.wn-list {
  display: grid;
  gap: 0.6rem;
}
.wn-more {
  margin-top: 0.6rem;
}
.wn-more__sum {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem 0.6rem;
  min-height: var(--plus-tap);
  padding: 0.5rem 0.9rem;
  cursor: pointer;
  border-radius: 0.9rem;
  font-size: 0.86rem;
  font-weight: 700;
  box-shadow: inset 0 0 0 1px oklch(var(--bc) / 0.14);
}
/* the flex box drops the browser's own triangle: draw it back, turned when open. The second `content` gives it an
   empty spoken name (a screen reader read "right-pointing triangle" before the line; <details> says open or shut
   itself); a browser that does not know that form keeps the first */
.wn-more__sum::before {
  content: "▸";
  content: "▸" / "";
  width: 0.8rem;
  color: oklch(var(--bc) / 0.7);
}
.wn-more[open] > .wn-more__sum::before {
  content: "▾";
  content: "▾" / "";
}
.wn-more__sum::-webkit-details-marker {
  display: none;
}
.wn-more__sum:focus-visible {
  outline: 2px solid oklch(var(--p));
  outline-offset: 2px;
}
.wn-more[open] > .wn-more__sum {
  margin-bottom: 0.6rem;
}
.wn-entry {
  padding: 0.8rem 0.9rem;
  border-radius: 0.9rem;
  background: oklch(var(--b2));
  box-shadow: inset 0 0 0 1px oklch(var(--bc) / 0.07);
}
.wn-entry--new {
  box-shadow: inset 0 0 0 1px oklch(var(--p) / 0.55);
}
.wn-entry__top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.3rem 0.5rem;
}
.wn-entry__title {
  margin-right: auto;
  font-size: 0.98rem;
  font-weight: 700;
  line-height: 1.3;
}
.wn-chip {
  padding: 0.05rem 0.5rem;
  border-radius: 9999px;
  font-size: 0.68rem;
  font-weight: 700;
  white-space: nowrap;
  color: oklch(var(--bc) / 0.7);
  background: oklch(var(--bc) / 0.08);
}
.wn-chip--new {
  color: oklch(var(--pc));
  background: oklch(var(--p));
}
.wn-entry__text {
  margin-top: 0.35rem;
  font-size: 0.86rem;
  line-height: 1.5;
}
.wn-entry__foot {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 0.75rem;
  margin-top: 0.55rem;
}
.wn-entry__where {
  min-width: 0;
  font-size: 0.78rem;
  line-height: 1.45;
  color: oklch(var(--bc) / 0.7);
}
.wn-label {
  display: block;
  font-size: 0.62rem;
  font-weight: 700;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  color: oklch(var(--bc) / 0.55);
}
.wn-entry__open {
  flex-shrink: 0;
  min-width: 4.25rem;
}
@media (max-width: 767px) {
  /* the button under the text, on the left: the Ask button floats over the right edge of a phone */
  .wn-entry__foot {
    flex-direction: column;
    align-items: flex-start;
    gap: 0.5rem;
  }
  .wn-entry__open {
    min-height: 40px;
    min-width: 5.5rem;
  }
}
</style>
