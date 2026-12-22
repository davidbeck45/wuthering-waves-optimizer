<template>
  <Nav cur-page="whats-new" :disable-mobile-nav="true"></Nav>
  <div class="wn plus-page plus-page--narrow" data-test-whats-new>
    <PlusPageHeader title="What's new on Tools+">
      <template #nav>
        <!-- two parts of one page: what was added to the site, and what moved in the account's own figures -->
        <nav class="wn-tabs plus-seg" aria-label="Parts of this page">
          <RouterLink replace :to="{ path: WHATS_NEW_PATH }" class="wn-tab plus-seg__item" :class="{ 'wn-tab--on': tab === 'features' }" :aria-current="tab === 'features' ? 'page' : undefined" data-test-whats-new-tab="features">
            New on Tools+
          </RouterLink>
          <RouterLink
            replace
            :to="{ path: WHATS_NEW_PATH, query: { tab: 'numbers' } }"
            class="wn-tab plus-seg__item"
            :class="{ 'wn-tab--on': tab === 'numbers' }"
            :aria-current="tab === 'numbers' ? 'page' : undefined"
            data-test-whats-new-tab="numbers">
            Your numbers
          </RouterLink>
        </nav>
      </template>
      <template v-if="tab === 'features'" #default>
        What was added to Tools+, newest first. The calculator's own changes are on
        <RouterLink to="/updates" class="plus-link" data-test-whats-new-updates>Ryan's Updates page</RouterLink>.
      </template>
    </PlusPageHeader>

    <NumbersMoved v-if="tab === 'numbers'" />

    <template v-else>
      <p v-if="fresh.size" class="wn-fresh" role="status" data-test-whats-new-fresh-note>
        <span class="wn-dot" aria-hidden="true"></span>
        {{ freshText }}, marked New.
      </p>

      <div class="wn-tools" data-test-whats-new-tools>
        <label class="input input-bordered input-sm flex items-center gap-2 wn-search">
          <span class="sr-only">Search what's new</span>
          <input v-model="query" type="search" class="min-w-0 grow" placeholder="Search what's new" data-test-whats-new-search />
        </label>
        <SegControl v-model="kind" label="Kind of change" :options="kindOptions" data-test-whats-new-kinds />
      </div>
      <p class="wn-total" role="status" data-test-whats-new-count>{{ countText }}</p>

      <p v-if="filtering && !shown.length" class="wn-none" data-test-whats-new-none>
        Nothing matches<template v-if="query.trim()"> “{{ query.trim() }}”</template><template v-if="kind !== 'all'"> among {{ TAG_LABELS[kind] }}</template>.
        <button type="button" class="plus-link" data-test-whats-new-clear @click="clear">Show everything</button>
      </p>

      <!-- a search or a kind shows every match, open; otherwise the newest two days are open and the rest fold by month,
           and a day with a great many things folds all but its first few (WhatsNewDay `fold`) -->
      <template v-if="filtering">
        <WhatsNewDay v-for="group in shownGroups" :key="group.date" :group="group" :fresh="fresh" :link-of="linkOf" />
      </template>
      <template v-else>
        <WhatsNewDay v-for="group in folded.open" :key="group.date" :group="group" :fresh="fresh" :link-of="linkOf" fold />
        <details v-for="m in folded.months" :key="m.month" class="wn-month" :data-test-whats-new-month="m.month">
          <summary class="wn-month__sum">
            <span class="wn-month__name">{{ m.label }}</span>
            <span class="wn-count">{{ m.count }} {{ m.count === 1 ? "thing" : "things" }}</span>
          </summary>
          <WhatsNewDay v-for="group in m.groups" :key="group.date" :group="group" :fresh="fresh" :link-of="linkOf" fold />
        </details>
      </template>
    </template>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ — /whats-new, "What's new on Tools+", in two parts. "New on Tools+": the plus features by the day
// they reached the site, each with where it is on a phone and a link straight to it (entries.ts, hand-kept). Showing
// that part is what clears the unseen marker (the dot on the plus pages menu and /account's card, useWhatsNew.ts); what
// was new on this visit keeps a "New" chip until the page is left. "Your numbers" (`?tab=numbers`): what moved in the
// account's own damage figures since the last record, and why (src/sim/numbersLog/).
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import Nav from "../../components/navigation/Nav.vue";
import { useDocumentTitle } from "../../composables/useDocumentTitle";
import { useCharacterStore } from "../../stores/character";
import { TAG_LABELS, WHATS_NEW, type WhatsNewTag } from "./entries";
import { WHATS_NEW_PATH, WHATS_NEW_TAGS, entryLink, filterEntries, foldByMonth, groupByDate, linkCharacter, readTag, unseenText } from "./whatsNew";
import WhatsNewDay from "./WhatsNewDay.vue";
import SegControl from "../ui/SegControl.vue";
import { useWhatsNew } from "./useWhatsNew";
import { scrollBehavior } from "../a11y/shellA11y";
import NumbersMoved from "../numbersLog/NumbersMoved.vue";
import PlusPageHeader from "../ui/PlusPageHeader.vue";

useDocumentTitle(
  "What's new on Tools+ — Wuthering Waves Calculator & Optimizer",
  "The features added to Wuthering Tools+, newest first, with where to find each one, and which of your own damage figures moved since last time and why.",
);

const route = useRoute();
const tab = computed<"features" | "numbers">(() => (route.query.tab === "numbers" ? "numbers" : "features"));
const characterStore = useCharacterStore();
const whatsNew = useWhatsNew();
// read before the marker is written: what this visit found new
const fresh = new Set(whatsNew.unseen.value);
const freshText = unseenText(fresh.size, whatsNew.hasMarker.value);
const groups = groupByDate(WHATS_NEW);
const folded = foldByMonth(groups, fresh);

// the search and the kind live in the address (?q= &tag=), so Back and a shared link keep them; the URL is replaced,
// not pushed, so typing does not fill the history
const router = useRouter();
const query = ref(typeof route.query.q === "string" ? route.query.q : "");
const kind = ref<WhatsNewTag | "all">(readTag(route.query.tag) ?? "all");
watch([query, kind], ([q, k]) => {
  const next = { ...route.query, q: q.trim() ? q : undefined, tag: k === "all" ? undefined : k };
  if (next.q === route.query.q && next.tag === route.query.tag) return;
  void router.replace({ query: next });
});
// Back or a link to the page with other words: follow the address
watch(
  () => [route.query.q, route.query.tag] as const,
  ([q, t]) => {
    const words = typeof q === "string" ? q : "";
    if (words.trim() !== query.value.trim()) query.value = words;
    const k = readTag(t) ?? "all";
    if (k !== kind.value) kind.value = k;
  },
);
const filtering = computed(() => kind.value !== "all" || query.value.trim() !== "");
const shown = computed(() => filterEntries(WHATS_NEW, { tag: kind.value === "all" ? null : kind.value, query: query.value }));
const shownGroups = computed(() => groupByDate(shown.value));
const kindOptions = computed(() => [
  { value: "all" as const, label: "All" },
  ...WHATS_NEW_TAGS.filter((t) => WHATS_NEW.some((e) => e.tag === t)).map((t) => ({ value: t, label: TAG_LABELS[t], count: WHATS_NEW.filter((e) => e.tag === t).length })),
]);
const things = (n: number): string => `${n} ${n === 1 ? "thing" : "things"}`;
const countText = computed(() => (filtering.value ? `${shown.value.length} of ${things(WHATS_NEW.length)}` : `${things(WHATS_NEW.length)}, newest first`));
function clear(): void {
  query.value = "";
  kind.value = "all";
}

const character = computed(() => linkCharacter(characterStore.characters as Record<string, { weapon?: unknown }>, characterStore.activeCharacter as string | null));
const linkOf = (link: string): string => entryLink(link, character.value);

// a link to a day (#wn-day-2026-10-27) or an entry (#<entry id>) in a folded month, or to an entry in the folded part
// of a long day: open every fold around it and bring the target in under the phone header (scrollIntoView keeps the page's scroll-padding; the router's own jump ran while the
// month was shut, so it landed nowhere near)
async function revealHash(): Promise<void> {
  const id = decodeURIComponent(route.hash.slice(1));
  if (!id || tab.value !== "features") return;
  await nextTick();
  // after the router's own jump (main.ts scrollBehavior), which ignores the header and would land last
  await new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
  const target = document.getElementById(id) ?? document.querySelector(`[data-test-whats-new-entry="${CSS.escape(id)}"]`);
  if (!(target instanceof HTMLElement)) return;
  for (let fold = target.closest("details"); fold; fold = fold.parentElement?.closest("details") ?? null) fold.open = true;
  // the thing linked to is shown whole
  const own = target.querySelector("details");
  if (own && target.hasAttribute("data-test-whats-new-entry")) own.open = true;
  target.scrollIntoView({ block: "start", behavior: scrollBehavior() });
}
onMounted(() => void revealHash());
watch(() => route.hash, () => void revealHash());

// the list was shown: that is "opened". Landing on Your numbers (the account card's See all) leaves the dot alone
watch(
  tab,
  (t) => {
    if (t === "features") whatsNew.markSeen();
  },
  { immediate: true },
);
</script>

<style scoped>
.wn-fresh {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
  margin-top: 0.75rem;
  padding: 0.5rem 0.75rem;
  border-radius: 0.6rem;
  font-size: 0.85rem;
  font-weight: 600;
  background: oklch(var(--p) / 0.12);
  box-shadow: inset 0 0 0 1px oklch(var(--p) / 0.3);
}
.wn-dot {
  flex-shrink: 0;
  width: 0.55rem;
  height: 0.55rem;
  border-radius: 9999px;
  background: oklch(var(--p));
}
.wn-tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 0.75rem;
  margin-top: 1rem;
}
.wn-search {
  flex: 1 1 14rem;
  max-width: 24rem;
}
.wn-total {
  margin-top: 0.5rem;
  font-size: var(--plus-fs-small);
  color: oklch(var(--bc) / 0.7);
}
.wn-none {
  margin-top: 1rem;
  font-size: var(--plus-fs-body);
}
.wn-count {
  font-size: var(--plus-fs-micro);
  font-weight: 600;
  color: oklch(var(--bc) / 0.7);
}
.wn-month {
  margin-top: 1rem;
  border-radius: var(--plus-r-card);
  box-shadow: inset 0 0 0 1px oklch(var(--bc) / 0.1);
}
.wn-month__sum {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.25rem 0.6rem;
  min-height: var(--plus-tap);
  padding: 0.7rem 0.9rem;
  cursor: pointer;
  border-radius: var(--plus-r-card);
}
/* the flex box drops the browser's own triangle: draw it back, turned when open, with an empty spoken name (as the
   day fold's, WhatsNewDay.vue) */
.wn-month__sum::before {
  content: "▸";
  content: "▸" / "";
  align-self: center;
  width: 0.8rem;
  color: oklch(var(--bc) / 0.7);
}
.wn-month[open] > .wn-month__sum::before {
  content: "▾";
  content: "▾" / "";
}
.wn-month__sum::-webkit-details-marker {
  display: none;
}
.wn-month__sum:focus-visible {
  outline: 2px solid oklch(var(--p));
  outline-offset: 2px;
}
.wn-month__name {
  font-size: var(--plus-fs-section);
  font-weight: 700;
}
.wn-month[open] {
  padding: 0 0.9rem 0.9rem;
}
.wn-month[open] > .wn-month__sum {
  margin-inline: -0.9rem;
}
@media (pointer: coarse) {
  .wn-search {
    min-height: var(--plus-tap);
  }
}
@media (max-width: 767px) {
  .wn-search {
    max-width: none;
  }
  .wn-tabs {
    display: flex;
    width: 100%;
  }
  .wn-tab {
    flex: 1 1 0;
    justify-content: center;
  }
}
</style>
