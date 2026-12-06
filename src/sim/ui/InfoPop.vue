<template>
  <span ref="root" class="plus-info" :class="{ 'plus-info--inline': !TOP_LAYER }">
    <button
      ref="button"
      type="button"
      class="plus-info__btn"
      :class="{ 'plus-info__btn--text': !!$slots.trigger }"
      :aria-label="$slots.trigger ? undefined : label"
      :aria-expanded="open"
      :aria-controls="panelId"
      :data-test-info-pop="id"
      @click.stop="toggle">
      <slot name="trigger">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path stroke-linecap="round" d="M12 11v5M12 8h.01" />
        </svg>
      </slot>
    </button>
    <div
      v-if="TOP_LAYER || open"
      :id="panelId"
      ref="panel"
      class="plus-info__panel"
      :class="[`plus-info__panel--${align}`, { 'plus-info__panel--top': TOP_LAYER }]"
      :popover="TOP_LAYER ? 'auto' : undefined"
      role="dialog"
      tabindex="-1"
      :aria-label="label"
      :style="place"
      :data-test-info-pop-panel="id"
      @toggle="onToggle"
      @click.stop>
      <template v-if="open">
        <div class="plus-info__head">
          <h3 class="plus-info__title">{{ label }}</h3>
          <button type="button" class="plus-info__close" aria-label="Close" data-test-info-pop-close @click="close()">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
        <div class="plus-info__body"><slot /></div>
      </template>
    </div>
  </span>
</template>

<script setup lang="ts">
// Wuthering Tools+ — an (i) that opens an explanation (src/sim/README.md, "The shared page pieces").
//
//   <InfoPop id="build-score" label="Build score">How close the echoes' substats are to the best ones for …</InfoPop>
//
// It replaces `title="…"` wherever the title was the only place a meaning lived: a finger cannot open a title, and
// the plus pages had 364 of them (batch 21 audit, consistency-07). The panel opens in the browser's top layer
// (the Popover API), so a card's `overflow: hidden`, a sticky bar or a transformed parent cannot clip or cover it;
// a tap outside or Escape closes it and the keyboard's place goes back to the button. Below 640 px it is a sheet at
// the bottom of the screen. A browser without the Popover API (and the unit tests' jsdom) gets the panel in place,
// under the button, closed the same ways. The explanation is only in the page while the panel is open.
import { nextTick, onBeforeUnmount, ref, useId } from "vue";

const props = withDefaults(
  defineProps<{
    /** names the button and the panel in tests: data-test-info-pop="<id>" */
    id: string;
    /** what is explained, a noun phrase: the button's name ("Build score") and the panel's heading */
    label: string;
    /** which edge of the button the panel lines up with */
    align?: "left" | "right";
  }>(),
  { align: "left" },
);
const emit = defineEmits<{ open: []; close: [] }>();

const TOP_LAYER = typeof HTMLElement !== "undefined" && "popover" in HTMLElement.prototype && typeof HTMLElement.prototype.showPopover === "function";
const SHEET = "(max-width: 639.98px)";
const isSheet = (): boolean => typeof matchMedia === "function" && matchMedia(SHEET).matches;

const panelId = `plus-info-${useId()}`;
const root = ref<HTMLElement | null>(null);
const button = ref<HTMLButtonElement | null>(null);
const panel = ref<HTMLElement | null>(null);
const open = ref(false);
const place = ref<Record<string, string>>({});

/** Under the button, flipped above when there is no room below, and never past the window's edge. */
const position = (): void => {
  const b = button.value;
  const p = panel.value;
  if (!TOP_LAYER || !b || !p) return;
  if (isSheet()) {
    place.value = {};
    return;
  }
  const r = b.getBoundingClientRect();
  const w = p.offsetWidth;
  const h = p.offsetHeight;
  const GAP = 6;
  const EDGE = 8;
  const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(v, Math.max(lo, hi)));
  const left = clamp(props.align === "left" ? r.left : r.right - w, EDGE, window.innerWidth - w - EDGE);
  const below = r.bottom + GAP;
  const top = below + h > window.innerHeight - EDGE && r.top - GAP - h >= EDGE ? r.top - GAP - h : clamp(below, EDGE, window.innerHeight - h - EDGE);
  place.value = { left: `${Math.round(left)}px`, top: `${Math.round(top)}px` };
};

// a page that scrolls or a window that changes size moves the button away from its panel: the panel closes
// (the phone's sheet is fixed to the screen, so it stays)
const onScroll = (event: Event): void => {
  if (isSheet()) return;
  if (panel.value && event.target instanceof Node && panel.value.contains(event.target)) return;
  close(false);
};
const onResize = (): void => close(false);
const onDocumentClick = (event: Event): void => {
  if (root.value && event.target instanceof Node && !root.value.contains(event.target)) close(false);
};
const onDocumentKey = (event: KeyboardEvent): void => {
  if (event.key !== "Escape") return;
  event.stopPropagation();
  close();
};

const listen = (on: boolean): void => {
  const f = on ? "addEventListener" : "removeEventListener";
  window[f]("scroll", onScroll, true);
  window[f]("resize", onResize);
  if (!TOP_LAYER) {
    document[f]("click", onDocumentClick);
    document[f]("keydown", onDocumentKey as EventListener, true);
  }
};

async function show(): Promise<void> {
  if (open.value) return;
  open.value = true;
  await nextTick();
  const p = panel.value;
  if (!p) return;
  if (TOP_LAYER) {
    try {
      p.showPopover();
    } catch {
      /* already showing, or the element left the page meanwhile */
    }
    position();
  }
  listen(true);
  p.focus({ preventScroll: true });
  emit("open");
}

/** `refocus`: put the keyboard back on the button (not when the reader tapped or scrolled somewhere else). */
function close(refocus = true): void {
  if (!open.value) return;
  const p = panel.value;
  const hadFocus = !!p && p.contains(document.activeElement);
  open.value = false;
  listen(false);
  if (TOP_LAYER && p?.matches(":popover-open")) {
    try {
      p.hidePopover();
    } catch {
      /* closed already */
    }
  }
  if (refocus && hadFocus) button.value?.focus({ preventScroll: true });
  emit("close");
}

const toggle = (): void => {
  if (open.value) close();
  else void show();
};

// the browser closed it (a tap outside, Escape, another popover opening): follow
const onToggle = (event: Event): void => {
  if ((event as ToggleEvent).newState === "closed" && open.value) close();
};

onBeforeUnmount(() => listen(false));

defineExpose({ show, close });
</script>

<style>
/* not scoped: the panel is in the top layer, and one rule set serves every page */
.plus-info {
  display: inline-flex;
  vertical-align: middle;
}
.plus-info--inline {
  position: relative;
}
.plus-info__btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.75rem;
  height: 1.75rem;
  border-radius: 9999px;
  color: oklch(var(--bc) / 0.7);
  position: relative;
  cursor: pointer;
}
.plus-info__btn > svg {
  width: 1.05rem;
  height: 1.05rem;
}
/* the mark is small; the area a finger gets is 44 px, without moving the line it sits on */
.plus-info__btn::after {
  content: "";
  position: absolute;
  left: 50%;
  top: 50%;
  width: var(--plus-tap, 44px);
  height: var(--plus-tap, 44px);
  transform: translate(-50%, -50%);
}
@media (pointer: fine) {
  .plus-info__btn::after {
    width: 100%;
    height: 100%;
  }
}
.plus-info__btn:hover,
.plus-info__btn[aria-expanded="true"] {
  color: oklch(var(--bc));
  background: oklch(var(--bc) / 0.1);
}
.plus-info__btn:focus-visible {
  outline: 2px solid oklch(var(--p));
  outline-offset: 1px;
}
/* a word or a figure as the trigger: it reads as text with a dotted underline */
.plus-info__btn--text {
  width: auto;
  height: auto;
  border-radius: 0.25rem;
  color: inherit;
  text-decoration: underline dotted;
  text-underline-offset: 3px;
}
.plus-info__btn--text::after {
  width: 100%;
  min-width: var(--plus-tap, 44px);
}
.plus-info__btn--text:hover,
.plus-info__btn--text[aria-expanded="true"] {
  color: inherit;
  background: transparent;
  text-decoration-style: solid;
}

.plus-info__panel {
  width: min(26rem, calc(100vw - 1rem));
  max-height: min(32rem, calc(100dvh - 1rem));
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 0.9rem 1rem 1rem;
  border: 1px solid oklch(var(--bc) / 0.16);
  border-radius: var(--plus-r-card, 0.9rem);
  background: oklch(var(--b1));
  color: oklch(var(--bc));
  box-shadow: 0 18px 40px -12px oklch(0 0 0 / 0.45);
  font-size: var(--plus-fs-body, 0.9rem);
  font-weight: 400;
  line-height: 1.5;
  text-align: start;
  white-space: normal;
}
.plus-info__panel:focus {
  outline: none;
}
.plus-info__panel:focus-visible {
  outline: 2px solid oklch(var(--p));
  outline-offset: -2px;
}
/* in the top layer: placed by the script on a wide screen */
.plus-info__panel--top {
  position: fixed;
  inset: auto;
  margin: 0;
}
.plus-info__panel--top:not(:popover-open) {
  display: none;
}
.plus-info__panel--top::backdrop {
  background: transparent;
}
/* in place (no Popover API): under the button */
.plus-info--inline > .plus-info__panel {
  position: absolute;
  top: calc(100% + 0.4rem);
  z-index: 70;
}
.plus-info--inline > .plus-info__panel--left {
  left: 0;
}
.plus-info--inline > .plus-info__panel--right {
  right: 0;
}
.plus-info__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 0.4rem;
}
.plus-info__title {
  font-size: 0.95rem;
  font-weight: 700;
  line-height: 1.3;
}
.plus-info__close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 1.75rem;
  height: 1.75rem;
  margin: -0.25rem -0.35rem 0 0;
  border-radius: 9999px;
  color: oklch(var(--bc) / 0.75);
  position: relative;
  cursor: pointer;
}
.plus-info__close > svg {
  width: 1rem;
  height: 1rem;
}
.plus-info__close::after {
  content: "";
  position: absolute;
  inset: 50% auto auto 50%;
  width: var(--plus-tap, 44px);
  height: var(--plus-tap, 44px);
  transform: translate(-50%, -50%);
}
.plus-info__close:hover {
  color: oklch(var(--bc));
  background: oklch(var(--bc) / 0.1);
}
.plus-info__close:focus-visible {
  outline: 2px solid oklch(var(--p));
  outline-offset: 1px;
}
.plus-info__body {
  color: oklch(var(--bc) / 0.85);
}
.plus-info__body > * + * {
  margin-top: 0.5rem;
}
.plus-info__body :where(a) {
  color: oklch(var(--p));
  text-decoration: underline;
  text-underline-offset: 2px;
}
.plus-info__body :where(ul) {
  padding-left: 1.1rem;
  list-style: disc;
}
/* a phone: a sheet at the bottom of the screen, clear of the gesture bar */
@media (max-width: 639.98px) {
  .plus-info__panel,
  .plus-info--inline > .plus-info__panel {
    position: fixed;
    inset: auto 0.5rem calc(0.5rem + env(safe-area-inset-bottom, 0px)) 0.5rem;
    width: auto;
    max-height: 70dvh;
    z-index: 70;
  }
  .plus-info__panel--top::backdrop {
    background: oklch(0 0 0 / 0.35);
  }
}
</style>
