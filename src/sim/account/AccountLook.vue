<template>
  <!-- one block for all of them, a row each: a saved team read before an update, a build with two buffs that cannot be on
       together, an account with no copy outside this browser. Each notice draws itself and is not there while it has
       nothing to say; a row without one, and the block without a row, are not there (CSS below) -->
  <section class="plus-card acc-look" :class="{ 'acc-look--kept': reserved > 0 }" aria-labelledby="acc-look-title" data-test-account-notices>
    <SectionHead id="acc-look-title" title="Worth a look" />
    <div :style="reserved ? { minHeight: `${reserved}px` } : undefined">
      <div ref="rowsEl">
        <div v-for="row in ROWS" :key="row" class="look" :class="[`look--${row}`, { 'look--open': open.includes(row) }]">
          <!-- a phone's row: one line, and the notice with its buttons behind it. A wide window has room for the notice itself -->
          <button type="button" class="look__line" :aria-expanded="open.includes(row)" :aria-controls="`acc-look-${row}`" :data-test-account-look="row" @click="toggle(row)">
            <svg class="look__warn" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4l9.5 16h-19L12 4zm0 6v4.5m0 3h.01" /></svg>
            <span class="look__title">{{ titles[row] }}</span>
            <svg class="look__chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M6 9l6 6 6-6" /></svg>
          </button>
          <div :id="`acc-look-${row}`" class="look__body">
            <SyncNotice v-if="row === 'sync'" />
            <!-- builds with two buffs on that the game does not allow together, and what that does to the figures (src/sim/buffConflicts/) -->
            <BuffConflictNotices v-else-if="row === 'conflicts'" quiet compact :level="3" @changed="emit('changed')" />
            <BackupStatus v-else variant="account" />
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
// Wuthering Tools+ — /account's "Worth a look" (batch 36, account-11): three amber paragraphs were a phone screen, and
// they arrived one after the other, moving the page under them on every visit. A phone shows one line each, and the
// block opens at the height it had on the last visit (`kept`), which it lets go of once it has held still.
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { storeToRefs } from "pinia";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import { characterShortName } from "../display/names";
import SectionHead from "../ui/SectionHead.vue";
import BuffConflictNotices from "../buffConflicts/BuffConflictNotices.vue";
import { useBuffConflicts } from "../buffConflicts/useBuffConflicts";
import SyncNotice from "../syncNotice/SyncNotice.vue";
import { behindTeams, type TeamOrigin } from "../syncNotice/syncNotice";
import { isBetaOn } from "../beta/useBeta";
import { outsideChanged, readOutside } from "../backup/outside";
import { lazyPanel } from "../perf/lazyPanel";
import type { AccountPrefs } from "./accountView";

// when a copy of the account last left this browser, with Share and Download; loaded after the page (src/sim/backup/)
const BackupStatus = lazyPanel(() => import("../backup/BackupStatus.vue"));

const ROWS = ["sync", "conflicts", "backup"] as const;
type Row = (typeof ROWS)[number];

const props = defineProps<{ kept: AccountPrefs["look"] }>();
const emit = defineEmits<{ changed: []; "update:kept": [kept: AccountPrefs["look"]] }>();

const { teams } = storeToRefs(useTeamRotationsStore()) as unknown as { teams: { value: TeamOrigin[] } };
const conflicts = useBuffConflicts();
const titles = computed<Record<Row, string>>(() => {
  const behind = behindTeams(teams.value).teams.length;
  const clash = [...new Set(conflicts.counted.value.map((v) => v.conflict.characterId))];
  void outsideChanged.value;
  return {
    // with the beta "Saved teams keep up by themselves" the notice counts on its own what is left to do, and after a sync it
    // says what came of it: the line names what it is about then
    sync: behind && !isBetaOn("followTeams") ? `${behind} saved ${behind === 1 ? "team is" : "teams are"} behind` : "Your saved teams and your account",
    conflicts: clash.length === 1 ? `Two buffs clash on ${characterShortName(clash[0]!)}` : `Buffs clash on ${clash.length} resonators`,
    backup: readOutside() ? "Your last copy is over a month old" : "No copy outside this browser",
  };
});

const open = ref<Row[]>([]);
const toggle = (row: Row): void => {
  open.value = open.value.includes(row) ? open.value.filter((r) => r !== row) : [...open.value, row];
};

/** the rows have all arrived when their height has not changed for this long */
const STILL_MS = 3000;
const rowsEl = ref<HTMLElement | null>(null);
const reserved = ref(props.kept?.width === window.innerWidth ? props.kept.height : 0);
let timer: ReturnType<typeof setTimeout> | null = null;
let observer: ResizeObserver | null = null;
function settled(): void {
  reserved.value = 0;
  // the height with a row open is not the one the next visit starts with
  if (!open.value.length && rowsEl.value) emit("update:kept", { width: window.innerWidth, height: rowsEl.value.offsetHeight });
}
function wait(): void {
  if (timer) clearTimeout(timer);
  timer = setTimeout(settled, STILL_MS);
}
onMounted(() => {
  wait();
  if (typeof ResizeObserver === "undefined" || !rowsEl.value) return;
  observer = new ResizeObserver(wait);
  observer.observe(rowsEl.value);
});
onBeforeUnmount(() => {
  if (timer) clearTimeout(timer);
  observer?.disconnect();
});
</script>

<style scoped>
/* pairs of buffs that move no figure are no reason for a row: they are listed under one that is there */
.look:not(:has(> .look__body > *)),
.look--conflicts:not(:has(.bcn-cards, .bcn-hidden, .bcn-status)),
.acc-look:not(.acc-look--kept, :has(.look:not(.look--conflicts) > .look__body > *, .bcn-cards, .bcn-hidden, .bcn-status)) {
  display: none;
}
/* one weight: only a row's icon is amber. The notices bring their own frames (a Notice, the conflicts' box): off here */
.look ~ .look {
  border-top: 1px solid oklch(var(--bc) / 0.1);
}
.look__body :deep(:is(.plus-notice, .wt-syncn)) {
  margin: 0;
  padding: 0.5rem 0;
  border-radius: 0;
  background: none;
  box-shadow: none;
}
.look__line {
  display: none;
}
@media (max-width: 767px) {
  .look__line {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    width: 100%;
    min-height: var(--plus-tap);
    text-align: start;
  }
  .look__line:focus-visible {
    outline: 2px solid oklch(var(--p));
    outline-offset: -2px;
    border-radius: var(--plus-r-control);
  }
  .look__title {
    flex: 1;
    min-width: 0;
    font-size: 0.88rem;
    font-weight: 600;
    line-height: 1.3;
  }
  .look__warn,
  .look__chevron {
    flex: none;
    width: 1.2rem;
    height: 1.2rem;
  }
  .look__warn {
    color: oklch(var(--wa));
  }
  .look__chevron {
    color: oklch(var(--bc) / 0.75);
    transition: transform 0.15s ease;
  }
  .look--open .look__chevron {
    transform: rotate(180deg);
  }
  .look:not(.look--open) > .look__body {
    display: none;
  }
  /* the notice under its own line: the line has the icon */
  .look__body :deep(.plus-notice) {
    padding-top: 0;
  }
  .look__body :deep(:is(.plus-notice__icon, .bcn-icon)) {
    display: none;
  }
  /* what the player hid, or the answer to "Keep only", is a line of its own already */
  .look:has(.bcn-hidden, .bcn-status) > .look__line {
    display: none;
  }
  .look:has(.bcn-hidden, .bcn-status) > .look__body {
    display: block;
  }
}
</style>
