<template>
  <div
    class="plus-notice"
    :class="[`plus-notice--${tone}`, { 'plus-notice--open': !collapsible || open, 'plus-notice--row': !$slots.default || (collapsible ? !open : !title && !summary) }]"
    :data-tone="tone"
    data-test-notice>
    <span class="plus-notice__icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path :d="ICONS[tone]" /></svg>
    </span>
    <div class="plus-notice__main">
      <button v-if="collapsible" type="button" class="plus-notice__line plus-notice__line--toggle" :aria-expanded="open" :aria-controls="bodyId" data-test-notice-toggle @click="open = !open">
        <span class="plus-notice__words">
          <strong v-if="title" class="plus-notice__title">{{ title }}</strong>
          <span v-if="summary" class="plus-notice__summary">{{ summary }}</span>
        </span>
        <svg class="plus-notice__chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M6 9l6 6 6-6" /></svg>
      </button>
      <p v-else-if="title || summary" class="plus-notice__line">
        <strong v-if="title" class="plus-notice__title">{{ title }}</strong>
        <span v-if="summary" class="plus-notice__summary">{{ summary }}</span>
      </p>
      <div v-if="$slots.default && (!collapsible || open)" :id="bodyId" class="plus-notice__body"><slot /></div>
      <div v-if="$slots.actions && (!collapsible || open || actionsAlways)" class="plus-notice__actions"><slot name="actions" /></div>
    </div>
    <button v-if="dismissible" type="button" class="plus-notice__dismiss" :aria-label="dismissLabel" data-test-notice-dismiss @click="emit('dismiss')">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" d="M6 6l12 12M18 6L6 18" /></svg>
    </button>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ — one notice (src/sim/README.md, "The shared page pieces"). The plus pages used DaisyUI's
// `alert` 96 times and a dozen notices of their own, and /account opened with four of them stacked: on a phone the
// best team sat 2,034 px down (batch 21 audit, account-01, consistency-10).
//
//   <Notice tone="warn" title="Two buffs do not stack" summary="Sigrika and Lynae both give Fusion DMG Amplify" collapsible>
//     …the details, shown when the line is tapped…
//     <template #actions><RouterLink class="plus-btn" to="/buffs">Open Buff finder</RouterLink></template>
//   </Notice>
//
// A notice is ONE line until the reader asks for more: `title` says what, `summary` says the one fact, and with
// `collapsible` the body waits behind the line. On a wide window the buttons of a notice that is one text stand at the
// end of its line, in one column under each other when notices are stacked. The tone is carried by the icon's shape as well as the colour.
// It has no live-region role: a notice that is on the page when it loads must not interrupt a screen reader. A
// notice that appears because of something the reader just did takes `role="status"` (or "alert" for a failure) from
// the page.
import { useId } from "vue";

withDefaults(
  defineProps<{
    tone?: "info" | "ok" | "warn" | "error" | "neutral";
    title?: string;
    /** the one fact, on the title's line; it is cut with an ellipsis on a phone while the notice is closed */
    summary?: string;
    /** the body waits behind the line */
    collapsible?: boolean;
    /** keep the actions on screen while the body is closed */
    actionsAlways?: boolean;
    dismissible?: boolean;
    dismissLabel?: string;
  }>(),
  { tone: "info", dismissLabel: "Dismiss" },
);
const emit = defineEmits<{ dismiss: [] }>();

const open = defineModel<boolean>("open", { default: false });
const bodyId = `plus-notice-${useId()}`;

// one shape per tone: a circled i, a tick, a triangle, an octagon's cross, a dot
const ICONS = {
  info: "M12 21a9 9 0 100-18 9 9 0 000 18zm0-10v5m0-8h.01",
  ok: "M12 21a9 9 0 100-18 9 9 0 000 18zm-4-9l3 3 5-6",
  warn: "M12 4l9.5 16h-19L12 4zm0 6v4.5m0 3h.01",
  error: "M8.2 3h7.6L21 8.2v7.6L15.8 21H8.2L3 15.8V8.2L8.2 3zM9 9l6 6m0-6l-6 6",
  neutral: "M12 21a9 9 0 100-18 9 9 0 000 18zm0-9h.01",
} as const;

</script>

<style>
.plus-notice {
  --plus-notice-c: var(--in);
  display: flex;
  align-items: flex-start;
  gap: 0.6rem;
  padding: 0.55rem 0.75rem;
  border-radius: var(--plus-r-control, 0.55rem);
  background: oklch(var(--plus-notice-c) / 0.1);
  box-shadow: inset 0 0 0 1px oklch(var(--plus-notice-c) / 0.4);
  color: oklch(var(--bc));
  font-size: var(--plus-fs-body, 0.9rem);
  line-height: 1.45;
}
.plus-notice--ok {
  --plus-notice-c: var(--su);
}
.plus-notice--warn {
  --plus-notice-c: var(--wa);
}
.plus-notice--error {
  --plus-notice-c: var(--er);
}
.plus-notice--neutral {
  --plus-notice-c: var(--bc);
  background: oklch(var(--b2));
  box-shadow: inset 0 0 0 1px oklch(var(--bc) / 0.12);
}
.plus-notice__icon {
  display: inline-flex;
  flex: none;
  width: 1.25rem;
  height: 1.25rem;
  margin-top: 0.1rem;
}
.plus-notice--info .plus-notice__icon {
  color: oklch(var(--in));
}
.plus-notice--ok .plus-notice__icon {
  color: oklch(var(--su));
}
.plus-notice--warn .plus-notice__icon {
  color: oklch(var(--wa));
}
.plus-notice--error .plus-notice__icon {
  color: oklch(var(--er));
}
.plus-notice--neutral .plus-notice__icon {
  color: oklch(var(--bc) / 0.7);
}
.plus-notice__main {
  flex: 1;
  min-width: 0;
}
.plus-notice__line {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.1rem 0.5rem;
  width: 100%;
  min-width: 0;
  text-align: start;
}
.plus-notice__line--toggle {
  flex-wrap: nowrap;
  align-items: center;
  cursor: pointer;
  position: relative;
}
/* the line is one row of text; the area a finger gets is 44 px */
.plus-notice__line--toggle::after {
  content: "";
  position: absolute;
  inset: 50% -0.5rem auto -2.2rem;
  height: var(--plus-tap, 44px);
  transform: translateY(-50%);
}
.plus-notice__line--toggle:focus-visible {
  outline: 2px solid oklch(var(--p));
  outline-offset: 3px;
  border-radius: 0.3rem;
}
.plus-notice__words {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.1rem 0.5rem;
  flex: 1;
  min-width: 0;
}
.plus-notice__title {
  font-weight: 650;
}
.plus-notice__summary {
  min-width: 0;
  color: oklch(var(--bc) / 0.85);
}
/* closed: one line each, cut with an ellipsis, so four notices are four lines */
/* The summary stays on the title's line only while it has 9rem of room there: with less it wraps to a second line,
   which the one-line box does not show (a summary cut to "T…" on a phone says nothing). */
.plus-notice:not(.plus-notice--open) .plus-notice__words {
  height: 1.45em;
  overflow: hidden;
}
.plus-notice:not(.plus-notice--open) .plus-notice__title {
  flex: 0 1 auto;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.plus-notice:not(.plus-notice--open) .plus-notice__summary {
  flex: 1 1 9rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.plus-notice__chevron {
  flex: none;
  width: 1.1rem;
  height: 1.1rem;
  color: oklch(var(--bc) / 0.75);
  transition: transform 0.15s ease;
}
.plus-notice--open .plus-notice__chevron {
  transform: rotate(180deg);
}
.plus-notice__body {
  margin-top: 0.3rem;
  color: oklch(var(--bc) / 0.88);
}
.plus-notice__line + .plus-notice__body:empty {
  display: none;
}
.plus-notice__body > * + * {
  margin-top: 0.4rem;
}
.plus-notice__body :where(a:not(.plus-btn)) {
  text-decoration: underline;
  text-underline-offset: 2px;
}
.plus-notice__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-top: 0.55rem;
}
@media (min-width: 768px) {
  .plus-notice--row {
    align-items: center;
  }
  .plus-notice--row .plus-notice__icon {
    margin-top: 0;
  }
  .plus-notice--row .plus-notice__main {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem 1rem;
  }
  .plus-notice--row :is(.plus-notice__line, .plus-notice__body) {
    flex: 1 1 20rem;
    width: auto;
    margin-top: 0;
  }
  .plus-notice--row .plus-notice__actions {
    align-items: center;
    margin-top: 0;
    margin-inline-start: auto;
  }
}
.plus-notice__dismiss {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 1.5rem;
  height: 1.5rem;
  border-radius: 9999px;
  color: oklch(var(--bc) / 0.75);
  position: relative;
  cursor: pointer;
}
.plus-notice__dismiss > svg {
  width: 0.95rem;
  height: 0.95rem;
}
.plus-notice__dismiss::after {
  content: "";
  position: absolute;
  inset: 50% auto auto 50%;
  width: var(--plus-tap, 44px);
  height: var(--plus-tap, 44px);
  transform: translate(-50%, -50%);
}
.plus-notice__dismiss:hover {
  color: oklch(var(--bc));
  background: oklch(var(--bc) / 0.1);
}
.plus-notice__dismiss:focus-visible {
  outline: 2px solid oklch(var(--p));
  outline-offset: 1px;
}
/* notices one under another: a stack with one gap, wherever a page puts them */
.plus-notices {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}
@media (prefers-reduced-motion: reduce) {
  .plus-notice__chevron {
    transition: none;
  }
}
</style>
