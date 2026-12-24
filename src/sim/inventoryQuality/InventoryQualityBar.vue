<template>
  <section v-if="echoCount" lang="en" class="iq-bar" :data-state="status.kind" data-test-inventory-quality-bar>
    <div class="iq-bar__row">
      <h3 class="iq-bar__title">Echo Lab verdicts</h3>
      <div v-if="status.kind !== 'no-builds' || since" class="iq-bar__controls">
        <label v-if="status.kind !== 'no-builds'" class="iq-bar__sort">
          <span>Sort by</span>
          <select :value="q.view.sort" class="select select-bordered select-sm" aria-label="Sort echoes" data-test-inventory-quality-sort @change="onSort">
            <option v-for="s in INVENTORY_SORTS" :key="s.value" :value="s.value">{{ s.label }}</option>
          </select>
        </label>
        <button
          v-if="status.kind !== 'no-builds'"
          type="button"
          class="btn btn-sm iq-bar__feed"
          :class="{ 'iq-bar__feed--on': q.view.feedOnly }"
          :aria-pressed="q.view.feedOnly"
          :disabled="!counts && !q.view.feedOnly"
          data-test-inventory-quality-feed
          @click="setFeedOnly(!q.view.feedOnly)">
          Feed<span class="iq-bar__feed-more"> candidates</span>
          <span class="badge badge-sm" :class="q.view.feedOnly ? 'badge-neutral' : 'badge-warning'" data-test-inventory-quality-feed-count>{{ counts ? counts.feed : "…" }}</span>
        </button>
        <NewSinceChip v-if="since" class="btn btn-sm iq-bar__new" :since="since" :on="q.view.newOnly" @update:on="setNewOnly" />
      </div>
      <p class="iq-bar__intro">Equip, keep, spare or feed each echo, and how well its substats rolled.</p>
      <p class="iq-bar__status" :data-state="status.kind" data-test-inventory-quality-status>
        <span v-if="status.kind === 'judging' || status.kind === 'rating'" class="loading loading-spinner loading-xs shrink-0" aria-hidden="true"></span>
        <span>{{ status.text }}<span v-if="status.hint" class="iq-bar__hint">{{ ` ${status.hint}` }}</span></span>
        <button v-if="status.kind === 'error'" type="button" class="link link-primary" data-test-inventory-quality-retry @click="retry">{{ TRY_AGAIN }}</button>
      </p>
      <EchoLabPopover id="inventory-quality" label="Echo Lab in your inventory">
        <p><b>Equip</b>: a build gets stronger with it. <b>Keep</b>: someone wears it, or it is worth levelling. <b>Spare</b>: nobody needs it now, but it is close to what a build wears or has good substats. <b>Feed</b>: no build you have gains from it.</p>
        <p><b>Top 4% roll</b>: only 4 in 100 echoes of its kind (same set, cost and main stat, as many substat lines rolled at random) do more damage on its owner's best rotation. <b>at +15</b>: still being tuned, so compared with +15 echoes.</p>
        <p class="opacity-80">A quick estimate, priced by the calculator with this echo in the slot. Echo Lab's detail scores every outcome; once you have opened an echo there, its chip shows that exact figure. The two usually agree within 2 points.</p>
        <p class="opacity-80"><b>Feed candidates</b>, then tick an echo, <b>Select all</b> and <b>Mark trash</b>: every candidate is marked as trash in one go. Check the list first.</p>
        <p class="opacity-80"><b>Finish these first</b> and <b>Duplicates</b> keep their own order while they are on, whatever the sort says.</p>
      </EchoLabPopover>
      <RouterLink to="/echo-lab" class="iq-bar__link" data-test-inventory-quality-open-lab>Open Echo Lab ›</RouterLink>
    </div>
    <NewSinceLine v-if="since && q.view.newOnly" :since="since" />
    <p v-if="added" class="iq-bar__added" role="status" data-test-inventory-quality-added>
      <span class="el-chip" :class="`el-chip--${added.verdict}`">{{ verdictWord(added) }}</span>
      <span><b>{{ echoName(added.echo) }}</b>, just added: {{ addedText }}</span>
      <RouterLink :to="{ path: '/echo-lab', query: { echo: added.echoId } }" class="iq-bar__link">Why ›</RouterLink>
    </p>
    <p v-if="rowsNotAdded" class="iq-bar__added" data-test-inventory-quality-waiting>
      {{ rowsNotAdded }} echo{{ rowsNotAdded === 1 ? "" : "es" }} read from your screenshots {{ rowsNotAdded === 1 ? "is" : "are" }} not in your inventory yet. Press Import echoes to add {{ rowsNotAdded === 1 ? "it" : "them" }}.
    </p>
  </section>
</template>

<script setup lang="ts">
// Wuthering Tools+ — the Echo Lab row in Ryan's inventory (InventoryEchoesBrowser.vue renders it under his Filters
// panel): what the chips mean, the plus sort ("Best rolls first", "Feed first"), the "Feed candidates" filter and the
// progress of the run that fills the chips. Mounting it starts the run (useInventoryQuality); leaving stops it.
import { computed, onBeforeUnmount, onMounted } from "vue";
import { TRY_AGAIN } from "../display/terms";
import { useInventoryStore } from "../../stores/inventory";
import { rowsNotAdded } from "../echoScan/batchSession";
import { characterName, echoName, reasonText, showsVerdict, signedPct, verdictWord } from "../echoLab/echoLabView";
import EchoLabPopover from "../echoLab/EchoLabPopover.vue";
import { INVENTORY_SORTS, VERDICT_SORTS, barStatus, isInventorySort } from "./inventoryQuality";
import NewSinceChip from "./NewSinceChip.vue";
import NewSinceLine from "./NewSinceLine.vue";
import { useNewSince } from "./useNewSince";
import { setFeedOnly, setInventorySort, setNewOnly, useInventoryQuality } from "./useInventoryQuality";
import { installDropBlankNewEcho } from "./dropBlankNewEcho";
import "../echoLab/echoLab.css";
import "./inventoryQuality.css";

const q = useInventoryQuality();
const since = useNewSince();
const echoCount = computed(() => q.lab.echoCount.value);
/** equip / keep / spare / feed: the current pass's, or the last one's while Echo Lab judges again (the filter keeps working) */
const counts = computed(() => {
  if (!q.judged.value && !q.stale.value) return null;
  const c = { equip: 0, keep: 0, spare: 0, feed: 0 };
  for (const row of q.verdicts.value.values()) c[showsVerdict(row, "upgrade") ? "equip" : row.verdict] += 1;
  return c;
});

// batch 31: "is the echo I just added any good?" answered where it was added: the newest echo that was not here when the
// page opened, once Echo Lab has judged it (the editor is Ryan's and stays as it is)
const inventory = useInventoryStore() as unknown as { echoes: Array<{ echoId?: string }> };
const before = new Set(inventory.echoes.map((e) => e.echoId));
const added = computed(() => {
  const fresh = inventory.echoes.filter((e) => e.echoId && !before.has(e.echoId));
  // more than a handful is an import or another account: no single echo is "the one you just added"
  const id = fresh.length <= 10 ? fresh[fresh.length - 1]?.echoId : undefined;
  const row = id && q.judged.value ? q.verdicts.value.get(id) : undefined;
  return row && row.lines > 0 ? row : null;
});
const addedText = computed(() => {
  const row = added.value;
  if (!row) return "";
  return row.best && row.upgradeFor.length ? `best for ${characterName(row.best.characterId)}, ${signedPct(row.best.gain, 1)} damage.` : `${reasonText(row).toLowerCase()}.`;
});

const PASS_PHASES = ["characters", "weights", "echoes"];
/** the pass's three phases as one fraction (Echo Lab's segmented bar, summed) */
const passProgress = computed(() => {
  const p = q.lab.passStatus.progress;
  const at = p ? PASS_PHASES.indexOf(p.phase) : -1;
  if (!p || at < 0) return null;
  return (at + Math.min(1, p.done / (p.total || 1))) / PASS_PHASES.length;
});

const status = computed(() =>
  barStatus({
    echoes: echoCount.value,
    builds: q.lab.pass.value && !q.lab.passStatus.running ? q.characters.value.size : q.lab.builtCount.value,
    judging: q.lab.passStatus.running,
    stale: q.stale.value,
    progress: passProgress.value,
    error: q.lab.pass.value ? null : q.lab.passStatus.error,
    judged: counts.value,
    rateable: q.progress.value.rateable,
    rated: q.progress.value.rated,
    rollSort: VERDICT_SORTS.has(q.view.sort),
    ratingFailed: q.ratingFailed.value,
  }),
);

/** a failed pass runs again; failed ratings (the pass is in) pick up where they stopped */
function retry(): void {
  if (q.ratingFailed.value) q.retryRatings();
  else void q.lab.refresh({ force: true });
}

function onSort(event: Event): void {
  const value = (event.target as HTMLSelectElement).value;
  if (isInventorySort(value)) setInventorySort(value);
}

// the account snapshot (a JSON copy of the stores and its fingerprint) runs in a task of its own, after Ryan's list
// has painted, not inside the page's first render
let leave: (() => void) | null = null;
let start: ReturnType<typeof setTimeout> | null = null;
// batch 21 (inventory-07): Add echo, then close with nothing chosen, leaves no empty echo (dropBlankNewEcho.ts)
let stopDropBlank: (() => void) | null = null;
onMounted(() => {
  stopDropBlank = installDropBlankNewEcho();
  start = setTimeout(() => {
    start = null;
    leave = q.activate();
  }, 0);
});
onBeforeUnmount(() => {
  stopDropBlank?.();
  if (start) clearTimeout(start);
  leave?.();
});
</script>
