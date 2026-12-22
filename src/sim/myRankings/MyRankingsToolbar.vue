<template>
  <div class="mr-toolbar">
    <!-- phone: one Options button, the controls in a bottom sheet -->
    <button type="button" class="plus-btn mr-toolbar__options" :aria-expanded="sheet" data-test-my-rankings-options @click="sheet = true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-4" aria-hidden="true"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" stroke-linecap="round" /><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" /></svg>
      Options
    </button>
    <Teleport to="body">
      <div v-if="sheet" class="mr-sheet" data-test-my-rankings-sheet>
        <div class="mr-sheet__backdrop" @click="sheet = false"></div>
        <div ref="panel" class="mr-sheet__panel" role="dialog" aria-modal="true" aria-label="Ranking options">
          <div class="mr-sheet__grip" aria-hidden="true"></div>
          <div class="mr-sheet__head">
            <span>Options</span>
            <button type="button" class="plus-btn plus-btn--ghost plus-btn--icon" aria-label="Close" data-test-my-rankings-sheet-close @click="sheet = false">✕</button>
          </div>
          <label class="mr-sheet__row">
            <span>
              <span class="font-semibold">Upgrade estimates</span>
              <span class="mr-sheet__hint">the next sequence, and the weapon at R5</span>
            </span>
            <input :checked="investment" type="checkbox" class="toggle toggle-primary" :disabled="running" @change="setInvestment($event)" />
          </label>
          <label class="mr-sheet__row">
            <span>
              <span class="font-semibold">Team buffs from the members</span>
              <span class="mr-sheet__hint">off: each resonator's saved Team Buffs panel</span>
            </span>
            <input v-model="autoTeamBuffs" type="checkbox" class="toggle toggle-primary" :disabled="running" />
          </label>
          <RouterLink :to="{ path: '/rankings', hash: rankingsMineHash() }" class="mr-sheet__row mr-sheet__row--link" @click="sheet = false">
            <span class="font-semibold">Team rankings for my account</span>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-4" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8" stroke-linecap="round" stroke-linejoin="round" /></svg>
          </RouterLink>
          <p v-if="running" class="mr-sheet__hint">You can change these when the ranking finishes.</p>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ — the /my-rankings options on a phone: one "Options" button and its bottom sheet. On a desktop each
// switch stands beside the table it acts on (MyRankingsSwitch.vue).
import { onBeforeUnmount, ref } from "vue";
import { useRouter } from "vue-router";
import { installSheetBackGuard } from "../shell/askBackGuard";
import { useModalSheet } from "../a11y/modalSheet";
import { autoTeamBuffs } from "../teamContext/autoTeamBuffs";
import { rankingsMineHash } from "../account/accountState";

defineProps<{ investment: boolean; running: boolean }>();
const emit = defineEmits<{ "update:investment": [value: boolean] }>();

const sheet = ref(false);
const setInvestment = (event: Event): void => emit("update:investment", (event.target as HTMLInputElement).checked);
// modal for the keyboard and a screen reader too: focus moves into the sheet, Tab stays in it, the page behind is inert,
// Escape closes it and focus goes back to Options (it went to the page's top: batch 21 audit, a11y-01)
const panel = ref<HTMLElement | null>(null);
useModalSheet(panel, sheet, () => (sheet.value = false));
// Back closes the sheet and stays on the page, as it does for the Ask sheet (it is no <dialog>: Back left for the page before)
const router = useRouter();
if (router) onBeforeUnmount(installSheetBackGuard(router, { sheetOpen: () => sheet.value, close: () => (sheet.value = false) }));
</script>

<style scoped>
.mr-toolbar {
  display: flex;
  align-items: center;
}
/* DaisyUI draws a disabled toggle grey and empty, so while a ranking ran both switches read as off though they were on
   (2026-11-02 desktop audit, D16): a checked one keeps its colour, faded */
.mr-sheet__row .toggle-primary:checked:disabled {
  border-color: oklch(var(--p) / 0.1);
  background-color: oklch(var(--p));
  color: oklch(var(--pc));
  --togglehandleborder: 0 0;
  opacity: 0.55;
}
@media (min-width: 768px) {
  .mr-toolbar {
    display: none;
  }
}
.mr-sheet {
  position: fixed;
  inset: 0;
  z-index: 1000;
  touch-action: none; /* the panel, a scroller, still pans its own content */
}
/* a finger on the dim or on a sheet with nothing to scroll moved the page behind it (tools/touch.mjs: 570 px in two
   swipes): the dim takes no pan, and the panel keeps its own scrolling to itself */
.mr-sheet__backdrop {
  position: absolute;
  inset: 0;
  background: rgb(0 0 0 / 0.45);
  touch-action: none;
}
.mr-sheet__panel {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  max-height: 85dvh;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 0.5rem 1rem calc(1rem + env(safe-area-inset-bottom));
  border-radius: 1.1rem 1.1rem 0 0;
  background: oklch(var(--b2));
  color: oklch(var(--bc));
  box-shadow: 0 -12px 40px -10px rgb(0 0 0 / 0.5);
}
.mr-sheet__grip {
  width: 2.5rem;
  height: 0.25rem;
  margin: 0.15rem auto 0.4rem;
  border-radius: 9999px;
  background: oklch(var(--bc) / 0.2);
}
.mr-sheet__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-weight: 700;
  margin-bottom: 0.5rem;
}
.mr-sheet__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.7rem 0;
  border-top: 1px solid oklch(var(--bc) / 0.08);
  font-size: 0.9rem;
}
.mr-sheet__row > span:first-child {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.mr-sheet__row--link {
  color: oklch(var(--p));
}
.mr-sheet__hint {
  font-size: 0.75rem;
  color: oklch(var(--bc) / 0.7);
}
</style>
