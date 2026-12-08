<template>
  <div class="wt-press" :class="{ 'wt-press--auto': press.short, 'wt-press--open': open, 'wt-press--flash': flash }" :style="{ '--hue': press.hue }" data-test-rotlist-row :data-id="press.id" :data-dmg="press.dmg ?? 0">
    <button type="button" class="wt-press__line" :aria-expanded="open" :aria-controls="open ? detailId : undefined" data-test-rotlist-line @click="emit('toggle', press.id)">
      <span class="wt-press__chip">
        <span v-if="chip" :class="['rv-chip', `rv-chip--${chip.kind}`, { 'rv-chip--forte': chip.forte }]" data-test-rotlist-chip
          >{{ chip.text }}<span v-if="chip.suffix" class="rv-chip__suffix">{{ chip.suffix }}</span></span
        >
      </span>
      <span class="wt-press__what">
        <span class="wt-press__name" data-test-rotlist-name
          ><span v-if="press.guest" class="wt-press__owner rv-hue-text">{{ press.owner }}</span> {{ name }}</span
        >
        <span v-if="press.tag" class="wt-press__tag" :class="`wt-press__tag--${press.tag.kind}`" data-test-rotlist-tag>{{ tagText(press.tag) }}</span>
      </span>
      <span class="wt-press__dmg tabular-nums" data-test-rotlist-dmg>{{ press.dmg === null ? "" : fmtCompact(press.dmg) }}</span>
      <span v-if="press.dmg !== null" class="wt-press__bar rv-hue-dot" :style="{ width: `${(bar * 100).toFixed(2)}%` }" aria-hidden="true"></span>
    </button>

    <div v-if="open" :id="detailId" class="wt-press__detail" data-test-rotlist-detail>
      <p v-if="press.dmg !== null" class="wt-press__sum">
        <b class="tabular-nums" data-test-rotlist-exact>{{ fmtInt(press.dmg) }}</b> damage<template v-if="share !== null">
          · <span data-test-rotlist-share>{{ fmtPct(share) }} of {{ sectionLabel }}</span></template
        >
      </p>
      <p class="wt-press__meta">
        <template v-if="press.guest">{{ press.owner }}, off field · </template
        ><template v-if="press.short">plays by itself · </template>ends at {{ press.time || "the start" }}
      </p>
      <p v-if="press.tag" class="wt-press__meta" data-test-rotlist-cut>
        Cut: {{ tagText(press.tag) }}<template v-if="cutSeconds !== null"> ({{ fmtSeconds(cutSeconds, 2) }})</template
        ><template v-if="press.tag.note">. {{ press.tag.note }}.</template>
      </p>

      <!-- an opened chain's presses, or a field's hits: what his ▸ shows -->
      <ul v-if="press.parts.length" class="wt-press__parts" data-test-rotlist-parts>
        <li v-for="part in parts" :key="part.id" class="wt-press__part">
          <span class="wt-press__chip">
            <span v-if="part.chip" :class="['rv-chip', `rv-chip--${part.chip.kind}`, { 'rv-chip--forte': part.chip.forte }]"
              >{{ part.chip.text }}<span v-if="part.chip.suffix" class="rv-chip__suffix">{{ part.chip.suffix }}</span></span
            >
          </span>
          <span class="wt-press__partname">{{ part.name }}</span>
          <span class="wt-press__partdmg tabular-nums">{{ part.dmg === null ? "" : fmtInt(part.dmg) }}</span>
        </li>
      </ul>

      <table v-if="hits.length" class="wt-press__hits tabular-nums" data-test-rotlist-hits>
        <thead>
          <tr>
            <th scope="col">Hits</th>
            <th scope="col">Average</th>
            <th scope="col">Crit</th>
            <th scope="col">No crit</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(h, k) in hits" :key="k">
            <td>{{ h.count }} ×</td>
            <td>{{ fmtInt(h.dmg) }}</td>
            <td>{{ fmtInt(h.crit) }}</td>
            <td>{{ fmtInt(h.noCrit) }}</td>
          </tr>
        </tbody>
      </table>

      <dl v-if="stats.length" class="wt-press__facts" data-test-rotlist-stats>
        <div v-for="f in stats" :key="f.label" class="wt-press__fact">
          <dt>{{ f.label }}</dt>
          <dd class="tabular-nums">{{ f.value }}</dd>
        </div>
      </dl>
      <dl v-if="gauges.length" class="wt-press__facts wt-press__facts--gauges" data-test-rotlist-gauges>
        <div v-for="f in gauges" :key="f.label" class="wt-press__fact">
          <dt>{{ f.label }}</dt>
          <dd class="tabular-nums">{{ f.value }}</dd>
        </div>
      </dl>
    </div>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+: one line of a team's rotation on a phone (RankingsRotationList.vue), and what opens under it. The
// line is the button to press, the move's name with its cut, and the damage, over a bar drawn against the fight's
// biggest line; a tap opens his own figures for it: the hits, a chain's presses, the stats behind the damage and the
// gauges after it (his Resources and Stats columns). Reads a `RotPress` (rotationList.ts); adds no figure of its own.
import { computed } from "vue";
import { fmtCompact, fmtInt, fmtPct, fmtPctPoints, fmtSeconds } from "../display/format";
import { barOf, chipOf, groupHits, nameOf, shareOf, tagSeconds, tagText, type RotPress } from "./rotationList";

const props = defineProps<{
  press: RotPress;
  /** the fight's biggest line: what every bar is drawn against */
  maxDmg: number;
  /** the figure the heading of the rotation this line is in prints (his), for "12.3% of Loop 1" */
  sectionDmg: number;
  sectionLabel: string;
  open: boolean;
  /** just jumped to from the biggest hits: shown for a moment */
  flash?: boolean;
}>();
const emit = defineEmits<{ toggle: [id: string] }>();

const chip = computed(() => chipOf(props.press));
const name = computed(() => nameOf(props.press));
const bar = computed(() => barOf(props.press.dmg, props.maxDmg));
const share = computed(() => shareOf(props.press.dmg, props.sectionDmg));
const detailId = computed(() => `wt-press-${props.press.id.replace(/[^0-9a-z]/gi, "-")}`);
const cutSeconds = computed(() => (props.press.tag ? tagSeconds(props.press.tag) : null));

// opened only: nothing below is worked out for a closed line
const parts = computed(() => (props.open ? props.press.parts.map((p) => ({ id: p.id, chip: chipOf(p), name: nameOf(p), dmg: p.dmg })) : []));
// a chain's hits are its presses' (listed above); a single press lists its own
const hits = computed(() => (props.open && !props.press.parts.length ? groupHits(props.press.hits) : []));

interface Fact {
  label: string;
  value: string;
}
const stats = computed<Fact[]>(() => {
  if (!props.open || props.press.dmg === null) return [];
  const s = props.press.stats;
  const out: Fact[] = [];
  const pct = (label: string, v: number | null, always = false): void => {
    if (v !== null && (always || Math.abs(v) > 1e-9)) out.push({ label, value: fmtPctPoints(v, 1) });
  };
  pct("Motion value", s.mv, true);
  if (s.scaler !== null) out.push({ label: "Scaling stat", value: fmtInt(s.scaler) });
  pct("DMG bonus", s.dmgBonus, true);
  pct("Amplify", s.amp);
  pct("Crit rate", s.critRate, true);
  pct("Crit DMG", s.critDmg, true);
  pct("DEF ignore", s.defIgnore);
  pct("Enemy RES", s.enemyRes);
  pct("Vulnerability", s.vuln);
  return out;
});
const gauges = computed<Fact[]>(() => {
  if (!props.open) return [];
  const g = props.press.gauges;
  const out: Fact[] = [];
  const num = (label: string, v: number | null): void => {
    if (v !== null) out.push({ label, value: v.toLocaleString("en-US", { maximumFractionDigits: 1 }) });
  };
  num("Energy", g.energy);
  num("Concerto", g.concerto);
  num("Off-tune", g.offtune);
  for (const f of g.forte) num(f.name, f.value);
  return out;
});
</script>

<style scoped>
.wt-press {
  border-bottom: 1px solid oklch(var(--bc) / 0.09);
}
.wt-press__line {
  position: relative;
  display: grid;
  grid-template-columns: 3.5rem minmax(0, 1fr) auto;
  align-items: center;
  column-gap: 0.5rem;
  width: 100%;
  min-height: 44px;
  padding: 0.35rem 0.25rem 0.5rem;
  color: oklch(var(--bc));
  text-align: left;
  -webkit-tap-highlight-color: transparent;
}
.wt-press__line:focus-visible {
  outline: 2px solid oklch(var(--p));
  outline-offset: -2px;
  border-radius: 0.375rem;
}
@media (hover: hover) {
  .wt-press__line:hover {
    background: oklch(var(--bc) / 0.04);
  }
}
.wt-press--open > .wt-press__line {
  background: oklch(var(--bc) / 0.05);
}
.wt-press__chip {
  display: inline-flex;
  min-width: 0;
  font-size: 0.75rem;
}
.wt-press__what {
  display: flex;
  min-width: 0;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.15rem 0.4rem;
}
.wt-press__name {
  min-width: 0;
  font-size: 0.8125rem;
  font-weight: 500;
  line-height: 1.25;
  overflow-wrap: anywhere;
}
.wt-press__owner {
  font-weight: 700;
}
/* his cut tag, in his kinds' colours (index.css `.ctag-*`) over the theme's own text so each reads on all nine */
.wt-press__tag {
  flex: none;
  padding: 0 0.35rem;
  border: 1px solid color-mix(in oklab, var(--cut) 55%, transparent);
  border-radius: 0.3rem;
  background: color-mix(in oklab, var(--cut) 12%, transparent);
  color: color-mix(in oklab, var(--cut) 40%, oklch(var(--bc)));
  font-size: 0.6875rem;
  font-weight: 600;
  line-height: 1.45;
  white-space: nowrap;
  --cut: oklch(var(--in));
}
html[data-theme-style="light"] .wt-press__tag {
  color: color-mix(in oklab, var(--cut) 45%, black);
}
.wt-press__tag--swap,
.wt-press__tag--timed {
  --cut: oklch(var(--s));
}
.wt-press__tag--swapin,
.wt-press__tag--easy {
  --cut: oklch(var(--su));
}
.wt-press__tag--insta {
  --cut: oklch(var(--er));
}
.wt-press__tag--hit {
  --cut: oklch(var(--wa));
}
.wt-press__tag--field {
  --cut: oklch(var(--bc));
}
.wt-press__dmg {
  font-size: 0.875rem;
  font-weight: 650;
  line-height: 1.2;
  text-align: right;
  white-space: nowrap;
}
/* the line's damage against the fight's biggest line, in its dealer's colour */
.wt-press__bar {
  position: absolute;
  bottom: 1px;
  left: 0;
  height: 3px;
  min-width: 3px;
  border-radius: 9999px;
}
/* a pale kit colour (Lynae's yellow) as a 3 px bar on a light page: the cue cards' dot mix is 2.3 : 1 there, this
   one holds 3 : 1 against the page */
html[data-theme-style="light"] .wt-press__bar {
  background: color-mix(in oklab, var(--hue, oklch(var(--bc) / 0.4)) 60%, black);
}
/* a line nobody presses: quieter, its figure as loud as any (a response can be the fight's second biggest hit) */
.wt-press--auto .wt-press__name {
  font-weight: 400;
  color: oklch(var(--bc) / 0.78);
}
.wt-press--flash > .wt-press__line {
  animation: wt-press-flash 1.4s ease-out;
}
@keyframes wt-press-flash {
  from {
    background: oklch(var(--p) / 0.28);
  }
  to {
    background: oklch(var(--p) / 0);
  }
}
@media (prefers-reduced-motion: reduce) {
  .wt-press--flash > .wt-press__line {
    animation: none;
    background: oklch(var(--p) / 0.14);
  }
}

.wt-press__detail {
  display: grid;
  gap: 0.5rem;
  padding: 0.5rem 0.5rem 0.75rem 0.5rem;
  background: oklch(var(--bc) / 0.05);
  color: oklch(var(--bc));
  font-size: 0.75rem;
  line-height: 1.4;
}
.wt-press__sum {
  font-size: 0.8125rem;
}
.wt-press__sum b {
  font-size: 1rem;
  font-weight: 700;
}
.wt-press__meta {
  color: oklch(var(--bc) / 0.78);
}
.wt-press__parts {
  display: grid;
  gap: 0.25rem;
}
.wt-press__part {
  display: grid;
  grid-template-columns: 3.25rem minmax(0, 1fr) auto;
  align-items: center;
  column-gap: 0.5rem;
}
.wt-press__partname {
  min-width: 0;
  overflow-wrap: anywhere;
}
.wt-press__partdmg {
  font-weight: 600;
  text-align: right;
}
.wt-press__hits {
  width: 100%;
  border-collapse: collapse;
}
.wt-press__hits th {
  padding: 0 0 0.15rem;
  color: oklch(var(--bc) / 0.78);
  font-weight: 500;
  text-align: right;
}
.wt-press__hits td {
  padding: 0.1rem 0;
  text-align: right;
}
.wt-press__hits th:first-child,
.wt-press__hits td:first-child {
  text-align: left;
}
.wt-press__hits tbody tr + tr td {
  border-top: 1px solid oklch(var(--bc) / 0.08);
}
.wt-press__facts {
  display: grid;
  /* two columns where a label and its figure fit side by side (412 px at 130 % text), one below that (360 px) */
  grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr));
  gap: 0.15rem 1rem;
}
.wt-press__facts--gauges {
  padding-top: 0.5rem;
  border-top: 1px solid oklch(var(--bc) / 0.1);
}
.wt-press__fact {
  display: flex;
  min-width: 0;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.5rem;
}
.wt-press__fact dt {
  min-width: 0;
  color: oklch(var(--bc) / 0.78);
}
.wt-press__fact dd {
  flex: none;
  font-weight: 600;
}
</style>
