<template>
  <!-- Wuthering Tools+: the first-visit card on the calculator (welcome.ts decides when; PlusShell mounts it) -->
  <aside ref="card" class="wt-welcome wt-plus-bar" role="region" aria-labelledby="wt-welcome-title" data-test-welcome>
    <div class="wt-welcome__body">
      <h2 id="wt-welcome-title" class="wt-welcome__title">New here? Bring your account in</h2>
      <p class="wt-welcome__text">These numbers are a default resonator's. Three ways to make them your own:</p>
      <!-- the same three steps, words and places as every empty page (ACCOUNT_WAYS in ui/EmptyState.vue) -->
      <ol class="wt-welcome__ways">
        <li v-for="(way, i) in WAYS" :key="way.id">
          <RouterLink
            :to="way.to"
            :replace="way.to === CHOOSE_RESONATOR_TO"
            class="wt-welcome__way"
            :class="{ 'wt-welcome__way--first': i === 0 }"
            :data-test-welcome-way="way.id"
            :data-test-welcome-start="i === 0 ? '' : undefined"
            :data-test-welcome-restore="way.id === 'restore' ? '' : undefined"
            @click="dismiss">
            <span class="wt-welcome__step" aria-hidden="true">{{ i + 1 }}</span>
            <span class="wt-welcome__way-title">{{ way.title }}</span>
            <svg viewBox="0 0 24 24" class="wt-welcome__chev" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
          </RouterLink>
        </li>
      </ol>
    </div>
    <button type="button" class="wt-welcome__close btn btn-ghost btn-sm btn-square" aria-label="Not now" title="Not now" data-test-welcome-close @click="dismiss">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
    </button>
  </aside>
</template>

<script setup lang="ts">
// Wuthering Tools+ — "New here?": a dismissible card over the calculator for a browser with nothing of its own yet.
// It lists the three first steps every empty page lists (ACCOUNT_WAYS: echoes, a character, a backup last), in the
// same words and to the same places (batch 21, shell-03). Any of them, or the ×, hides it for good on this device.
import { ref } from "vue";
import { accountWays } from "../ui/EmptyState.vue";
import { usePlusBar } from "./plusBar";
import { CHOOSE_RESONATOR_TO } from "./resonatorPicker"; // the page the card stands on: Back has no second copy of it to go through

const WAYS = accountWays();

const emit = defineEmits<{ dismiss: [] }>();
const card = ref<HTMLElement | null>(null);
// a fixed card at the bottom: the Ask button sits above it (plusBar.ts)
usePlusBar(card);

function dismiss(): void {
  emit("dismiss");
}
</script>

<style scoped>
.wt-welcome {
  position: fixed;
  z-index: 45;
  left: max(1.25rem, calc(var(--nav-rail-w, 0px) + 1.25rem));
  bottom: calc(1.25rem + var(--nav-bottom-h));
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
  width: min(26rem, calc(100vw - 2.5rem));
  padding: 0.75rem 0.9rem;
  border-radius: 1rem;
  background: oklch(var(--b2));
  color: oklch(var(--bc));
  box-shadow:
    0 16px 40px -12px rgb(0 0 0 / 0.45),
    inset 0 0 0 1px oklch(var(--p) / 0.35);
  animation: wt-welcome-in 0.2s ease-out;
}
.wt-welcome__body {
  min-width: 0;
  flex: 1;
}
.wt-welcome__title {
  padding-right: 2rem;
  font-size: 0.95rem;
  font-weight: 700;
  line-height: 1.3;
}
.wt-welcome__text {
  margin-top: 0.25rem;
  font-size: 0.8rem;
  line-height: 1.45;
  color: oklch(var(--bc) / 0.7);
}
.wt-welcome__ways {
  display: grid;
  gap: 0.25rem;
  margin-top: 0.5rem;
}
.wt-welcome__way {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  min-height: 2.75rem;
  padding: 0.35rem 0.5rem;
  border-radius: 0.6rem;
  font-size: 0.875rem;
  font-weight: 600;
  line-height: 1.25;
  color: oklch(var(--bc));
  text-decoration: none;
  box-shadow: inset 0 0 0 1px oklch(var(--bc) / 0.12);
}
.wt-welcome__way:hover {
  background: oklch(var(--bc) / 0.06);
}
.wt-welcome__way:focus-visible {
  outline: 2px solid oklch(var(--p));
  outline-offset: 2px;
}
.wt-welcome__way--first {
  box-shadow: inset 0 0 0 1px oklch(var(--p) / 0.6);
}
.wt-welcome__step {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 1.5rem;
  height: 1.5rem;
  border-radius: 999px;
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
  background: oklch(var(--bc) / 0.1);
}
.wt-welcome__way--first .wt-welcome__step {
  background: oklch(var(--p));
  color: oklch(var(--pc));
}
.wt-welcome__way-title {
  min-width: 0;
  flex: 1;
}
.wt-welcome__chev {
  width: 1rem;
  height: 1rem;
  flex-shrink: 0;
  opacity: 0.6;
}
.wt-welcome__close {
  position: absolute;
  top: 0.4rem;
  right: 0.4rem;
}
.wt-welcome__close svg {
  width: 1rem;
  height: 1rem;
}
/* a transform-only entrance: headless Electron never advances frames, and nothing may start hidden */
@keyframes wt-welcome-in {
  from {
    transform: translateY(6px);
  }
}
@media (max-width: 767px) {
  .wt-welcome {
    left: 0.75rem;
    right: 0.75rem;
    bottom: calc(0.75rem + var(--nav-bottom-h));
    width: auto;
  }
}
@media (prefers-reduced-motion: reduce) {
  .wt-welcome {
    animation: none;
  }
}
</style>
