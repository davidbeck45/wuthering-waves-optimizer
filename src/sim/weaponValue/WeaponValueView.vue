<template>
  <Nav cur-page="weapons" :disable-mobile-nav="true"></Nav>
  <div class="plus-page wv-page" data-test-weapons>
    <PlusPageHeader title="Weapon value" intro="What the next weapon or refinement adds to each of your resonators.">
      <template #nav>
        <SegControl :model-value="prefs.tab" label="Weapon value views" :options="tabOptions" @update:model-value="setTab($event as WeaponPrefs['tab'])" />
      </template>
      <template v-if="setUpCount" #actions>
        <!-- nothing to score, nothing to call saved (gear-more-18) -->
        <RunStatus
          :state="runState"
          verb="Scored"
          :busy-verb="status.state === 'ranking' ? 'Ranking your roster:' : 'Scoring'"
          :done="status.done"
          :total="status.total"
          :at="result ? Date.parse(result.computedAt) : null"
          :again="SCORE_AGAIN"
          again-title="Score everything again from the account as saved"
          :state-attrs="{ 'data-test-weapons-source': '' }"
          :again-attrs="{ 'data-test-weapons-recompute': '' }"
          @again="refresh(true)" />
      </template>
    </PlusPageHeader>

    <section v-if="!setUpCount" data-test-weapons-empty>
      <MyRankingsEmpty
        title="Every weapon, scored on your real builds"
        text="No resonator has a weapon equipped yet. Bring your account in or build someone, and this page scores every signature and alternative on your real builds and teams." />
    </section>

    <template v-else>
      <Notice v-if="status.state === 'error'" tone="error" title="Your roster could not be scored" :summary="status.error ?? undefined" role="alert" class="mb-3" data-test-weapons-error>
        <template #actions><button type="button" class="plus-btn" @click="refresh(true)">{{ TRY_AGAIN }}</button></template>
      </Notice>
      <Notice v-if="partial" tone="warn" :title="PARTIAL_RANKING_TEXT" role="status" class="mb-3" data-test-weapons-partial />

      <!-- ===================================================================== signatures -->
      <section v-show="prefs.tab === 'signatures'" class="wv-sig" data-test-weapons-signatures>
        <div class="wv-kpis" data-test-weapons-kpis>
          <div class="wv-kpi wv-kpi--hero" tabindex="-1">
            <span class="wv-kpi__label">Adds most to your account, {{ scopeWord }}</span>
            <!-- a loss is no headline while more is still to come: "−0.1%" stood here, green, until a gain was in -->
            <span v-if="kpis.top && headlines(kpis.top.value, waiting)" class="wv-kpi__body">
              <CharacterAvatar :id="kpis.top.id" :size="32" dot title="" />
              <span class="wv-kpi__text">
                <span class="wv-kpi__value wv-up">{{ pctFine(kpis.top.value) }}</span>
                <span class="wv-kpi__sub">{{ characterShortName(kpis.top.id) }} · {{ kpis.top.label }}</span>
              </span>
              <button type="button" class="plus-btn wv-kpi__go" data-test-weapons-top-open @click="showRow(kpis.top.id)">Compare weapons</button>
            </span>
            <!-- the shape of the figure it waits for (an avatar's room, the figure, a line under it): the tile kept one
                 line until the first row was in, then grew and pushed the page down (batch 21 audit, perf-04) -->
            <span v-else-if="waiting" class="wv-kpi__body">
              <span class="wv-kpi__avatar-room" aria-hidden="true"></span>
              <span class="wv-kpi__text">
                <span class="wv-kpi__value wv-kpi__value--muted">…</span>
                <span class="wv-kpi__sub">once a resonator is scored</span>
              </span>
            </span>
            <span v-else class="wv-kpi__none" data-test-weapons-kpi-empty="top">
              <span class="wv-kpi__sub">{{ emptyText("top") }}</span>
              <button v-if="offerOwn === 'top'" type="button" class="plus-btn" data-test-weapons-kpi-own @click="showOwn">See the gain on their own</button>
            </span>
          </div>
          <div class="wv-kpi" tabindex="-1">
            <span class="wv-kpi__label">Best next refinement, {{ scopeWord }}</span>
            <span v-if="kpis.topRefine" class="wv-kpi__body">
              <CharacterAvatar :id="kpis.topRefine.id" :size="32" dot title="" />
              <span class="wv-kpi__text">
                <span class="wv-kpi__value wv-up">{{ pctFine(kpis.topRefine.value) }}</span>
                <span class="wv-kpi__sub">{{ characterShortName(kpis.topRefine.id) }} · {{ kpis.topRefine.label }}</span>
              </span>
            </span>
            <!-- the shape of the figure it waits for (an avatar's room, the figure, a line under it): the tile kept one
                 line until the first row was in, then grew and pushed the page down (batch 21 audit, perf-04) -->
            <span v-else-if="waiting" class="wv-kpi__body">
              <span class="wv-kpi__avatar-room" aria-hidden="true"></span>
              <span class="wv-kpi__text">
                <span class="wv-kpi__value wv-kpi__value--muted">…</span>
                <span class="wv-kpi__sub">once a resonator is scored</span>
              </span>
            </span>
            <span v-else class="wv-kpi__none" data-test-weapons-kpi-empty="refine">
              <span class="wv-kpi__sub">{{ emptyText("refine") }}</span>
              <button v-if="offerOwn === 'refine'" type="button" class="plus-btn" data-test-weapons-kpi-own @click="showOwn">See the gain on their own</button>
            </span>
          </div>
          <!-- while scoring: "…" until a row is in (it read "0 held · 0 at R5 · 0 not held" for seconds), then "so far" -->
          <div class="wv-kpi" data-test-weapons-kpi-signatures>
            <span class="wv-kpi__label">Signatures<template v-if="waiting && rows.length"> · so far</template></span>
            <template v-if="waiting && !rows.length">
              <span class="wv-kpi__value wv-kpi__value--muted">…</span>
              <span class="wv-kpi__sub">counted as each resonator is scored</span>
            </template>
            <template v-else>
              <span class="wv-kpi__value">{{ kpis.refining + kpis.maxed }}<span class="wv-kpi__of"> held</span></span>
              <span class="wv-kpi__sub">{{ kpis.maxed }} at R5 · {{ kpis.missing }} not held</span>
            </template>
          </div>
          <div class="wv-kpi wv-kpi--scored">
            <span class="wv-kpi__label">Resonators scored</span>
            <span v-if="waiting && !rows.length" class="wv-kpi__value wv-kpi__value--muted" data-test-weapons-kpi-scored>…<span class="wv-kpi__of"> / {{ setUpCount }}</span></span>
            <span v-else class="wv-kpi__value" data-test-weapons-kpi-scored>{{ rows.length }}<span v-if="rows.length < setUpCount" class="wv-kpi__of"> / {{ setUpCount }}</span></span>
            <span class="wv-kpi__sub">{{ status.state === "ranking" ? "ranking your roster first" : openedOnlyText(notSetUp.length) || "every resonator with a weapon" }}</span>
          </div>
        </div>

        <div class="wv-toolbar">
          <div class="wv-toolbar__inline">
            <SegControl v-model="prefs.scope" label="Measure" :options="scopeOptions" />
            <div class="wv-filters" role="group" aria-label="Show">
              <button v-for="f in FILTERS" :key="f.key" type="button" class="wv-chipbtn" :class="{ 'wv-chipbtn--on': prefs.filter === f.key }" :aria-pressed="prefs.filter === f.key" :data-test-weapons-filter="f.key" @click="prefs.filter = f.key">
                {{ f.label }}<span v-if="!waiting || rows.length" class="wv-chipbtn__n">{{ counts[f.key] }}</span>
              </button>
            </div>
            <label class="wv-select">
              <span>Sort</span>
              <select v-model="prefs.sort" class="select select-bordered select-xs" data-test-weapons-sort>
                <option v-for="o in SORTS" :key="o.key" :value="o.key">{{ o.label }}</option>
              </select>
            </label>
            <label v-if="notSetUp.length" class="wv-switch">
              <input v-model="prefs.showNotSetUp" type="checkbox" class="toggle toggle-xs toggle-primary" data-test-weapons-not-set-up />
              <span>Not set up ({{ notSetUp.length }})</span>
            </label>
          </div>
          <button type="button" class="btn btn-sm wv-toolbar__options" :aria-expanded="sheet" data-test-weapons-options @click="sheet = true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-4" aria-hidden="true"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" stroke-linecap="round" /><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" /></svg>
            {{ SCOPES.find((s) => s.key === prefs.scope)?.label }} · {{ SORTS.find((s) => s.key === prefs.sort)?.short }}
          </button>
          <div class="wv-legend" aria-label="How to read the bars">
            <span><i class="wv-lg wv-lg--bar"></i>next copy</span>
            <span><i class="wv-lg wv-lg--ladder"></i>to R5</span>
            <span v-if="prefs.scope === 'own'"><i class="wv-lg wv-lg--whisker"></i>stats only</span>
          </div>
        </div>

        <WorkStatus :busy="running" busy-text="Scoring your weapons" :done-text="status.state === 'error' ? '' : 'Finished scoring your weapons'" />
        <div v-if="running" class="wv-progress" data-test-weapons-progress>
          <span class="wv-progress__track"><span :style="{ width: `${progressPct}%` }"></span></span>
          <span class="sr-only">{{ progressText }}</span>
        </div>
        <p v-if="earlierAt" class="wv-earlier" data-test-weapons-earlier>{{ earlierText }}</p>

        <div class="wv-chart" :style="{ '--wv-cols': COLS }" data-test-weapons-chart>
          <div class="wv-chart__head" aria-hidden="true">
            <span>Resonator</span>
            <span>Signature</span>
            <span class="wv-axis">
              <span v-for="t in axisLines" :key="t" class="wv-axis__tick" :style="{ left: `${at(t, axis)}%` }">{{ t === 0 ? "0" : pctFine(t).replace(".0%", "%") }}</span>
            </span>
            <span class="text-right">Next copy</span>
            <span></span>
          </div>
          <ol class="wv-list">
            <WeaponValueBar
              v-for="b in shownBars"
              :key="b.id"
              :bar="b"
              :axis="axis"
              :scope="prefs.scope"
              :open="openId === b.id"
              :owned="ownedKeys"
              :character-data="characterMap[b.id]"
              @toggle="toggle"
              @calculator="toCalculator" />
            <li v-for="n in pending" :key="`sk-${n}`" class="wv-skeleton" aria-hidden="true" data-test-weapons-skeleton>
              <span class="skeleton wv-sk wv-sk--avatar"></span>
              <span class="skeleton wv-sk wv-sk--line"></span>
              <span class="skeleton wv-sk wv-sk--bar"></span>
            </li>
            <template v-if="prefs.showNotSetUp">
              <li v-for="id in notSetUp" :key="`ns-${id}`" class="wv-notsetup" :data-test-weapons-not-set-up-row="id">
                <CharacterAvatar :id="id" :size="32" title="" />
                <span class="wv-notsetup__name">{{ characterShortName(id) }}</span>
                <span class="wv-notsetup__text">Not set up. Equip a weapon in the calculator for a score.</span>
                <button type="button" class="plus-btn" @click="toCalculator(id)">Open</button>
              </li>
            </template>
          </ol>
          <p v-if="!running && !shownBars.length && rows.length" class="wv-none" data-test-weapons-none>Nobody matches this filter.</p>
        </div>

        <p v-if="result && (unscoredCount || result.errors.length)" class="wv-foot__warn" :title="result.errors.join('\n')" data-test-weapons-errors>
          {{ unscoredCount ? `${unscoredCount} could not be scored` : `${result.errors.length} team${result.errors.length === 1 ? "" : "s"} could not be scored` }}
        </p>
        <Fold card class="wv-help">
          <ul>
            <li><b>Own</b>: average damage per rotation on the best rotation My roster rankings found, with only the weapon changed.</li>
            <li>
              <b>Team</b>: the same on the strongest team you can field, so a support's weapon counts through the main DPS it buffs. Where you set a teammate's Team Buffs by hand, the new
              weapon's buff counts as switched on and the old one's as off.
            </li>
            <li>
              <b>A weapon not held</b> is a range: the bar has every passive at full stacks, the thin line ends at the weapon's stats alone. Team figures use full stacks. A refinement
              of <b>the weapon held</b> is one number, on your passive settings.
            </li>
            <li><b>Standard 5★</b>: the Standard Weapon Convene's ten, at R1. <b>Best 4★</b>: the best 4★ of the same type at R5; check that you own it.</li>
            <li>The figures are {{ OWN_ENGINE }}'s, not wuwa_calc's DPS, against a level 100 enemy with 20% RES. A resonator with two modes is scored in the mode the build is saved in.</li>
          </ul>
          <p v-if="result" class="wv-foot" :data-saved-result="status.savedAt ?? undefined">
            Scored {{ new Date(result.computedAt).toLocaleString() }}<span v-if="savedNote.text" :title="savedNote.title"> ({{ savedNote.text }})</span>{{ !savedNote.text && status.restored ? " (kept for this tab)" : "" }} ·
            {{ result.rows.length }} resonators · guides on
            <a href="https://www.prydwen.gg/wuthering-waves/characters" target="_blank" rel="noopener noreferrer" class="plus-link">Prydwen</a>
          </p>
        </Fold>
        </section>

      <!-- ===================================================================== selector -->
      <SelectorChooser
        v-if="prefs.tab === 'selector'"
        v-model:pool="prefs.pool"
        :value="result"
        :ranking="ranking"
        :fingerprint="fingerprint"
        :running="running"
        :owned="ownedKeys" />
    </template>

    <Teleport to="body">
      <div v-if="sheet" class="wv-sheet" data-test-weapons-sheet>
        <div class="wv-sheet__backdrop" @click="sheet = false"></div>
        <div ref="sheetPanel" class="wv-sheet__panel" role="dialog" aria-modal="true" aria-label="Weapon value options">
          <div class="wv-sheet__grip" aria-hidden="true"></div>
          <div class="wv-sheet__head">
            <span>Options</span>
            <button type="button" class="btn btn-ghost btn-sm btn-square" aria-label="Close" data-test-weapons-sheet-close @click="sheet = false">✕</button>
          </div>
          <div class="wv-sheet__group">
            <div class="wv-sheet__label">Measure</div>
            <div class="wv-sheet__seg">
              <button v-for="s in SCOPES" :key="s.key" type="button" class="btn btn-sm" :class="prefs.scope === s.key ? 'btn-primary' : 'btn-ghost'" :aria-pressed="prefs.scope === s.key" :data-test-weapons-sheet-scope="s.key" @click="prefs.scope = s.key">{{ s.label }}</button>
            </div>
            <p class="wv-sheet__hint">{{ SCOPES.find((s) => s.key === prefs.scope)?.title }}</p>
          </div>
          <div class="wv-sheet__group">
            <div class="wv-sheet__label">Sort by</div>
            <div class="wv-sheet__seg">
              <button v-for="o in SORTS" :key="o.key" type="button" class="btn btn-sm" :class="prefs.sort === o.key ? 'btn-primary' : 'btn-ghost'" :aria-pressed="prefs.sort === o.key" :data-test-weapons-sheet-sort="o.key" @click="prefs.sort = o.key">{{ o.label }}</button>
            </div>
          </div>
          <div class="wv-sheet__group">
            <div class="wv-sheet__label">Show</div>
            <div class="wv-sheet__seg">
              <button v-for="f in FILTERS" :key="f.key" type="button" class="btn btn-sm" :class="prefs.filter === f.key ? 'btn-primary' : 'btn-ghost'" :aria-pressed="prefs.filter === f.key" :data-test-weapons-sheet-filter="f.key" @click="prefs.filter = f.key">{{ f.label }} ({{ counts[f.key] }})</button>
            </div>
          </div>
          <label v-if="notSetUp.length" class="wv-sheet__row">
            <span>Resonators without a weapon<span class="wv-sheet__hint">listed greyed, not scored</span></span>
            <input v-model="prefs.showNotSetUp" type="checkbox" class="toggle toggle-primary" />
          </label>
          <button type="button" class="btn btn-block btn-sm mt-2" @click="sheet = false">Done</button>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ — /weapons, "Weapon value": for every set-up character, what their signature's next copy (and every
// refinement after it), the standard 5★ weapons and the best 4★ are worth on their own build and on their strongest
// fieldable team (weaponValue.ts, this app's engine), as one sortable bar chart; and the selector chooser
// (SelectorChooser.vue: which standard 5★ / Moonlit Path pick helps this account most). Data: useWeaponValueData.ts;
// view model: weaponValueView.ts. `?focus=<id>` opens that character's row once scored (the /my-rankings link).
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import Nav from "../../components/navigation/Nav.vue";
import Fold from "../ui/Fold.vue";
import Notice from "../ui/Notice.vue";
import PlusPageHeader from "../ui/PlusPageHeader.vue";
import RunStatus, { type RunState } from "../ui/RunStatus.vue";
import SegControl from "../ui/SegControl.vue";
import { useDocumentTitle } from "../../composables/useDocumentTitle";
import CharacterAvatar from "../display/CharacterAvatar.vue";
import { characterShortName } from "../display/names";
import WorkStatus from "../display/WorkStatus.vue";
import { openedOnlyText } from "../account/accountState";
import MyRankingsEmpty from "../myRankings/MyRankingsEmpty.vue";
import { PARTIAL_RANKING_TEXT } from "../myRankings/rankingCache";
import WeaponValueBar from "./WeaponValueBar.vue";
import { useWeaponValueData } from "./useWeaponValueData";
import { fmtEarlier } from "../display/format";
import { OWN_ENGINE, SCORE_AGAIN, TRY_AGAIN } from "../display/terms";
import { lazyPanel } from "../perf/lazyPanel";
import { useSavedNote } from "../persist/useSavedNote";
import { onAccountAdopted } from "../storage/crossTabSync";
import { sameKit } from "../rankings/rileyNames";
import { PREFS_KEY, at, axisOf, axisTicks, barModel, emptyKpi, filterCounts, headlines, kpisOf, listBars, pctFine, readPrefs, unscored, type FilterKey, type Scope, type SortKey, type WeaponPrefs } from "./weaponValueView";
import { scrollBehavior } from "../a11y/shellA11y"; // smooth unless the system asks for less motion
import { useModalSheet } from "../a11y/modalSheet";
import { installSheetBackGuard } from "../shell/askBackGuard";

// the selector tab carries the wuwa_calc client (a worker on first use): its own chunk, loaded when the tab opens
const SelectorChooser = lazyPanel(() => import("./SelectorChooser.vue"));

useDocumentTitle(
  "Weapon value — Wuthering Waves Calculator & Optimizer",
  "Is that signature worth it? Every Wuthering Waves signature, refinement, standard 5★ and 4★ weapon scored on your own builds and teams, plus which selector pick helps your account most.",
);

const TABS = [
  { key: "signatures" as const, label: "Signatures" },
  { key: "selector" as const, label: "Selector" },
];
const SCOPES: Array<{ key: Scope; label: string; title: string }> = [
  { key: "team", label: "Team", title: "Gain on the resonator's strongest team you can field: a support's weapon counts through the main DPS it buffs" },
  { key: "own", label: "Own", title: "Gain on the resonator's own best rotation" },
];
const SORTS: Array<{ key: SortKey; label: string; short: string }> = [
  { key: "signature", label: "Next copy", short: "next copy" },
  { key: "r5", label: "Gain at R5", short: "R5" },
  { key: "damage", label: "Damage", short: "damage" },
  { key: "name", label: "Name", short: "name" },
];
const FILTERS: Array<{ key: FilterKey; label: string }> = [
  { key: "all", label: "All" },
  { key: "swap", label: "Not held" },
  { key: "held", label: "Refining" },
  { key: "done", label: "Maxed / none" },
];
const tabOptions = TABS.map((t) => ({ value: t.key, label: t.label, attrs: { "data-test-weapons-tab": t.key } }));
const scopeOptions = SCOPES.map((s) => ({ value: s.key, label: s.label, title: s.title, attrs: { "data-test-weapons-scope": s.key } }));
const COLS = "minmax(11rem, 15rem) minmax(9rem, 13rem) minmax(0, 1fr) 6.5rem 1rem";

const route = useRoute();
const router = useRouter();
const data = useWeaponValueData();
const { characters, setUpCount, ownedKeys, ranking, result, rows, pending, earlierAt, status, fingerprint, refresh } = data;
// Wuthering Tools+ saved results: weapon values read back from this browser say when they were saved
const savedNote = useSavedNote(() => status.value.savedAt, SCORE_AGAIN);

// ---- preferences (per browser)
const prefs = reactive<WeaponPrefs>(readStored());
function readStored(): WeaponPrefs {
  try {
    return readPrefs(localStorage.getItem(PREFS_KEY));
  } catch {
    return readPrefs(null);
  }
}
if (route.query.tab === "selector" || route.query.tab === "signatures") prefs.tab = route.query.tab;
watch(
  prefs,
  () => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      /* storage unavailable: the choice lasts this visit */
    }
  },
  { deep: true },
);
function setTab(tab: WeaponPrefs["tab"]): void {
  prefs.tab = tab;
  void router.replace({ query: { ...route.query, tab: tab === "signatures" ? undefined : tab } });
}

// ---- view model
const bars = computed(() => rows.value.map((r) => barModel(r, prefs.scope)));
const counts = computed(() => filterCounts(bars.value));
// while a run goes on a new row takes the place of the first placeholder and nothing else moves; the list is sorted once,
// when the run is over (perf-13)
const shownBars = computed(() => listBars(bars.value, prefs.filter, prefs.sort, status.value.state === "scoring" && !earlierAt.value));
const axis = computed(() => axisOf(shownBars.value));
const axisLines = computed(() => axisTicks(axis.value));
const kpis = computed(() => kpisOf(bars.value));
const notSetUp = computed(() => result.value?.notSetUp ?? Object.keys(characters.value ?? {}).filter((id) => !ownedKeys.value.includes(id)));
const characterMap = computed<Record<string, Record<string, any>>>(() => characters.value ?? {});
/** a tile without a figure says why, and the first that has none for want of a team leads to the other measure */
const empty = computed(() => ({ top: emptyKpi(kpis.value, "top"), refine: emptyKpi(kpis.value, "refine") }));
const EMPTY_KPI = { "all-held": "No signature left to get", nothing: "Nothing left to add" };
const emptyText = (tile: "top" | "refine"): string => {
  const why = empty.value[tile];
  return why === "no-figure" ? (prefs.scope === "team" ? "No team figure yet" : "No figure yet") : EMPTY_KPI[why];
};
const offerOwn = computed(() => (prefs.scope !== "team" ? null : !kpis.value.top && empty.value.top === "no-figure" ? "top" : !kpis.value.topRefine && empty.value.refine === "no-figure" ? "refine" : null));
/** the button goes with the press: focus stays on its tile, where the figure comes, and does not fall back to the page's top */
function showOwn(e: MouseEvent): void {
  (e.currentTarget as HTMLElement).closest<HTMLElement>(".wv-kpi")?.focus({ preventScroll: true });
  prefs.scope = "own";
}
const scopeWord = computed(() => (prefs.scope === "team" ? "in their team" : "on their own"));
const unscoredCount = computed(() => unscored(result.value));

const running = computed(() => status.value.state === "ranking" || status.value.state === "scoring");
const busy = running;
/** scoring, or about to: set-up characters and no result yet (the first second, before a run or a saved result is
 *  found). The tiles wait with "…" instead of reading "0 held · 0 at R5" */
const waiting = computed(() => !earlierAt.value && (running.value || (status.value.state === "idle" && setUpCount.value > 0 && !result.value)));
const earlierText = computed(() => {
  const age = fmtEarlier(earlierAt.value);
  // after a failure nothing is on its way: the line promised new values that nobody was working out
  return `Your last values${age === "updating" ? "" : `, ${age}`}${running.value ? ", until the new ones are ready" : ""}.`;
});
const partial = computed(() => !busy.value && (!!ranking.value?.incomplete || !!status.value.partial));
const progressPct = computed(() => {
  const s = status.value;
  if (!s.total) return 4;
  // ranking is the first ~third of the work on a cold visit
  return s.state === "ranking" ? (s.done / s.total) * 33 : 33 + (s.done / s.total) * 67;
});
const progressText = computed(() => {
  const s = status.value;
  return s.state === "ranking" ? `Ranking your roster · ${s.done} / ${s.total || "…"}` : `Scoring ${s.label} · ${s.done} / ${s.total}`;
});
const runState = computed<RunState>(() => (waiting.value || running.value ? "working" : status.value.state === "error" ? "failed" : result.value ? "fresh" : "idle"));

// ---- rows
const openId = ref<string | null>(null);
function toggle(id: string): void {
  openId.value = openId.value === id ? null : id;
}
/** open a resonator's row and bring it on screen (the answer tile's button) */
function showRow(id: string): void {
  prefs.filter = "all";
  openId.value = id;
  setTimeout(() => {
    const el = document.querySelector(`[data-test-weapons-row="${CSS.escape(id)}"]`);
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 96, behavior: scrollBehavior() });
  }, 60);
}
function toCalculator(id: string): void {
  data.setActiveCharacter(id);
  void router.push("/");
}
// ?focus=<id>: open and scroll to that row once it is scored (from /my-rankings' row tabs, the palette's "Weapon value:
// <name>" — run on /weapons itself that only changes the query, so it is read from the route, once per id)
let focused: string | null = null;
watch(
  [() => (typeof route.query.focus === "string" ? route.query.focus : null), () => rows.value.find((r) => r.id === route.query.focus) ?? rows.value.find((r) => sameKit(r.id, String(route.query.focus)))],
  ([focus, row]) => {
    if (!focus || focused === focus || !row) return;
    focused = focus;
    prefs.tab = "signatures";
    showRow(row.id);
  },
  { immediate: true },
);

// ---- the phone options sheet: modal for the keyboard too — focus moves in, Tab stays inside, Escape closes, focus goes
// back to the Options button (it was aria-modal with focus left behind it: batch 21 audit, gear-more-07)
const sheet = ref(false);
const sheetPanel = ref<HTMLElement | null>(null);
useModalSheet(sheetPanel, sheet, () => (sheet.value = false));
// Back closes it and stays, as on My roster rankings (it left the page)
if (router) onBeforeUnmount(installSheetBackGuard(router, { sheetOpen: () => sheet.value, close: () => (sheet.value = false) }));

onAccountAdopted(() => void refresh());
onMounted(() => {
  // a remembered Selector tab shows in the URL, so a shared link opens what is on screen
  if (prefs.tab === "selector" && route.query.tab !== "selector") void router.replace({ query: { ...route.query, tab: "selector" } });
  void refresh();
});
</script>

<style scoped>
/* ---- KPI tiles */
.wv-kpis {
  display: grid;
  grid-template-columns: 2fr repeat(3, minmax(0, 1fr));
  gap: 0.75rem;
  margin-bottom: 1rem;
}
.wv-kpi {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  min-width: 0;
  padding: 0.75rem 0.9rem;
  border-radius: 0.8rem;
  background: oklch(var(--b2));
  box-shadow: inset 0 0 0 1px oklch(var(--bc) / 0.07);
}
.wv-kpi--hero {
  background: linear-gradient(135deg, oklch(var(--su) / 0.12), oklch(var(--b2)) 70%);
}
.wv-kpi__label {
  font-size: var(--plus-fs-small, 0.8rem);
  font-weight: 600;
  color: oklch(var(--bc) / 0.72);
}
.wv-kpi__body {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  min-width: 0;
}
.wv-kpi__go {
  margin-left: auto;
}
.wv-kpi__none {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem 0.75rem;
}
.wv-kpi__avatar-room {
  flex: none;
  width: 32px;
  height: 32px;
}
.wv-kpi__text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.wv-kpi__value {
  font-size: 1.35rem;
  font-weight: 750;
  line-height: 1.15;
  font-variant-numeric: tabular-nums;
}
.wv-kpi__value--muted {
  color: oklch(var(--bc) / 0.4);
}
.wv-kpi__of {
  font-size: 0.8rem;
  font-weight: 600;
  color: oklch(var(--bc) / 0.5);
}
.wv-kpi__sub {
  font-size: 0.72rem;
  color: oklch(var(--bc) / 0.6);
  overflow: hidden; /* a phone's two lines */
}
.wv-up {
  color: oklch(var(--su));
}
:root[data-theme-style="light"] .wv-up {
  color: var(--wt-text-su);
}

/* ---- toolbar */
.wv-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem 1rem;
  margin-bottom: 0.6rem;
}
.wv-toolbar__inline {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 0.9rem;
}
.wv-toolbar__options {
  display: none;
}
.wv-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
}
.wv-chipbtn {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.2rem 0.6rem;
  border-radius: 9999px;
  font-size: 0.75rem;
  font-weight: 600;
  color: oklch(var(--bc) / 0.7);
  box-shadow: inset 0 0 0 1px oklch(var(--bc) / 0.12);
}
.wv-chipbtn:hover {
  box-shadow: inset 0 0 0 1px oklch(var(--bc) / 0.3);
}
.wv-chipbtn--on {
  color: oklch(var(--pc));
  background: oklch(var(--p));
  box-shadow: none;
}
/* the count in the chip's own colour: an extra 0.7 opacity read under AA on all nine themes (batch 21 audit, gear-more-08) */
.wv-chipbtn__n {
  font-size: var(--plus-fs-micro, 0.72rem);
  font-variant-numeric: tabular-nums;
}
.wv-select,
.wv-switch {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.78rem;
  color: oklch(var(--bc) / 0.7);
  white-space: nowrap;
}
.wv-switch {
  cursor: pointer;
}
.wv-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  font-size: var(--plus-fs-micro, 0.72rem);
  color: oklch(var(--bc) / 0.55);
}
.wv-legend > span {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
}
.wv-lg {
  display: inline-block;
  width: 1.1rem;
  height: 0.55rem;
  border-radius: 0.15rem;
}
.wv-lg--bar {
  background: oklch(var(--su));
}
.wv-lg--ladder {
  background: repeating-linear-gradient(135deg, oklch(var(--su) / 0.3) 0 3px, oklch(var(--su) / 0.12) 3px 6px);
  box-shadow: inset 0 0 0 1px oklch(var(--su) / 0.35);
}
.wv-lg--whisker {
  height: 2px;
  border-radius: 0;
  background: oklch(var(--bc) / 0.6);
  box-shadow: -1px 0 0 1px oklch(var(--bc) / 0.6);
}

/* ---- progress */
/* a line along the chart's top edge: it takes no height, so nothing moves when a run starts or ends (perf-13); the
   header's status has the count in words */
.wv-earlier {
  margin: 0.35rem 0;
  font-size: var(--plus-fs-small);
  color: oklch(var(--bc) / 0.72);
}
.wv-progress {
  position: relative;
  z-index: 1;
  height: 0;
}
.wv-progress__track {
  position: absolute;
  inset: 0 0.75rem auto;
  height: 0.2rem;
  border-radius: 9999px;
  background: oklch(var(--bc) / 0.1);
  overflow: hidden;
}
.wv-progress__track > span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: oklch(var(--in));
  transition: width 0.25s;
}

/* ---- the chart */
.wv-chart {
  container: wv-chart / inline-size; /* in rem: a media query does not see the text size */
  padding: 0.35rem;
  border-radius: 0.9rem;
  background: oklch(var(--b1));
  box-shadow: inset 0 0 0 1px oklch(var(--bc) / 0.09);
}
.wv-chart__head {
  display: grid;
  grid-template-columns: var(--wv-cols);
  align-items: end;
  gap: 0.75rem;
  padding: 0.5rem 0.75rem 0.4rem;
  font-size: var(--plus-fs-small, 0.8rem);
  font-weight: 600;
  color: oklch(var(--bc) / 0.72);
  border-bottom: 1px solid oklch(var(--bc) / 0.08);
}
.wv-axis {
  position: relative;
  height: 1rem;
}
.wv-axis__tick {
  position: absolute;
  bottom: 0;
  transform: translateX(-50%);
  font-size: var(--plus-fs-micro, 0.72rem);
  font-weight: 600;
  letter-spacing: 0;
  text-transform: none;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.wv-list {
  display: flex;
  flex-direction: column;
}
/* as tall as the closed row that takes its place, so the list does not move under it (perf-13) */
.wv-skeleton {
  display: grid;
  min-height: 3.7rem;
  grid-template-columns: 2.5rem minmax(0, 14rem) minmax(0, 1fr);
  align-items: center;
  gap: 0.75rem;
  padding: 0.65rem 0.75rem;
  border-top: 1px solid oklch(var(--bc) / 0.07);
}
.wv-sk {
  display: block;
  border-radius: 0.4rem;
}
.wv-sk--avatar {
  width: 2.5rem;
  height: 2.5rem;
  border-radius: 9999px;
}
.wv-sk--line {
  height: 0.9rem;
}
.wv-sk--bar {
  height: 0.8rem;
  width: 60%;
}
.wv-notsetup {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.5rem 0.75rem;
  border-top: 1px solid oklch(var(--bc) / 0.07);
  opacity: 0.6;
}
.wv-notsetup__name {
  font-weight: 600;
  font-size: 0.85rem;
  min-width: 8rem;
}
.wv-notsetup__text {
  flex: 1 1 auto;
  min-width: 0;
  font-size: 0.75rem;
  color: oklch(var(--bc) / 0.65);
}
.wv-none {
  padding: 1.5rem;
  text-align: center;
  font-size: 0.85rem;
  color: oklch(var(--bc) / 0.55);
}
.wv-help {
  margin-top: 1rem;
}
.wv-help ul {
  max-width: 80ch;
  margin-left: 1.1rem;
  font-size: var(--plus-fs-small, 0.8rem);
  line-height: 1.5;
  list-style: disc;
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
}
.wv-foot {
  margin-top: 0.75rem;
  font-size: var(--plus-fs-small, 0.8rem);
  color: oklch(var(--bc) / 0.7);
}
.wv-foot__warn {
  margin-top: 0.75rem;
  font-size: var(--plus-fs-small, 0.8rem);
  color: oklch(var(--wa));
  cursor: help;
}
:root[data-theme-style="light"] .wv-foot__warn {
  color: color-mix(in oklab, oklch(var(--wa)) 55%, black);
}

/* ---- phone sheet (teleported: not scoped to .wv-page) */
.wv-sheet {
  position: fixed;
  inset: 0;
  z-index: 1000;
  /* a finger on the dim does not scroll the page behind the sheet (batch 21 check) */
  touch-action: none;
}
.wv-sheet__backdrop {
  position: absolute;
  inset: 0;
  background: rgb(0 0 0 / 0.45);
}
.wv-sheet__panel {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  max-height: 85dvh;
  overflow-y: auto;
  /* the panel scrolls itself when it is taller than the screen; its swipe never runs on into the page */
  touch-action: pan-y;
  overscroll-behavior: contain;
  padding: 0.5rem 1rem calc(1rem + env(safe-area-inset-bottom));
  border-radius: 1.1rem 1.1rem 0 0;
  background: oklch(var(--b2));
  color: oklch(var(--bc));
  box-shadow: 0 -12px 40px -10px rgb(0 0 0 / 0.5);
}
.wv-sheet__grip {
  width: 2.5rem;
  height: 0.25rem;
  margin: 0.15rem auto 0.4rem;
  border-radius: 9999px;
  background: oklch(var(--bc) / 0.2);
}
.wv-sheet__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-weight: 700;
  margin-bottom: 0.25rem;
}
.wv-sheet__group {
  padding: 0.5rem 0 0.6rem;
}
.wv-sheet__label {
  font-size: var(--plus-fs-small, 0.8rem);
  font-weight: 600;
  color: oklch(var(--bc) / 0.72);
  margin-bottom: 0.4rem;
}
.wv-sheet__seg {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}
.wv-sheet__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.7rem 0;
  border-top: 1px solid oklch(var(--bc) / 0.08);
  font-size: 0.9rem;
}
.wv-sheet__row > span:first-child {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.wv-sheet__hint {
  display: block;
  margin-top: 0.3rem;
  font-size: 0.75rem;
  color: oklch(var(--bc) / 0.55);
}

/* a narrow chart: the bars sit on a row of their own (WeaponValueBar.vue), so the axis labels do too */
@media (min-width: 768px) {
  @container wv-chart (width < 52.5rem) {
    .wv-chart__head {
      grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr) 6.5rem 1rem;
      grid-template-areas:
        "who target value chev"
        "axis axis axis axis";
      row-gap: 0.3rem;
    }
    .wv-chart__head > :nth-child(1) {
      grid-area: who;
    }
    .wv-chart__head > :nth-child(2) {
      grid-area: target;
    }
    .wv-chart__head > .wv-axis {
      grid-area: axis;
    }
    .wv-chart__head > :nth-child(4) {
      grid-area: value;
    }
    .wv-chart__head > :nth-child(5) {
      grid-area: chev;
    }
  }
}
@media (max-width: 1100px) {
  .wv-kpis {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .wv-kpi--hero {
    grid-column: 1 / -1;
  }
}
@media (max-width: 767px) {
  .wv-kpi__go,
  .wv-kpi--scored {
    display: none;
  }
  .wv-kpis {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.5rem;
    margin-bottom: 0.75rem;
  }
  .wv-kpi {
    padding: 0.6rem 0.7rem;
  }
  .wv-kpi__value {
    font-size: 1.15rem;
  }
  .wv-kpi__sub {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
  }
  .wv-kpi__body {
    align-items: flex-start;
  }
  .wv-toolbar__inline {
    display: none;
  }
  .wv-toolbar__options {
    display: inline-flex;
  }
  .wv-chart {
    padding: 0.15rem;
  }
  .wv-chart__head {
    display: none;
  }
  .wv-skeleton {
    min-height: 9.7rem;
  }
  .wv-notsetup__text {
    display: none;
  }
}
/* the narrowest phones keep the 2 × 2 grid (one tile a row stacked ~470 px before the first bar); the tiles drop
   their portrait, the line under the figure names the character */
@media (max-width: 380px) {
  .wv-kpi__body :deep(.wt-avatar) {
    display: none;
  }
  .wv-kpi {
    padding: 0.55rem 0.6rem;
  }
}
</style>
