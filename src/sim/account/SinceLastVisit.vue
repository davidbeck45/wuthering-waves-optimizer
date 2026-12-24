<template>
  <RouterLink v-if="changed" :to="{ path: '/whats-new', query: { tab: 'numbers' } }" class="acc-since" data-test-account-since data-kind="change">
    <span class="acc-since__words">
      <b>Since your last change</b>
      <span>{{ changed.lead }} <span class="plus-num" :class="changed.up ? 'acc-gain-up' : 'acc-gain-down'">{{ changed.before }} → {{ changed.after }}</span>. {{ changed.why }}</span>
    </span>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 6l6 6-6 6" stroke-linecap="round" stroke-linejoin="round" /></svg>
  </RouterLink>
  <RouterLink v-else-if="line" :to="{ path: '/whats-new', query: { tab: 'numbers' } }" class="acc-since" data-test-account-since>
    <span class="acc-since__words">
      <b>Since your last visit</b>
      <span>{{ line.name }} <span class="plus-num" :class="line.up ? 'acc-gain-up' : 'acc-gain-down'">{{ line.change }}</span>{{ line.rest }}</span>
    </span>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 6l6 6-6 6" stroke-linecap="round" stroke-linejoin="round" /></svg>
  </RouterLink>
</template>

<script setup lang="ts">
// Wuthering Tools+ — what moved most in the player's figures since they were last here, and why, in one line; nothing
// when nothing moved. The figures and the reasons are the numbers log's own (src/sim/numbersLog/compare.ts).
import { computed, onBeforeUnmount, onMounted } from "vue";
import { RouterLink } from "vue-router";
import { fmtSignedPct } from "../display/format";
import { characterShortName } from "../display/names";
import { biggestMoves, causeText } from "../numbersLog/compare";
import { NAMES, useNumbersLog } from "../numbersLog/useNumbersLog";
import { numbersState } from "../numbersLog/view";
import { sinceLastChange } from "./sinceChange";
import { markVisit, visitBase } from "./lastVisit";

const { log } = useNumbersLog({ stale: false });
const base = visitBase();

/** the change just made, when it moved the page's own answer: it comes before what moved since the last visit */
const changed = computed(() => sinceLastChange(log.value.entries, NAMES));

const line = computed(() => {
  const entries = log.value.entries;
  // the record they saw may have been dropped by the log's cap: then there is nothing honest to compare with
  if (base === null || !entries.some((e) => e.at === base) || entries[entries.length - 1]!.at <= base) return null;
  const state = numbersState(log.value, true, base);
  if (state.kind !== "compared") return null;
  const { moves, importedAt } = state.comparison;
  const top = biggestMoves(moves, 1)[0];
  if (!top || top.change === null) return null;
  const why = causeText(top.cause, NAMES, !!importedAt, top.kind).replace(/\.$/, "");
  const name = top.kind === "team" ? `${top.members.map((id) => characterShortName(id) || id).join(" · ")}` : characterShortName(top.id) || top.id;
  return { name, change: fmtSignedPct(top.change), up: top.change >= 0, rest: `. ${why}${moves.length > 1 ? `. ${moves.length - 1} more moved` : ""}.` };
});

const mark = (): void => markVisit(log.value.entries[log.value.entries.length - 1]?.at);
onMounted(() => window.addEventListener("pagehide", mark));
onBeforeUnmount(() => {
  window.removeEventListener("pagehide", mark);
  mark();
});
</script>

<style scoped>
.acc-since {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-height: var(--plus-tap);
  padding: 0.55rem 0.85rem;
  border-radius: var(--plus-r-card);
  color: oklch(var(--bc));
  background: oklch(var(--b2));
  box-shadow: inset 0 0 0 1px oklch(var(--bc) / 0.07);
}
.acc-since:hover {
  box-shadow: inset 0 0 0 1px oklch(var(--p) / 0.6);
}
.acc-since__words {
  display: flex;
  flex: 1;
  flex-wrap: wrap;
  gap: 0 0.6rem;
  min-width: 0;
  font-size: var(--plus-fs-small);
  line-height: 1.4;
}
.acc-since svg {
  flex: none;
  width: 1rem;
  height: 1rem;
  color: oklch(var(--bc) / 0.7);
}
</style>
