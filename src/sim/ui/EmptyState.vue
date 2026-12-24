<template>
  <section class="plus-empty" :class="{ 'plus-empty--compact': compact }" data-test-empty-state>
    <div class="plus-empty__intro">
      <component :is="headingTag" class="plus-empty__title">{{ title }}</component>
      <p v-if="text || $slots.default" class="plus-empty__text"><slot>{{ text }}</slot></p>
    </div>
    <div v-if="shown.length" class="plus-empty__ways" :class="`plus-empty__ways--${Math.min(shown.length, 3)}`">
      <RouterLink v-for="w in shown" :key="w.id" :to="w.to" class="plus-empty__way" :data-test-empty-way="w.id">
        <span class="plus-empty__icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path :d="ICONS[w.icon ?? 'go']" /></svg>
        </span>
        <span class="plus-empty__way-title">{{ w.title }}</span>
        <span v-if="w.text" class="plus-empty__way-text">{{ w.text }}</span>
        <span class="plus-empty__go">
          {{ w.action }}
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" stroke-linecap="round" stroke-linejoin="round" /></svg>
        </span>
      </RouterLink>
    </div>
    <div v-if="$slots.actions" class="plus-empty__actions"><slot name="actions" /></div>
  </section>
</template>

<script lang="ts">
import type { RouteLocationRaw } from "vue-router";
import { RESTORE_BACKUP, RESTORE_BACKUP_TO } from "../display/terms";
import { CHOOSE_RESONATOR_TO } from "../shell/resonatorPicker";

export type EmptyIcon = "import" | "scan" | "build" | "search" | "team" | "go";

export interface EmptyWay {
  id: string;
  title: string;
  text?: string;
  /** the words on the way's own line, an action: "Open Settings" */
  action: string;
  to: RouteLocationRaw;
  icon?: EmptyIcon;
}

/** A new player's first steps, in the order that works for someone who has nothing here yet: their echoes (a phone
 *  reads screenshots, a PC can scan the game), then a resonator, and last a backup for the player who had an account
 *  before. One wording and one destination on every page that needs them (batch 21 audit: shell-03, account-15,
 *  consistency-02, copy-10). */
export const ACCOUNT_WAYS: readonly EmptyWay[] = [
  {
    id: "echoes",
    title: "Add your echoes",
    text: "Read in-game Echo screenshots from your phone, or scan the game on a PC.",
    action: "Open Inventory",
    to: "/inventory",
    icon: "scan",
  },
  {
    id: "build",
    title: "Build your first resonator",
    text: "Pick a resonator in the calculator, then a weapon and echoes.",
    action: "Pick a resonator",
    to: CHOOSE_RESONATOR_TO,
    icon: "build",
  },
  {
    id: "restore",
    title: RESTORE_BACKUP,
    text: "Used Wuthering Tools before? Bring back a backup or an export: resonators, echoes and teams.",
    action: "Open Backups",
    to: RESTORE_BACKUP_TO,
    icon: "import",
  },
];

/** The same steps on a phone or tablet: the inventory's import window opens at once. The empty inventory's own cards
 *  start with the PC scanner and screen sharing, and the way a phone has stood behind a button above them. */
const TOUCH_WAYS: readonly EmptyWay[] = ACCOUNT_WAYS.map((way) =>
  way.id === "echoes" ? { ...way, text: "Pick Echo screenshots you took in the game on this device.", action: "Pick screenshots", to: "/inventory?open=import" } : way,
);

/** Echoes that nobody can wear yet, on a resonator who has a weapon: what is missing is five of them put on. */
const WEAR_WAY: EmptyWay = {
  id: "build",
  title: "Put echoes on your resonator",
  text: "Five echoes in the calculator, picked from your inventory.",
  action: "Open the echo slots",
  to: "/?section=echoes",
  icon: "build",
};

/** The steps still open for this account: with echoes in the inventory nobody is asked for echoes again (batch 36,
 *  newcomer-10). */
export function accountWays({ echoes = 0, setUp = 0 }: { echoes?: number; setUp?: number } = {}): readonly EmptyWay[] {
  const touch = typeof window !== "undefined" && !!window.matchMedia?.("(pointer: coarse)").matches;
  const ways = touch ? TOUCH_WAYS : ACCOUNT_WAYS;
  // one resonator with a weapon is there: the next one is not "your first" (Echo Lab, Build my team without echoes)
  if (!echoes) return setUp ? ways.map((w) => (w.id === "build" ? { ...w, title: "Set up another resonator" } : w)) : ways;
  return ways.filter((w) => w.id !== "echoes").map((w) => (w.id === "build" && setUp ? WEAR_WAY : w));
}
</script>

<script setup lang="ts">
// Wuthering Tools+ — what a page shows when it has nothing to show yet (src/sim/README.md, "The shared page
// pieces"). Six plus pages each wrote their own, with five wordings for the same import and two destinations
// (batch 21 audit, consistency-02, copy-10). A page says in `title` what it would show and in `text` what is
// missing; `account` adds a new player's three first steps, the same on every page; `ways` is for a page whose way
// out is its own (a filter to clear is a button in the `actions` slot, not a way).
//
//   <EmptyState title="Rank the resonators you have built" text="No resonator has a weapon equipped yet." account />
import { computed } from "vue";
import { getActivePinia } from "pinia";
import { useCharacterStore } from "../../stores/character";
import { useInventoryStore } from "../../stores/inventory";

const props = withDefaults(
  defineProps<{
    title: string;
    text?: string;
    /** add the standard first steps (echoes, a resonator, restore a backup), the ones this account still needs */
    account?: boolean;
    /** the page's own ways out, before the standard ones */
    ways?: readonly EmptyWay[];
    /** the heading's level: a page whose H1 is hidden on a phone still has it, so the default is h2 */
    level?: 2 | 3;
    /** inside a card or a tab, where the page is not otherwise empty: no tint, less room */
    compact?: boolean;
  }>(),
  { level: 2 },
);

const headingTag = computed(() => `h${props.level}`);
// the account decides which steps are left; a piece drawn on its own (a test, the gallery) has none
const stores = props.account && getActivePinia() ? { characters: useCharacterStore(), inventory: useInventoryStore() } : null;
const standing = computed(() => ({
  echoes: stores?.inventory.echoes?.length ?? 0,
  setUp: Object.values((stores?.characters.characters ?? {}) as Record<string, { weapon?: unknown } | undefined>).filter((c) => c?.weapon).length,
}));
const shown = computed<readonly EmptyWay[]>(() => [...(props.ways ?? []), ...(props.account ? accountWays(standing.value) : [])]);

const ICONS: Record<EmptyIcon, string> = {
  import: "M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2",
  scan: "M8 2h8a2 2 0 012 2v16a2 2 0 01-2 2H8a2 2 0 01-2-2V4a2 2 0 012-2zm3 17h2M9 7h6M9 10.5h6M9 14h3",
  build: "M12 12a4 4 0 100-8 4 4 0 000 8zm-7 9a7 7 0 0114 0M19 3v4m-2-2h4",
  search: "M11 19a8 8 0 100-16 8 8 0 000 16zm10 2l-4.3-4.3",
  team: "M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zm-6.5 9a6.5 6.5 0 0113 0M16.5 4.4a3.5 3.5 0 010 6.3M18 14.3a6.5 6.5 0 013.5 5.7",
  go: "M5 12h14M13 6l6 6-6 6",
};
</script>

<style>
.plus-empty {
  padding: 1.75rem 1.5rem 1.5rem;
  border-radius: 1rem;
  background:
    radial-gradient(60rem 18rem at 10% -20%, oklch(var(--p) / 0.1), transparent 60%),
    oklch(var(--b2));
  box-shadow: inset 0 0 0 1px oklch(var(--bc) / 0.07);
}
.plus-empty--compact {
  padding: 1.1rem 1rem 1rem;
  background: transparent;
  box-shadow: inset 0 0 0 1px oklch(var(--bc) / 0.1);
}
.plus-empty__title {
  font-size: 1.2rem;
  font-weight: 700;
  line-height: 1.3;
  text-wrap: balance;
}
.plus-empty--compact .plus-empty__title {
  font-size: 1rem;
}
.plus-empty__text {
  margin-top: 0.35rem;
  max-width: 42rem;
  font-size: 0.88rem;
  line-height: 1.5;
  color: oklch(var(--bc) / 0.72);
}
.plus-empty__ways {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.75rem;
  margin-top: 1.25rem;
}
.plus-empty__ways--1 {
  grid-template-columns: minmax(0, 24rem);
}
.plus-empty__ways--2 {
  grid-template-columns: repeat(2, minmax(0, 24rem));
}
.plus-empty__way {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  padding: 1rem 1rem 0.9rem;
  border-radius: 0.85rem;
  color: oklch(var(--bc));
  background: oklch(var(--b1));
  box-shadow: inset 0 0 0 1px oklch(var(--bc) / 0.1);
  transition: box-shadow 0.15s ease;
}
.plus-empty__way:hover {
  box-shadow: inset 0 0 0 1px oklch(var(--p) / 0.65);
}
.plus-empty__way:focus-visible {
  outline: 2px solid oklch(var(--p));
  outline-offset: 2px;
}
.plus-empty__icon {
  display: inline-flex;
  width: 2.25rem;
  height: 2.25rem;
  padding: 0.45rem;
  border-radius: 0.6rem;
  color: oklch(var(--p));
  background: oklch(var(--p) / 0.12);
}
.plus-empty__way-title {
  margin-top: 0.2rem;
  font-weight: 650;
  line-height: 1.3;
}
.plus-empty__way-text {
  flex: 1;
  font-size: 0.8rem;
  line-height: 1.45;
  color: oklch(var(--bc) / 0.7);
}
.plus-empty__go {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  margin-top: 0.25rem;
  font-size: 0.8rem;
  font-weight: 600;
  color: oklch(var(--p));
}
.plus-empty__go > svg {
  width: 0.9rem;
  height: 0.9rem;
}
.plus-empty__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-top: 1rem;
}
@media (max-width: 767.98px) {
  .plus-empty {
    padding: 1.1rem 0.9rem 1rem;
  }
  .plus-empty__ways,
  .plus-empty__ways--2 {
    grid-template-columns: minmax(0, 1fr);
    gap: 0.5rem;
    margin-top: 0.9rem;
  }
  /* a phone: the icon beside the words */
  .plus-empty__way {
    display: grid;
    grid-template-columns: 2.25rem minmax(0, 1fr);
    column-gap: 0.75rem;
    row-gap: 0.15rem;
    padding: 0.75rem 0.8rem;
  }
  .plus-empty__icon {
    grid-row: 1 / span 3;
  }
  .plus-empty__way-title {
    margin-top: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .plus-empty__way {
    transition: none;
  }
}
</style>
