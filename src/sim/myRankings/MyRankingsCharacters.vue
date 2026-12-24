<template>
  <div class="plus-table-wrap mr-wrap">
    <table class="plus-table table--cards mr-chars" data-test-my-rankings-characters>
      <colgroup>
        <col class="mr-col-rank" />
        <col class="mr-col-who" />
        <col class="mr-col-weapon" />
        <col class="mr-col-best" />
        <col class="mr-col-grade" />
        <col class="mr-col-dmg" />
        <col v-if="investment" class="mr-col-up" />
        <col class="mr-col-chev" />
      </colgroup>
      <thead>
        <tr>
          <th scope="col" class="mr-center"><span aria-hidden="true">#</span><span class="sr-only">Rank</span></th>
          <th scope="col" :aria-sort="ariaSort('name')">
            <button type="button" class="plus-table__sort" data-test-my-rankings-sort="name" @click="setSort('name')">Resonator <span aria-hidden="true">{{ arrow("name") }}</span></button>
          </th>
          <th scope="col">Weapon</th>
          <th scope="col">Best rotation</th>
          <th scope="col">Build</th>
          <th scope="col" class="plus-table__num" :aria-sort="ariaSort('damage')">
            <button type="button" class="plus-table__sort" data-test-my-rankings-sort="damage" @click="setSort('damage')">{{ DMG_ROT_HEAD }} <span aria-hidden="true">{{ arrow("damage") }}</span></button>
          </th>
          <th v-if="investment" scope="col" class="plus-table__num" :aria-sort="ariaSort('upgrade')">
            <button type="button" class="plus-table__sort" data-test-my-rankings-sort="upgrade" @click="setSort('upgrade')">Next upgrade <span aria-hidden="true">{{ arrow("upgrade") }}</span></button>
          </th>
          <th scope="col"><span class="sr-only">Details</span></th>
        </tr>
      </thead>
      <tbody>
        <template v-for="c in sorted" :key="c.id">
          <tr class="mr-row plus-table__go" :class="{ 'mr-row--open': !!open[c.id] }" :data-test-my-rankings-row="c.id" @click="onRowClick($event, c)">
            <td class="cell--rank mr-center">
              <span class="mr-rank plus-num" :class="{ 'mr-rank--top': damageRank(c) <= 3 }">{{ damageRank(c) }}</span>
            </td>
            <td class="cell--who">
              <div class="mr-who">
                <CharacterAvatar :id="c.id" :size="38" dot />
                <div class="min-w-0">
                  <div class="mr-who__name"><span class="max-md:hidden">{{ c.name }}</span><span class="md:hidden">{{ characterShortName(c.id) || c.name }}</span></div>
                  <div class="mr-who__tags">
                    <span class="plus-tag">S{{ c.sequence }} R{{ c.refinement }}</span>
                    <EnergyCharacterFloor :character-id="c.id" inline />
                    <!-- two buffs on that the game does not allow together, counted twice: this row's figure is too high (the notice is in the row's details) -->
                    <span v-if="readsHigh.has(c.id)" class="plus-tag plus-tag--warn mr-pill mr-pill--warn" :data-test-my-rankings-reads-high="c.id">
                      <span aria-hidden="true">!</span> Reads too high<span class="sr-only">: {{ readsHigh.get(c.id) }}</span>
                    </span>
                  </div>
                </div>
              </div>
            </td>
            <td class="cell--weapon" data-label="Weapon">
              <div class="mr-weapon">
                <WeaponIcon :weapon-key="c.weapon" :size="28" />
                <span class="mr-weapon__name">{{ weaponDisplayName(c.weapon) || "—" }}</span>
              </div>
            </td>
            <td class="cell--best">
              <RotationLine v-if="c.best" :name="c.best.name" :source="c.best.source" :owned="owned" hide-main />
              <span v-else class="plus-muted">No rotation with actions</span>
            </td>
            <td class="cell--grade">
              <template v-if="grades?.get(c.id)"><b>{{ grades.get(c.id)!.grade }}</b> <span class="plus-muted plus-num">{{ gradePct(c.id) }}</span></template>
              <span v-else class="plus-muted">No echoes</span>
            </td>
            <td class="cell--dmg plus-table__num">
              <span class="mr-dmg__value" data-test-my-rankings-damage>{{ c.best ? fmtInt(c.best.avgDamage) : "—" }}</span>
              <span class="plus-meter mr-bar" aria-hidden="true"><span class="plus-meter__fill" :style="{ width: barWidth(c) }"></span></span>
            </td>
            <td v-if="investment" class="cell--upgrade plus-table__num" :data-test-my-rankings-upgrade="c.id">
              <template v-if="upgrades.get(c.id)?.best">
                <span class="mr-up__what"><span v-if="upgrades.get(c.id)!.best!.kind === 'refine'" class="max-md:hidden">Weapon </span>{{ upgrades.get(c.id)!.best!.label }}</span> <b :class="gainClass(upgrades.get(c.id)!.best!.gain)">{{ fmtSignedPct(upgrades.get(c.id)!.best!.gain) }}</b>
              </template>
              <span v-else-if="upgrades.get(c.id)?.maxed" class="plus-muted" data-test-my-rankings-maxed>Maxed</span>
              <span v-else class="plus-muted">—</span>
            </td>
            <td class="cell--chev">
              <button
                type="button"
                class="mr-chev"
                :aria-expanded="!!open[c.id]"
                :aria-label="`${open[c.id] ? 'Hide' : 'Show'} details for ${c.name}`"
                :data-test-my-rankings-expand="c.id"
                @click.stop="toggle(c)">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-4" aria-hidden="true"><path d="M6 9l6 6 6-6" stroke-linecap="round" stroke-linejoin="round" /></svg>
              </button>
            </td>
          </tr>
          <tr v-if="open[c.id]" class="row--panel" :data-test-my-rankings-details="c.id">
            <td :colspan="colspan" class="cell--panel">
              <div class="mr-panel">
                <!-- two buffs on that the game does not allow together: the figures three ways, and the way to fix it (src/sim/buffConflicts/) -->
                <BuffConflictNotices :character-id="c.id" :level="3" @changed="emit('changed')" />
                <MyRankingsNext :rank="c" :teams="teams" :grade="grades?.get(c.id) ?? null" :kit-path="kitTo(c.id)" />
                <dl class="mr-facts">
                  <div>
                    <dt>Weapon</dt>
                    <dd>{{ weaponDisplayName(c.weapon) || "None" }}, R{{ c.refinement }}</dd>
                  </div>
                  <div v-if="c.best">
                    <dt>Best rotation</dt>
                    <dd><RotationLine :name="c.best.name" :source="c.best.source" :owned="owned" hide-main detail /></dd>
                  </div>
                </dl>
                <div class="mr-panel__bar">
                  <SegControl :model-value="open[c.id]!" :label="`Details of ${c.name}`" :options="tabsOf(c)" @update:model-value="select(c, $event)" />
                  <nav class="mr-links" :aria-label="`${c.name} on other pages`">
                    <RouterLink :to="{ path: '/rankings', hash: rankingsMineHash([c.id]) }" class="plus-link" :data-test-my-rankings-mine-link="c.id">Team rankings</RouterLink>
                    <RouterLink :to="{ path: '/weapons', query: { focus: c.id } }" class="plus-link" :data-test-my-rankings-weapons-link="c.id">Weapon value</RouterLink>
                    <RouterLink v-if="kitTo(c.id)" :to="kitTo(c.id)!" class="plus-link" :data-test-my-rankings-kit-link="c.id">Kit brief</RouterLink>
                  </nav>
                </div>
                <div class="mr-panel__body">
                  <MyRankingsWhatIf v-if="open[c.id] === 'whatif'" :rank="c" />
                  <MyRankingsSubstats v-else-if="open[c.id] === 'substats'" :rank="c" />
                  <MyRankingsRotations v-else :rank="c" :owned="owned" />
                </div>
                <div class="mr-panel__actions" :data-test-my-rankings-actions="c.id">
                  <WhyNumberButton v-if="c.best" :character-id="c.id" :rotation-name="c.best.name" size="sm" />
                  <ShareButton :source="{ kind: 'build', charId: c.id }" label="Share build" />
                  <ExplainButton
                    :request="() => explainCharacterRank(c, { rank: damageRank(c), of: ranks.length, upgrade: upgrades.get(c.id) })"
                    :what="`${c.name}'s ranking`"
                    :test-id="`my-rankings:${c.id}`"
                    label="Explain" />
                </div>
              </div>
            </td>
          </tr>
        </template>
        <!-- still to rank, in the order they are ranked: a row that lands leaves its place here, so the ones below stay where they are -->
        <tr v-for="w in waiting" :key="`waiting-${w.id}`" class="mr-row" data-test-my-rankings-skeleton>
          <td class="cell--rank mr-center"><span class="mr-rank plus-muted" aria-hidden="true">·</span></td>
          <td class="cell--who">
            <div class="mr-who">
              <CharacterAvatar :id="w.id" :size="38" dot />
              <div class="min-w-0">
                <div class="mr-who__name"><span class="max-md:hidden">{{ w.name }}</span><span class="md:hidden">{{ characterShortName(w.id) || w.name }}</span></div>
                <div class="mr-who__tags">
                  <span class="plus-tag">S{{ w.sequence }} R{{ w.refinement }}</span>
                </div>
              </div>
            </div>
          </td>
          <td class="cell--weapon">
            <div class="mr-weapon">
              <WeaponIcon :weapon-key="w.weapon" :size="28" />
              <span class="mr-weapon__name">{{ weaponDisplayName(w.weapon) || "—" }}</span>
            </div>
          </td>
          <td class="cell--best"><span class="plus-skel mr-sk" style="width: 9rem"></span><span class="plus-skel mr-sk mr-sk--thin" style="width: 5rem"></span></td>
          <td class="cell--grade">
            <template v-if="grades?.get(w.id)"><b>{{ grades.get(w.id)!.grade }}</b> <span class="plus-muted plus-num">{{ gradePct(w.id) }}</span></template>
            <span v-else class="plus-muted">No echoes</span>
          </td>
          <td class="cell--dmg"><span class="plus-skel mr-sk mr-sk--end" style="width: 5rem"></span></td>
          <td v-if="investment" class="cell--upgrade"><span class="plus-skel mr-sk mr-sk--end" style="width: 3.5rem"></span></td>
          <td class="cell--chev"></td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script lang="ts">
export interface WaitingRow {
  id: string;
  name: string;
  sequence: number;
  refinement: number;
  weapon: string | null;
}
</script>

<script setup lang="ts">
// Wuthering Tools+ — the /my-rankings resonators: rank, who (their own sequence and rank), weapon, best rotation, build
// grade, damage per rotation, next upgrade. Sortable; two lines a row on a phone, the rest in the opened row, which
// starts with what to do next. While it ranks, everybody is on the page already and only the figures are on their way.
import EnergyCharacterFloor from "../energy/EnergyCharacterFloor.vue";
import { computed, nextTick, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import CharacterAvatar from "../display/CharacterAvatar.vue";
import WeaponIcon from "../display/WeaponIcon.vue";
import SegControl from "../ui/SegControl.vue";
import RotationLine from "./RotationLine.vue";
import MyRankingsNext from "./MyRankingsNext.vue";
import { DMG_ROT_HEAD } from "../display/terms";
import { fmtInt, fmtPct, fmtSignedPct } from "../display/format";
import type { BuildScore } from "../account/buildScore";
import MyRankingsWhatIf from "./MyRankingsWhatIf.vue";
import MyRankingsSubstats from "./MyRankingsSubstats.vue";
import MyRankingsRotations from "./MyRankingsRotations.vue";
import ExplainButton from "../ai/explain/ExplainButton.vue";
import BuffConflictNotices from "../buffConflicts/BuffConflictNotices.vue";
import { useBuffConflicts } from "../buffConflicts/useBuffConflicts";
import { conflictHeadline } from "../buffConflicts/conflictText";
import { explainCharacterRank } from "../ai/explain/explainPayloads";
import ShareButton from "../share/ShareButton.vue";
import WhyNumberButton from "../anatomy/WhyNumberButton.vue";
import { characterShortName, weaponDisplayName } from "../display/names";
import { rankingsMineHash } from "../account/accountState";
import { damageRanks, DEFAULT_DIR, sortCharacters, upgradeOf, type SortDir, type SortKey } from "./rows";
import type { CharacterRank, TeamRank } from "./rankRoster";
import { gainClass } from "./format";
import { scrollBehavior } from "../a11y/shellA11y"; // smooth unless the system asks for less motion
import { isRosterCharacter } from "../display/names";
import { kitPathOfCharacter } from "../kits/kits";
import { KIT_INDEX_ENTRIES } from "../kits/load";

/** a character's resonator brief (/kit/<name>), where wuwa_calc has a kit for them */
const kitTo = (id: string): string | null => kitPathOfCharacter(id, KIT_INDEX_ENTRIES, isRosterCharacter);

type Tab = "whatif" | "substats" | "rotations";

const props = withDefaults(
  defineProps<{
    ranks: CharacterRank[];
    sort: { key: SortKey; dir: SortDir };
    investment: boolean;
    /** every ranked team: the opened row re-gears in the strongest */
    teams?: TeamRank[];
    /** how many resonators are still to rank (0: the ranking is whole) */
    pending?: number;
    /** the same resonators, drawn below the ranked ones */
    waiting?: WaitingRow[];
    /** the Build Score per resonator, as on /account */
    grades?: Map<string, BuildScore>;
    owned?: string[];
    /** open this row on this tab once it is scored, and scroll to it (/account's "Substats & what-if" link) */
    focus?: { id: string; tab: Tab } | null;
  }>(),
  { teams: () => [], pending: 0, waiting: () => [], grades: undefined, owned: () => [], focus: null },
);
const emit = defineEmits<{ "update:sort": [value: { key: SortKey; dir: SortDir }]; /** a notice changed a build: the page scores again */ changed: [] }>();

// the characters whose build in use has two exclusive buffs on that the engine counts twice, with the sentence that says so
const buffConflicts = useBuffConflicts();
const readsHigh = computed(() => new Map(buffConflicts.counted.value.filter((v) => v.conflict.active).map((v) => [v.conflict.characterId, conflictHeadline(v.conflict)])));

const sorted = computed(() => sortCharacters(props.ranks, props.sort.key, props.sort.dir));
const rankById = computed(() => damageRanks(props.ranks));
const damageRank = (c: CharacterRank): number => rankById.value.get(c.id) ?? 0;
const maxDamage = computed(() => Math.max(0, ...props.ranks.map((c) => c.best?.avgDamage ?? 0)));
const barWidth = (c: CharacterRank): string => `${maxDamage.value > 0 ? Math.max(1.5, ((c.best?.avgDamage ?? 0) / maxDamage.value) * 100) : 0}%`;
const colspan = computed(() => (props.investment ? 8 : 7));
const upgrades = computed(() => new Map(props.ranks.map((c) => [c.id, upgradeOf(c)])));

function setSort(key: SortKey): void {
  const dir: SortDir = props.sort.key === key ? (props.sort.dir === "asc" ? "desc" : "asc") : DEFAULT_DIR[key];
  emit("update:sort", { key, dir });
}
const arrow = (key: SortKey): string => (props.sort.key === key ? (props.sort.dir === "asc" ? "↑" : "↓") : "");
const ariaSort = (key: SortKey): "ascending" | "descending" | "none" => (props.sort.key === key ? (props.sort.dir === "asc" ? "ascending" : "descending") : "none");

const gradePct = (id: string): string => {
  const g = props.grades?.get(id);
  return g ? `${fmtPct(g.percent / 100, 0)}${g.provisional ? "*" : ""}` : "";
};
const tabsOf = (c: CharacterRank) => [
  { value: "whatif" as const, label: "What if", disabled: !c.bestRotation, attrs: { "data-test-my-rankings-whatif": c.id } },
  { value: "substats" as const, label: "Substats", disabled: !c.bestRotation, attrs: { "data-test-my-rankings-substats": c.id } },
  { value: "rotations" as const, label: "Rotations", count: c.rotationsEvaluated, attrs: { "data-test-my-rankings-rotations": c.id } },
];

// ---- expanded rows: id → the tab it shows
const open = ref<Record<string, Tab | undefined>>({});
function toggle(c: CharacterRank): void {
  open.value = { ...open.value, [c.id]: open.value[c.id] ? undefined : c.bestRotation ? "whatif" : "rotations" };
  showInAddress(c.id, open.value[c.id]);
}
function select(c: CharacterRank, tab: Tab): void {
  openRow(c, tab);
  showInAddress(c.id, tab);
}
function openRow(c: CharacterRank, tab: Tab): void {
  open.value = { ...open.value, [c.id]: tab };
}
// the row the player last opened goes in the address (?focus=&tab=, the deep link below reads; a replace, so Back is
// not one more step) and comes out when it is closed: Back from one of its links returns to it open (journeys J10)
const route = useRoute();
const router = useRouter();
function showInAddress(id: string, tab: Tab | undefined): void {
  if (!route || !router) return;
  const query = { ...route.query };
  if (tab) {
    if (query.focus === id && query.tab === tab) return;
    query.focus = id;
    query.tab = tab;
    // the deep-link watch below sees its own address: the row is open and on screen already, no select, no scroll
    focused = scrolled = `${id}:${tab}`;
  } else {
    if (query.focus !== id) return;
    delete query.focus;
    delete query.tab;
  }
  void router.replace({ query });
}
// a deep link opens its row once, the first time that character's rank is on the page, and scrolls to it once every
// character is in: during a progressive run rows scored later sort in above it (ids are scored A–Z, shown by damage)
let focused: string | null = null;
let scrolled: string | null = null;
watch(
  () => [props.focus?.id, props.focus?.tab, props.ranks.length, props.pending] as const,
  async () => {
    const f = props.focus;
    if (!f) return;
    const key = `${f.id}:${f.tab}`;
    const c = props.ranks.find((r) => r.id === f.id);
    if (!c) return;
    if (focused !== key) {
      focused = key;
      openRow(c, f.tab === "substats" && !c.bestRotation ? "rotations" : f.tab);
    }
    if (props.pending > 0 || scrolled === key) return;
    scrolled = key;
    await nextTick();
    const row = document.querySelector(`[data-test-my-rankings-row="${CSS.escape(f.id)}"]`);
    // below the app's fixed 80 px navbar (AppLayout's #navbar-container), not under it
    if (row) window.scrollTo({ top: Math.max(0, row.getBoundingClientRect().top + window.scrollY - 96), behavior: scrollBehavior() });
  },
  { immediate: true },
);
function onRowClick(event: MouseEvent, c: CharacterRank): void {
  const target = event.target as Element | null;
  if (target?.closest("a, button, input, select, label, summary, dialog")) return;
  if (window.getSelection?.()?.toString()) return; // selecting a number to copy it
  toggle(c);
}
</script>

<style scoped>
.mr-chars {
  table-layout: fixed;
}
.mr-center {
  text-align: center;
}
.mr-col-rank {
  width: 3.25rem;
}
.mr-col-who {
  width: 17rem;
}
.mr-col-weapon {
  width: 13rem;
}
.mr-col-grade {
  width: 7rem;
}
.mr-col-dmg {
  width: 11rem;
}
.mr-col-up {
  width: 10.5rem;
}
.mr-col-chev {
  width: 3.25rem;
}
/* The table follows the page's own width (a container query on .my-rankings, MyRankingsView.vue), not the window's: the
   page also narrows beside the docked assistant (2026-11-02 desktop audit, D13). Narrower, the weapon goes first, then
   the rotation: both are in the opened row. Each goes where a partner's name under the rotation would be cut ("with
   Mor…" in 21 of 27 rows at 1280 px): the other columns take 65rem, 50rem without the weapon, and the rotation gets
   the rest. Phones (below 768 px) are cards. */
@media (min-width: 768px) {
  @container mr (width < 80rem) {
    /* a column that goes keeps its place in the table, at no width: taken out, the opened row (one cell over all eight)
       made another in its stead, and every column after the rotation jumped up to 250 px to the left on the press */
    .mr-col-weapon {
      width: 0;
    }
    .mr-chars td.cell--weapon,
    .mr-chars thead th:nth-child(3) {
      padding: 0;
      font-size: 0;
      visibility: hidden;
    }
    .mr-chars td.cell--weapon > * {
      display: none;
    }
    .mr-col-who {
      width: 15rem;
    }
  }
  @container mr (width < 66rem) {
    .mr-col-best {
      width: 0;
    }
    .mr-chars td.cell--best,
    .mr-chars thead th:nth-child(4) {
      padding: 0;
      font-size: 0;
      visibility: hidden;
    }
    .mr-chars td.cell--best > * {
      display: none;
    }
    .mr-col-who {
      width: auto;
    }
    .mr-col-grade {
      width: 5.5rem;
    }
  }
}
.mr-row > td {
  height: 3.6rem;
}
.mr-row--open,
.mr-row--open:hover {
  background: oklch(var(--bc) / 0.05);
}
.mr-rank {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 1.6rem;
  height: 1.6rem;
  border-radius: 0.45rem;
  font-size: var(--plus-fs-micro);
  font-weight: 700;
  color: oklch(var(--bc) / 0.7);
}
.mr-rank--top {
  color: oklch(var(--bc));
  background: oklch(var(--p) / 0.2);
}
.mr-who {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  min-width: 0;
}
.mr-who__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--plus-fs-body);
  font-weight: 650;
  line-height: 1.25;
}
.mr-who__tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.2rem 0.3rem;
  margin-top: 0.15rem;
}
.mr-pill--warn {
  color: oklch(var(--bc));
  background: color-mix(in oklab, oklch(var(--wa)) 15%, oklch(var(--b1)));
  box-shadow: inset 0 0 0 1px oklch(var(--wa) / 0.7);
}
.mr-weapon {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  min-width: 0;
}
.mr-weapon__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mr-dmg__value {
  font-size: var(--plus-fs-body);
  font-weight: 700;
}
/* the whole look here: the kit keeps the meter's in ProgressCard.vue, which this page does not load */
.mr-bar {
  display: block;
  height: 0.3rem;
  margin-top: 0.35rem;
  overflow: hidden;
  border-radius: 9999px;
  background: oklch(var(--bc) / 0.12);
}
.mr-bar > .plus-meter__fill {
  display: block;
  height: 100%;
  margin-left: auto;
  border-radius: inherit;
  background: oklch(var(--p));
}
.mr-up__what {
  color: oklch(var(--bc) / 0.75);
}
.mr-chev {
  display: inline-grid;
  place-items: center;
  width: 2rem;
  height: 2rem;
  border-radius: var(--plus-r-control);
  color: oklch(var(--bc) / 0.7);
}
.mr-chev:hover {
  background: oklch(var(--bc) / 0.08);
}
.mr-chev:focus-visible {
  outline: 2px solid oklch(var(--p));
  outline-offset: 2px;
}
.mr-chev svg {
  transition: transform 0.15s ease;
}
.mr-row--open .mr-chev svg {
  transform: rotate(180deg);
}
.mr-chars > tbody > .row--panel > .cell--panel {
  padding: 0 0.75rem 0.75rem;
  border-top: 0;
  background: oklch(var(--bc) / 0.05);
}
.mr-panel {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--plus-gap-block);
  padding: 0.9rem;
  border-radius: var(--plus-r-card);
  background: oklch(var(--b1));
}
.mr-facts {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 2.5rem;
  font-size: var(--plus-fs-small);
}
.mr-facts > div {
  min-width: 0;
}
.mr-facts dt {
  font-size: var(--plus-fs-micro);
  color: oklch(var(--bc) / 0.7);
}
.mr-panel__bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem 1.25rem;
}
.mr-links {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 1.1rem;
  font-size: var(--plus-fs-small);
}
.mr-links > a {
  display: inline-flex;
  align-items: center;
  min-height: 1.75rem;
}
.mr-panel__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
.mr-sk {
  display: block;
  height: 0.8rem;
  border-radius: 0.3rem;
}
.mr-sk--thin {
  height: 0.55rem;
  margin-top: 0.35rem;
}
.mr-sk--end {
  margin-left: auto;
}

/* phones: two lines a row: rank · who (name, then S R, energy) · the figure over the next upgrade · chevron. The
   weapon, the rotation and the build grade are in the opened row */
@media (max-width: 767px) {
  .mr-chars > tbody > .mr-row {
    display: grid;
    grid-template-columns: 1.3rem minmax(0, 1fr) auto 1.6rem;
    align-items: center;
    column-gap: 0.45rem;
    row-gap: 0.15rem;
    min-height: 4.1rem;
    padding: 0.5rem 0.5rem 0.5rem 0.6rem;
  }
  .mr-chars > tbody > .mr-row > td {
    height: auto;
    padding: 0;
    border: 0;
  }
  .cell--rank,
  .cell--who,
  .cell--chev {
    grid-row: 1 / 3;
  }
  .cell--rank {
    grid-column: 1;
  }
  .cell--who {
    grid-column: 2;
    min-width: 0;
  }
  .cell--dmg {
    grid-column: 3;
    grid-row: 1;
    align-self: end;
  }
  .cell--upgrade {
    grid-column: 3;
    grid-row: 2;
    align-self: start;
    font-size: var(--plus-fs-micro);
  }
  .cell--chev {
    grid-column: 4;
  }
  .mr-chars > tbody > .mr-row > :is(.cell--weapon, .cell--best, .cell--grade),
  .cell--dmg > .mr-bar {
    display: none;
  }
  .mr-rank {
    min-width: 1.3rem;
    height: 1.3rem;
  }
  .mr-who {
    gap: 0.5rem;
  }
  .mr-who__tags {
    gap: 0.15rem 0.2rem;
  }
  /* a chip the height of the tag beside it; its touch area reaches past it */
  .mr-who__tags :deep(.en-chip--mini) {
    position: relative;
    min-height: 1.25rem !important; /* phone.css gives every chip a finger's height; here ::after does */
    height: 1.25rem;
    padding: 0 0.35rem 0 0.2rem;
  }
  .mr-who__tags :deep(.en-chip--mini)::after {
    content: "";
    position: absolute;
    inset: -0.75rem -0.4rem;
  }
  /* the whole row opens; the button is what a keyboard and a screen reader use */
  .mr-chev {
    position: relative;
    width: 1.6rem;
  }
  .mr-chev::after {
    content: "";
    position: absolute;
    inset: 50% -0.5rem auto auto;
    width: var(--plus-tap);
    height: var(--plus-tap);
    transform: translateY(-50%);
  }
  .mr-chars > tbody > .row--panel {
    padding: 0;
  }
  .mr-chars > tbody > .row--panel > .cell--panel {
    flex: 1 1 100%;
    min-width: 0;
    padding: 0 0.4rem 0.5rem;
  }
  .mr-panel {
    padding: 0.75rem;
  }
  .mr-links > a {
    min-height: var(--plus-tap);
  }
}
@media (max-width: 379px) {
  .mr-chars > tbody > .mr-row {
    grid-template-columns: 1.1rem minmax(0, 1fr) auto 1.3rem;
    column-gap: 0.3rem;
    padding-inline: 0.35rem 0.3rem;
  }
  .mr-who {
    gap: 0.35rem;
  }
  .mr-chev {
    width: 1.3rem;
  }
  .mr-who__tags > .plus-tag {
    padding-inline: 0.3rem;
  }
  .mr-who__tags > .mr-pill--warn {
    padding-inline: 0.2rem;
    font-size: var(--plus-fs-micro);
  }
  .mr-who__tags :deep(.en-chip--mini) {
    padding-inline: 0.15rem 0.25rem;
  }
  .mr-dmg__value {
    font-size: var(--plus-fs-small);
  }
}
</style>
