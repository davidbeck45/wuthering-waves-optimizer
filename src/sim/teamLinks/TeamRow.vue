<template>
  <component :is="tag" class="team-row" :class="{ 'team-row--press': tag !== 'div' }" v-bind="to ? { to } : tag === 'button' ? { type: 'button' } : {}">
    <TeamFaces class="team-row__faces" :ids="ordered" :size="34" :dots="false" aria-hidden="true" />
    <span class="team-row__words">
      <span class="team-row__name" :role="heading ? 'heading' : undefined" :aria-level="heading || undefined" :title="fullName || title" v-bind="titleAttrs">{{ title }}</span>
      <span v-if="note" class="team-row__note" v-bind="noteAttrs">{{ note }}</span>
      <!-- `dps` null: not known yet, its line is there from the start -->
      <span v-if="dps !== undefined || $slots.meta" class="team-row__meta">
        <span v-if="dps !== undefined" class="plus-num team-row__dps" v-bind="dpsAttrs">{{ dps == null ? "\u00a0" : `${fmtInt(dps)} DPS` }}</span>
        <slot name="meta" />
      </span>
    </span>
    <slot name="end">
      <svg v-if="tag !== 'div'" class="team-row__go" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 6l6 6-6 6" stroke-linecap="round" stroke-linejoin="round" /></svg>
    </slot>
  </component>
</template>

<script setup lang="ts">
// Wuthering Tools+ — one team in a list, the same row on every page that lists teams (batch 36): the main DPS's face
// first, the team's one name, one line with one DPS figure (wuwa_calc's, on the echoes worn), and a slot at the right.
// Build my team drew chips of a stale tier, the cue cards ringed faces, Energy check a third line under the name.
import { computed } from "vue";
import { RouterLink } from "vue-router";
import { fmtInt } from "../display/format";
import TeamFaces from "../ui/TeamFaces.vue";

const props = defineProps<{
  chars: ReadonlyArray<string | null>;
  /** its face comes first */
  main?: string | null;
  title: string;
  /** the name as stored, for the tooltip */
  fullName?: string;
  /** a second line: what tells this team from a like-named one */
  note?: string;
  /** absent: a row without a figure; null: not worked out yet */
  dps?: number | null;
  /** a link, a button (`press`), or neither */
  to?: string | object;
  press?: boolean;
  /** the name as a heading of this level */
  heading?: number;
  titleAttrs?: Record<string, string>;
  noteAttrs?: Record<string, string>;
  dpsAttrs?: Record<string, string>;
}>();
const tag = computed(() => (props.to ? RouterLink : props.press ? "button" : "div"));
const ordered = computed(() => {
  const ids = props.chars.filter((c): c is string => !!c);
  return props.main && ids.includes(props.main) ? [props.main, ...ids.filter((c) => c !== props.main)] : ids;
});
</script>

<style>
.team-row {
  display: flex;
  align-items: center;
  gap: 0.8rem;
  width: 100%;
  min-width: 0;
  color: oklch(var(--bc));
  text-align: start;
}
.team-row--press {
  min-height: 4rem;
  padding: 0.6rem 0.8rem;
  border-radius: var(--plus-r-card);
  background: oklch(var(--b2));
  box-shadow: inset 0 0 0 1px oklch(var(--bc) / 0.07);
  transition: background 0.15s;
}
.team-row--press:hover {
  background: oklch(var(--b3));
}
.team-row--press:focus-visible {
  outline: 2px solid oklch(var(--p));
  outline-offset: 2px;
}
.team-row__words {
  display: grid;
  flex: 1 1 auto;
  gap: 0.1rem;
  min-width: 0;
}
.team-row__name {
  font-size: var(--plus-fs-body);
  font-weight: 650;
  line-height: 1.3;
  overflow-wrap: anywhere;
}
.team-row__note {
  font-size: var(--plus-fs-small);
  line-height: 1.35;
  color: oklch(var(--bc) / 0.72);
}
.team-row__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.1rem 0.6rem;
  font-size: var(--plus-fs-small);
  line-height: 1.4;
  color: oklch(var(--bc) / 0.72);
}
.team-row__dps {
  font-weight: 650;
  color: oklch(var(--bc) / 0.9);
}
.team-row__go {
  flex: none;
  width: 1.1rem;
  height: 1.1rem;
  color: oklch(var(--bc) / 0.45);
}
.team-rows {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 23rem), 1fr));
  gap: var(--plus-gap-item);
}
.team-rows > li {
  display: grid;
  min-width: 0;
}
@media (max-width: 639.98px) {
  .team-row {
    gap: 0.6rem;
  }
  .team-row--press {
    padding-inline: 0.7rem;
  }
}
</style>
