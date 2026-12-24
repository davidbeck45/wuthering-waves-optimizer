<template>
  <div v-if="run && state !== 'none'" class="empty-repair plus-surface" lang="en" data-test-empty-repair :data-state="state">
    <p v-if="state === 'working'" class="empty-repair__line" role="status">
      <span class="plus-spin" aria-hidden="true"></span>
      <span>Finding out which minimum is out of reach…</span>
      <button v-if="slow || isLong" type="button" class="plus-btn" data-test-empty-repair-stop @click="stop">Stop</button>
    </p>
    <template v-else-if="state === 'found' && finding">
      <p v-for="line in lines" :key="line" class="empty-repair__line" data-test-empty-repair-line>{{ line }}</p>
      <div class="empty-repair__offers">
        <button v-for="(offer, i) in finding.offers" :key="i" type="button" class="plus-btn" :class="{ 'plus-btn--primary': offer.kind === 'set' }" :data-test-empty-repair-offer="offer.kind" @click="take(offer)">{{ label(offer) }}</button>
      </div>
    </template>
    <p v-else class="empty-repair__line">
      <span v-if="state === 'failed'">That could not be worked out.</span>
      <button type="button" class="plus-btn" data-test-empty-repair-ask @click="look">Find out why</button>
    </p>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+: under "There are no loadouts based on your filtering": which minimum is out of reach, what the echoes
// do reach, and a button that changes it and runs again (emptyRepair.ts has the reasoning). It speaks about the run that
// was made, so it goes as soon as the build or the optimizer's settings are no longer the ones that ran.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import type { OptimizerLoadoutFormat } from "../../calculator/optimizer";
import { useCharacterStore } from "../../stores/character";
import { announce } from "../a11y/announcer";
import { applyOffer, findUnreachable, floorText, searchLike, type EmptyFinding, type Offer } from "./emptyRepair";
import { FLOOR_STATS } from "./statFloors";
import { lastRun, setupKey, type OptimizeArgs } from "./lastRun";

/** a check can take as long as the run did, so after a run longer than this it waits for a press */
const SLOW_MS = 5000;

const props = defineProps<{ character: string; tookMs?: number }>();
const emit = defineEmits<{ run: OptimizeArgs }>();

const store = useCharacterStore();
const record = computed(() => store.characters?.[props.character]);
const ran = lastRun();
const run = computed(() => (ran && ran.input.context?.character === props.character && setupKey(record.value) === ran.setup ? ran.input : null));

const slow = (props.tookMs ?? 0) > SLOW_MS;
const state = ref<"ask" | "working" | "found" | "failed" | "none">("ask");
/** the check itself has taken that long: a quick run can have a slow check, so it gets a Stop as well */
const isLong = ref(false);
const finding = shallowRef<EmptyFinding | null>(null);
let search: AbortController | null = null;

async function look(): Promise<void> {
  if (!run.value) return;
  const mine = (search = new AbortController());
  state.value = "working";
  isLong.value = false;
  const timer = setTimeout(() => (isLong.value = true), SLOW_MS);
  try {
    finding.value = await findUnreachable(run.value.minStats, searchLike(run.value, mine.signal));
    if (mine.signal.aborted) return;
    state.value = finding.value ? "found" : "none";
    if (finding.value) announce(lines.value.join(" "));
  } catch {
    if (!mine.signal.aborted) state.value = "failed";
  } finally {
    clearTimeout(timer);
  }
}
function stop(): void {
  search?.abort();
  state.value = "ask";
}

const nameOf = (stat: string): string => FLOOR_STATS[stat]?.name ?? "";
const listed = (parts: string[]): string => (parts.length > 2 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts.join(" and "));

const lines = computed<string[]>(() => {
  const { asked = [], short = [], offers = [] } = finding.value ?? {};
  const set = offers.find((o) => o.kind === "set");
  if (short.length) {
    const said = short.map((f) => {
      const beside = set?.kind === "set" && set.floor.value < f.reach ? `, and ${floorText(set.floor)} beside your other minimum${asked.length > 2 ? "s" : ""}` : "";
      return `${nameOf(f.stat)}: you ask for ${floorText(f)}. The echoes in this search reach ${floorText({ stat: f.stat, value: f.reach })}${beside}.`;
    });
    // every minimum has to go though some were not named: say so, the button alone reads like a mistake
    const others = asked.length - short.length;
    if (others && offers.some((o) => o.kind === "drop" && o.stats.length === asked.length)) said.push(others > 1 ? "No loadout meets all your other minimums either." : "No loadout meets your other minimum either.");
    return said;
  }
  if (asked.length > 1 && asked.every((f) => nameOf(f.stat))) return [`The echoes in this search reach each of your minimums, but not together: ${listed(asked.map((f) => `${nameOf(f.stat)} ${floorText(f)}`))}.`];
  return [asked.length > 1 ? "No loadout of the echoes in this search meets all your minimums." : "No loadout of the echoes in this search meets your minimum."];
});

function label(offer: Offer): string {
  if (offer.kind === "set") return `Set it to ${floorText(offer.floor)} and run again`;
  const { asked } = finding.value!;
  if (offer.stats.length === asked.length) return asked.length > 1 ? "Run without any minimum" : "Run without it";
  return `Run without ${offer.stats.length > 1 ? "them" : nameOf(offer.stats[0]!)}`;
}

/** The setup screen reads its rows from the store when it opens again, so what it shows is what ran. */
function take(offer: Offer): void {
  const input = run.value;
  if (!input) return;
  const rows = applyOffer(JSON.parse(JSON.stringify(input.minStats)), offer);
  store.setCharacterOptimizerMinStats(props.character, rows);
  const o = record.value?.optimizer ?? {};
  emit("run", [...(o.echoSets ?? [])], [...(o.mainEchoes ?? [])], rows, input.echoSetPassiveBuffs, input.mainEchoStats, input.target, input.damageType, !!o.ignoreOtherResonantorEchoes, input.loadoutFormat as OptimizerLoadoutFormat);
}

onMounted(() => {
  if (!run.value?.minStats?.length) state.value = "none";
  else if (!slow) void look();
});
watch(run, (now) => {
  if (!now) stop();
});
onBeforeUnmount(() => search?.abort());
</script>

<style>
.empty-repair {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.6rem;
  text-align: center;
  font-size: var(--plus-fs-body, 0.9rem);
}
.empty-repair__line,
.empty-repair__offers {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
}
</style>
