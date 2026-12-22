<template>
  <Nav cur-page="plus-ui" :disable-mobile-nav="true"></Nav>
  <div class="plus-page" data-test-plus-ui>
    <PlusPageHeader title="Shared page pieces" :keep-title="keep">
      <template #badge><span class="ui-chip">dev only</span></template>
      <template #nav><PageGroupTabs current="my-rankings" /></template>
      <template #actions>
        <RunStatus :state="run" verb="Scored" busy-verb="Scoring" :at="now - 4 * 60_000" :done="12" :total="26" again="Score again" @again="run = 'working'" />
        <button type="button" class="plus-btn" data-test-plus-ui-keep @click="keep = !keep">{{ keep ? "Hide title on a phone" : "Keep title on a phone" }}</button>
      </template>
      Every piece of src/sim/ui on one page, so a theme, a width or a text size can be checked against all of them at once. This intro is long on purpose: on a phone
      it is cut to two lines with a “More”, and on a wide screen it is a paragraph of at most 52rem. A page’s own intro is one or two sentences; a paragraph of method
      belongs in an info button beside the thing it explains.
    </PlusPageHeader>

    <section class="ui-block" data-test-plus-ui-block="run">
      <SectionHead title="State and progress" sub="The page header's right side: what the figures are from, and the one button that works them out again.">
        <template #actions><SegControl v-model="run" label="State" :options="RUNS" /></template>
      </SectionHead>
      <div class="ui-row">
        <RunStatus state="working" busy-verb="Scoring" :done="12" :total="26" stop="Stop" />
        <RunStatus state="fresh" verb="Checked" :at="now - 2 * 3_600_000" again="Check again" />
        <RunStatus state="changed" again="Score again" />
        <RunStatus state="failed" again="Try again" />
      </div>
      <ProgressCard title="Working out the teams you can field" :done="248" :total="472" :seconds-left="11" note="You can leave this page: the work goes on while you use the app." stop="Stop" />
      <SkelRows :rows="2" avatar />
    </section>

    <section class="ui-block" data-test-plus-ui-block="filters">
      <SectionHead title="Filters" sub="Rows of chips on a desktop; one button on a phone." />
      <FilterBar v-model:query="query" v-model:values="picked" label="Filter the buffs" placeholder="Search a buff or who brings it" :groups="GROUPS" summary="198 buffs, 96 on your account" />
    </section>

    <section class="ui-block" data-test-plus-ui-block="seg">
      <h2 class="plus-section-title">Segmented control</h2>
      <p class="plus-section-sub">A radio group: one Tab stop, the arrow keys move and choose.</p>
      <div class="ui-row">
        <SegControl v-model="figure" label="Figure" :options="FIGURES" />
        <SegControl v-model="sort" label="Sort by" :options="SORTS" />
        <span class="plus-muted">figure = {{ figure }}, sort = {{ sort }}</span>
      </div>
      <SegControl v-model="figure" label="Figure, full width" :options="FIGURES" block />
    </section>

    <section class="ui-block" data-test-plus-ui-block="buttons">
      <h2 class="plus-section-title">Buttons</h2>
      <div class="ui-row">
        <button type="button" class="plus-btn">Quiet</button>
        <button type="button" class="plus-btn plus-btn--primary">Primary</button>
        <button type="button" class="plus-btn plus-btn--ghost">Ghost</button>
        <button type="button" class="plus-btn plus-btn--danger">Delete backup</button>
        <button type="button" class="plus-btn" disabled>Disabled</button>
        <button type="button" class="plus-btn plus-btn--primary" disabled>Disabled</button>
        <button type="button" class="plus-btn plus-btn--icon" aria-label="Refresh">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-4" aria-hidden="true"><path d="M20 11a8 8 0 10-2.3 5.7M20 4v7h-7" stroke-linecap="round" stroke-linejoin="round" /></svg>
        </button>
        <a class="plus-link" href="#notices">A link in text</a>
      </div>
    </section>

    <section id="notices" class="ui-block" data-test-plus-ui-block="notices">
      <h2 class="plus-section-title">Notices</h2>
      <div class="plus-notices">
        <Notice tone="info" title="Scores are from 4 min ago" summary="Two builds changed since" collapsible actions-always>
          <p>Carlotta and Zani were edited in the calculator after the last scoring. Their rows show the saved figures until you score again.</p>
          <template #actions><button type="button" class="plus-btn">Score again</button></template>
        </Notice>
        <Notice tone="warn" title="Two buffs do not stack" summary="Sigrika and Lynae both give a Fusion DMG Amplify of the same kind, and only the larger one counts on this team" collapsible>
          <p>The smaller of the two is left out of the team's figure. The Buff finder lists which resonators give a buff of another kind.</p>
          <template #actions><button type="button" class="plus-btn">Open Buff finder</button></template>
        </Notice>
        <Notice tone="ok" title="Backup saved" summary="Today, 01:12" dismissible />
        <Notice tone="error" title="The file could not be read" summary="It is not a Wuthering Tools export">
          <p>Nothing was changed. Pick the JSON file that Settings › Backup &amp; Restore downloaded.</p>
        </Notice>
        <Notice tone="neutral" title="What's new" summary="3 changes since your last visit" dismissible />
      </div>
    </section>

    <section class="ui-block" data-test-plus-ui-block="stats">
      <h2 class="plus-section-title">Stat tiles</h2>
      <div class="plus-stats">
        <StatTile label="Characters set up" value="24" unit="of 39" sub="15 have no weapon yet" to="/my-rankings">
          <template #info><InfoPop id="gallery-set-up" label="Characters set up">A character counts as set up once they hold a weapon. Echoes are not needed for a score, only for a good one.</InfoPop></template>
        </StatTile>
        <StatTile label="Best team" :value="fmtCompact(8107358)" unit="/ rotation" sub="Carlotta · Zhezhi · Shorekeeper" />
        <StatTile label="Energy Regen short" :value="fmtPctPoints(2.1)" tone="warn" sub="1 of 3 team members" />
        <StatTile label="Change since last backup" :value="fmtSignedPct(-0.056)" tone="error" />
        <StatTile label="Echoes equipped" value="116" unit="of 267" :meter="116 / 267" />
      </div>
    </section>

    <section class="ui-block" data-test-plus-ui-block="table">
      <SectionHead title="Table" :count="ROWS.length" sub="Figures to the right, in digits of one width; a header that sorts says which way.">
        <template #info><InfoPop id="gallery-table" label="A table">The wrap scrolls sideways when the table is wider than its place; the page never does.</InfoPop></template>
      </SectionHead>
      <div class="plus-table-wrap">
        <table class="plus-table">
          <thead>
            <tr>
              <th scope="col">Team</th>
              <th scope="col">Investment</th>
              <th scope="col" class="plus-table__num" aria-sort="descending"><button type="button" class="plus-table__sort">Damage / rotation <span aria-hidden="true">↓</span></button></th>
              <th scope="col" class="plus-table__num">Loop</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in ROWS" :key="r.name" class="plus-table__go">
              <td>
                <span class="ui-team"><TeamFaces :ids="r.ids" :size="28" aria-hidden="true" />{{ r.name }}</span>
              </td>
              <td><span class="plus-tag plus-tag--primary">Yours</span> <span class="plus-tag">S6 R5</span></td>
              <td class="plus-table__num">{{ fmtInt(r.dmg) }}</td>
              <td class="plus-table__num">{{ fmtSeconds(r.loop) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="ui-row">
        <span class="plus-tag">Neutral</span><span class="plus-tag plus-tag--primary">Yours</span><span class="plus-tag plus-tag--ok">Enough</span><span class="plus-tag plus-tag--warn">Tight</span><span class="plus-tag plus-tag--error">1 short</span>
        <TeamFaces :ids="['Aemeath', 'Mornye', 'Lynae']" /><TeamFaces :ids="['Aemeath', 'Mornye', 'Lynae']" apart />
      </div>
    </section>

    <section class="ui-block" data-test-plus-ui-block="old">
      <SectionHead title="The old classes" sub="A control written with DaisyUI's classes looks like the pieces above (ui/base.css)." />
      <div class="ui-row">
        <button type="button" class="btn">btn</button><button type="button" class="btn btn-sm">btn-sm</button><button type="button" class="btn btn-xs">btn-xs</button>
        <button type="button" class="btn btn-sm btn-primary">primary</button><button type="button" class="btn btn-sm btn-ghost">ghost</button><button type="button" class="btn btn-sm btn-outline">outline</button>
        <button type="button" class="btn btn-sm btn-error btn-outline">error</button><button type="button" class="btn btn-sm" disabled>disabled</button>
        <span class="join"><button type="button" class="btn btn-sm join-item btn-primary">Board</button><button type="button" class="btn btn-sm join-item">Table</button></span>
        <span class="badge">badge</span><span class="badge badge-primary">primary</span><span class="badge badge-warning">warning</span>
        <select class="select select-bordered select-sm" aria-label="Old select"><option>select</option></select>
        <input class="input input-bordered input-sm" aria-label="Old input" placeholder="input" />
      </div>
      <div role="note" class="alert alert-warning">alert alert-warning: a notice written the old way <button type="button" class="btn btn-sm">Do it</button></div>
      <details><summary>A bare summary</summary><p>Its words.</p></details>
    </section>

    <section class="ui-block" data-test-plus-ui-block="folds">
      <SectionHead title="Folds and next steps" />
      <Fold title="How this is worked out" note="2 min read" card>
        <p>The method, the engine and what is left out: one place at the foot of a page, instead of four lines under its title.</p>
        <p>The words are in the page while it is closed, so a search in the page finds them.</p>
      </Fold>
      <Fold title="The game's wording">Damage dealt by the Resonator is Amplified by 25% for 14s.</Fold>
      <NextLinks
        :links="[
          { title: 'Re-gear a short team', text: 'From the echoes you own', to: '/build-team' },
          { title: 'See how it is played', text: 'One line per swap', to: '/rotation' },
          { title: 'Check it in the Tower', to: '/endgame' },
        ]" />
    </section>

    <section class="ui-block" data-test-plus-ui-block="info">
      <h2 class="plus-section-title">Info buttons</h2>
      <div class="ui-row">
        <span>Build score <InfoPop id="gallery-score" label="Build score">How close the echoes' substats are to the best ones for this character, as a share of a perfect build.</InfoPop></span>
        <span>
          Right-aligned
          <InfoPop id="gallery-right" label="Team Cost" align="right">
            <p>The investment tier a team is solved at: sequences and weapon refinements for the main DPS and for the supports.</p>
            <ul>
              <li>S0R1: nothing past the first copy</li>
              <li>S6R5: everything</li>
            </ul>
          </InfoPop>
        </span>
        <InfoPop id="gallery-word" label="Team Cost"><template #trigger>S2R1 · S0R1</template>The main DPS at sequence 2 with a first-copy signature weapon; supports at sequence 0.</InfoPop>
      </div>
      <div class="ui-clip plus-card">
        <span>Inside a card that clips its overflow</span>
        <InfoPop id="gallery-clipped" label="A clipped card">The panel opens over the card's edge: it is in the browser's top layer, so nothing clips it.</InfoPop>
      </div>
    </section>

    <section class="ui-block" data-test-plus-ui-block="empty">
      <h2 class="plus-section-title">Empty states</h2>
      <EmptyState title="Rank the characters and teams you have built" text="Nothing to rank yet: no character has a weapon equipped." account />
      <div class="plus-card ui-gap">
        <EmptyState title="No echo matches these filters" text="3 filters are on." compact :level="3">
          <template #actions><button type="button" class="plus-btn">Clear filters</button></template>
        </EmptyState>
      </div>
    </section>

    <section class="ui-block" data-test-plus-ui-block="numbers">
      <h2 class="plus-section-title">Numbers and times</h2>
      <table class="ui-table plus-num">
        <tbody>
          <tr v-for="row in NUMBERS" :key="row[0]">
            <th scope="row">{{ row[0] }}</th>
            <td>{{ row[1] }}</td>
          </tr>
        </tbody>
      </table>
    </section>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ — /plus-ui, every shared page piece on one page (src/sim/README.md, "The shared page pieces").
// The route exists on the dev server only (main.ts), so a theme sweep, a phone shot or a keyboard walk can check all
// of them at once. It is not in the page registry and not in a production build.
import { ref } from "vue";
import Nav from "../../components/navigation/Nav.vue";
import { fmtAgo, fmtCompact, fmtDate, fmtDateRange, fmtDuration, fmtInt, fmtPct, fmtPctPoints, fmtSeconds, fmtSignedInt, fmtSignedPct } from "../display/format";
import EmptyState from "./EmptyState.vue";
import FilterBar from "./FilterBar.vue";
import Fold from "./Fold.vue";
import InfoPop from "./InfoPop.vue";
import NextLinks from "./NextLinks.vue";
import Notice from "./Notice.vue";
import PageGroupTabs from "./PageGroupTabs.vue";
import PlusPageHeader from "./PlusPageHeader.vue";
import ProgressCard from "./ProgressCard.vue";
import RunStatus, { type RunState } from "./RunStatus.vue";
import SectionHead from "./SectionHead.vue";
import SegControl from "./SegControl.vue";
import SkelRows from "./SkelRows.vue";
import StatTile from "./StatTile.vue";
import TeamFaces from "./TeamFaces.vue";

const keep = ref(false);
const run = ref<RunState>("fresh");
const RUNS = [
  { value: "working", label: "Working" },
  { value: "fresh", label: "Fresh" },
  { value: "changed", label: "Changed" },
  { value: "failed", label: "Failed" },
] as const;
const query = ref("");
const picked = ref<Record<string, string>>({ raises: "all", from: "weapons" });
const GROUPS = [
  { id: "raises", label: "Raises", all: "all", options: [{ value: "all", label: "All" }, { value: "amp", label: "DMG Amplify", count: 61 }, { value: "crit", label: "Crit" }, { value: "atk", label: "ATK, HP, DEF" }, { value: "res", label: "Enemy RES and DEF" }] },
  { id: "from", label: "From", all: "all", options: [{ value: "all", label: "All" }, { value: "resonators", label: "Resonators" }, { value: "weapons", label: "Weapons" }, { value: "echoes", label: "Echoes" }] },
];
const ROWS = [
  { name: "Aemeath · Mornye + Lynae", ids: ["Aemeath", "Mornye", "Lynae"], dmg: 9_730_421, loop: 25.7 },
  { name: "Carlotta · Zhezhi + Shorekeeper", ids: ["Carlotta", "Zhezhi", "Shorekeeper"], dmg: 6_120_377, loop: 22.4 },
];
const figure = ref<"rot" | "dps">("rot");
const sort = ref("damage");
const FIGURES = [
  { value: "rot", label: "Per rotation" },
  { value: "dps", label: "Per second" },
] as const;
const SORTS = [
  { value: "damage", label: "Damage", count: 24 },
  { value: "score", label: "Build score", count: 24 },
  { value: "name", label: "Name" },
  { value: "new", label: "Newest", disabled: true },
];

const now = Date.now();
const NUMBERS: Array<[string, string]> = [
  ["fmtInt(8107358)", fmtInt(8107358)],
  ["fmtSignedInt(-1234)", fmtSignedInt(-1234)],
  ["fmtCompact(8107358)", fmtCompact(8107358)],
  ["fmtCompact(378412)", fmtCompact(378412)],
  ["fmtCompact(85230)", fmtCompact(85230)],
  ["fmtCompact(9876)", fmtCompact(9876)],
  ["fmtPct(0.056)", fmtPct(0.056)],
  ["fmtSignedPct(0.15)", fmtSignedPct(0.15)],
  ["fmtSignedPct(-0.056)", fmtSignedPct(-0.056)],
  ["fmtPctPoints(125.3)", fmtPctPoints(125.3)],
  ["fmtSeconds(25.34)", fmtSeconds(25.34)],
  ["fmtAgo(4 minutes)", fmtAgo(now - 4 * 60_000, now)],
  ["fmtAgo(2 hours)", fmtAgo(now - 2 * 3_600_000, now)],
  ["fmtAgo(3 days)", fmtAgo(now - 3 * 86_400_000, now)],
  ["fmtDate(a year ago)", fmtDate(now - 370 * 86_400_000, now)],
  ["fmtDuration(13 days 9 hours)", fmtDuration((13 * 24 + 9) * 3_600_000)],
  ["fmtDuration(9 hours 32 minutes)", fmtDuration((9 * 60 + 32) * 60_000)],
  ["fmtDateRange(4 weeks from now)", fmtDateRange(now, now + 28 * 86_400_000, { now })],
];
</script>

<style scoped>
.ui-block {
  margin-top: 1.75rem;
}
.ui-block > * + * {
  margin-top: 0.75rem;
}
.ui-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem 1rem;
}
.ui-chip {
  padding: 0.1rem 0.55rem;
  border-radius: 9999px;
  font-size: var(--plus-fs-micro);
  font-weight: 600;
  background: oklch(var(--bc) / 0.08);
}
.ui-clip {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  max-width: 22rem;
  overflow: hidden;
}
.ui-team {
  display: inline-flex;
  align-items: center;
  gap: 0.6rem;
  font-weight: 600;
}
.ui-gap {
  margin-top: 0.75rem;
}
.ui-table {
  width: 100%;
  max-width: 30rem;
  table-layout: fixed;
}
.ui-table th,
.ui-table td {
  overflow-wrap: anywhere;
  vertical-align: top;
}
.ui-table th {
  padding: 0.15rem 1.5rem 0.15rem 0;
  font-weight: 500;
  text-align: start;
  color: oklch(var(--bc) / 0.72);
}
.ui-table td {
  padding: 0.15rem 0;
  font-weight: 650;
}
</style>
