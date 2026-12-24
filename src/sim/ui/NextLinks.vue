<template>
  <nav v-if="links.length" class="plus-next" :aria-label="title" data-test-next-links>
    <h2 class="plus-section-title plus-next__title">{{ title }}</h2>
    <div class="plus-next__row">
      <RouterLink v-for="l in links" :key="l.title" :to="l.to" class="plus-next__link" v-bind="l.attrs">
        <span v-if="iconOf(l)" class="plus-next__icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path :d="iconOf(l)" /></svg>
        </span>
        <span class="plus-next__words">
          <span class="plus-next__name">{{ l.title }}</span>
          <span v-if="l.text" class="plus-next__text">{{ l.text }}</span>
        </span>
        <svg class="plus-next__go" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 6l6 6-6 6" stroke-linecap="round" stroke-linejoin="round" /></svg>
      </RouterLink>
    </div>
  </nav>
</template>

<script lang="ts">
import type { RouteLocationRaw } from "vue-router";

export interface NextLink {
  /** what the player does there, a verb first: "Re-gear this team" */
  title: string;
  /** one short line: what they get */
  text?: string;
  to: RouteLocationRaw;
  /** SVG path data; without it, the page's own icon from the registry */
  icon?: string;
  attrs?: Record<string, unknown>;
}
</script>

<script setup lang="ts">
// Wuthering Tools+ — where a page's reader goes next (src/sim/README.md, "The shared page pieces"; batch 31). A page
// that ends in a figure is a dead end: at most three links, each the next step of the job the page is part of, said
// as what the player does there. At the foot of the page, before "How this is worked out".
//
//   <NextLinks :links="[{ title: 'Re-gear a short team', text: 'From the echoes you own', to: '/build-team' }]" />
import { PLUS_PAGES } from "../shell/plusPages";

withDefaults(defineProps<{ links: readonly NextLink[]; title?: string }>(), { title: "What next" });

const pathOf = (to: RouteLocationRaw): string => (typeof to === "string" ? to : "path" in to && to.path ? to.path : "").replace(/[?#].*$/, "");
/** a page of the app itself is in no registry: without a mark its words stood further left than the others' */
const OTHERS: Record<string, string> = { "/inventory": "M5 9h14v10a1 1 0 01-1 1H6a1 1 0 01-1-1V9zM8.5 9V7a3.5 3.5 0 017 0v2M9.5 13.5h5" };
const iconOf = (l: NextLink): string | undefined => l.icon ?? PLUS_PAGES.find((p) => p.path === pathOf(l.to))?.icon ?? OTHERS[pathOf(l.to)];
</script>

<style>
.plus-next {
  margin-top: var(--plus-gap-section, 1.75rem);
}
.plus-next__title {
  margin-bottom: var(--plus-gap-item, 0.6rem);
}
.plus-next__row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
  gap: var(--plus-gap-item, 0.6rem);
}
.plus-next__link {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-height: 3.5rem;
  padding: 0.65rem 0.8rem;
  border-radius: var(--plus-r-card, 0.9rem);
  color: oklch(var(--bc));
  background: oklch(var(--b2));
  box-shadow: inset 0 0 0 1px oklch(var(--bc) / 0.07);
  transition: box-shadow 0.12s ease;
}
.plus-next__link:hover {
  box-shadow: inset 0 0 0 1px oklch(var(--p) / 0.6);
}
.plus-next__link:focus-visible {
  outline: 2px solid oklch(var(--p));
  outline-offset: 2px;
}
.plus-next__icon {
  display: inline-flex;
  flex: none;
  width: 2rem;
  height: 2rem;
  padding: 0.4rem;
  border-radius: 0.55rem;
  color: oklch(var(--p));
  background: oklch(var(--p) / 0.12);
}
.plus-next__words {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}
.plus-next__name {
  font-size: var(--plus-fs-body, 0.9rem);
  font-weight: 650;
  line-height: 1.3;
}
.plus-next__text {
  font-size: var(--plus-fs-small, 0.8rem);
  line-height: 1.35;
  color: oklch(var(--bc) / 0.72);
}
.plus-next__go {
  flex: none;
  width: 1rem;
  height: 1rem;
  color: oklch(var(--bc) / 0.6);
}
@media (prefers-reduced-motion: reduce) {
  .plus-next__link {
    transition: none;
  }
}
</style>
