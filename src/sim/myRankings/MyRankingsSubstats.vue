<template>
  <div class="subs" :data-test-my-rankings-substats-panel="rank.id">
    <p class="plus-section-sub">What one more line of each substat would add to this resonator's damage. The top of the list is what to look for.</p>
    <p v-if="state.result" class="subs__look">Look for <b>{{ lookFor(state.result) }}</b></p>
    <p v-if="state.running" class="plus-section-sub subs__wait" role="status"><span class="plus-spin" aria-hidden="true"></span> Trying a roll of each substat on this build</p>
    <p v-if="state.error" class="plus-section-sub text-error" role="alert">That could not be worked out: {{ state.error }}</p>
    <div v-if="state.result" class="subs__grid tabular-nums" :class="{ 'subs__grid--sizes': sizes }" data-test-my-rankings-substats-result>
      <div class="subs__row subs__row--head">
        <div class="subs__head">Substat</div>
        <div class="subs__head">Expected roll</div>
        <div class="subs__head">Median roll</div>
        <div class="subs__head">Best roll</div>
        <div class="subs__head">One size up</div>
        <div class="subs__head"></div>
      </div>
      <div v-for="w in useful" :key="w.key" class="subs__row">
        <div class="subs__name"><span class="max-md:hidden">{{ w.label }}</span><span class="md:hidden">{{ w.short }}</span><span v-if="w.key === 'EnergyRegen' && state.er?.floor" class="plus-tag ml-1" data-test-my-rankings-er-floor>up to the need</span></div>
        <div class="subs__gain" :class="gainClass(w.gain)" :data-test-my-rankings-substat="w.key"><span class="text-base-content/70">{{ rollLabel(w.roll, w.flat) }} →</span> {{ fmtSignedPct(w.gain) }}</div>
        <div class="subs__more">
          <div class="subs__gain subs__gain--more" :class="gainClass(w.medianGain)" :data-test-my-rankings-substat-median="w.key"><span class="text-base-content/70"><span class="md:hidden">median </span>{{ rollLabel(w.medianRoll, w.flat) }} →</span> {{ fmtSignedPct(w.medianGain) }}</div>
          <div class="subs__gain subs__gain--more" :class="gainClass(w.maxGain)"><span class="text-base-content/70"><span class="md:hidden">best </span>{{ rollLabel(w.maxRoll, w.flat) }} →</span> {{ fmtSignedPct(w.maxGain) }}</div>
          <div class="subs__gain subs__gain--more" :class="gainClass(w.stepGain)" :data-test-my-rankings-substat-step="w.key"><span class="text-base-content/70"><span class="md:hidden">one size up </span>{{ rollLabel(w.step, w.flat) }} →</span> {{ fmtSignedPct(w.stepGain, 2) }}</div>
        </div>
        <div class="subs__bar"><div class="subs__fill" :style="{ width: `${Math.round(w.weight * 100)}%` }"></div></div>
      </div>
    </div>
    <button v-if="useful.length" type="button" class="plus-btn plus-btn--ghost subs__sizes" :aria-expanded="sizes" data-test-my-rankings-substats-sizes @click="sizes = !sizes">{{ sizes ? "Average roll only" : "Median, best and one size up" }}</button>
    <p v-if="useless.length" class="plus-section-sub" data-test-my-rankings-substats-none>
      Nothing on this rotation: <template v-for="(w, i) in useless" :key="w.key">{{ i ? ", " : "" }}<span :data-test-my-rankings-substat-none="w.key">{{ w.label }}</span></template>.
    </p>
    <!-- the shared note says "Energy Regen reads 0 here": not where the kit turns it into damage -->
    <p v-if="erPaysByItself" class="plus-section-sub" data-test-my-rankings-er-damage>
      Energy Regen raises the resonator's own damage here. What a team needs is not counted. <RouterLink to="/energy" class="plus-link">Energy check</RouterLink>
    </p>
    <EnergySubstatNote v-else-if="state.result || state.er" :er="state.er" :character-id="rank.id" class="mt-1" />
    <div v-if="state.echoes?.length" class="subs__echoes" data-test-my-rankings-substats-echoes>
      <p class="subs__h">Your echoes, weakest substats first</p>
      <p class="plus-section-sub">The damage each echo's substats add now. Replace or re-roll the first one first.</p>
      <ul>
        <li v-for="e in echoesWorstFirst(state.echoes)" :key="e.slot">
          <component :is="e.echoId ? RouterLink : 'span'" :to="e.echoId ? { path: '/echo-lab', query: { echo: e.echoId } } : undefined" class="subs__echo" data-test-my-rankings-echo>
            <span class="subs__echo-name">{{ echoLabel(e.echo) }}</span>
            <span class="plus-muted">{{ e.cost }}-cost, {{ mainLabel(e.main) }}</span>
            <b class="plus-num subs__echo-n" :class="gainClass(e.worth)">{{ fmtSignedPct(e.worth) }}</b>
          </component>
        </li>
      </ul>
    </div>
    <Fold title="How to read these numbers" data-test-my-rankings-substats-help>
      <ul class="subs__help-list">
        <li>Left of each arrow is the size of the roll, right of it the damage it adds to {{ state.result ? fmtInt(state.result.baselineExtra.raw ?? state.result.baseline) : "the build" }} on {{ rotationTitle }}.</li>
        <li><b>Expected roll</b>: the average roll, every size weighted by how often it drops, so not always a size the game can show. Flat ATK averages {{ rollLabel(expectedRoll("ATK_FLAT"), true) }}, between the 40 and 50 rolls.</li>
        <li><b>Median roll</b>: the middle size, half of all rolls land on it or lower ({{ rollLabel(medianRoll("ATK_FLAT"), true) }} flat ATK, {{ rollLabel(medianRoll("CritDMG"), false) }} Crit DMG).</li>
        <li><b>Best roll</b>: the largest size.</li>
        <li><b>One size up</b>: what a line you already have gains from rolling one size higher ({{ rollLabel(tierStep("CritRate"), false) }} Crit Rate, {{ rollLabel(tierStep("CritDMG"), false) }} Crit DMG, {{ rollLabel(tierStep("ATK_FLAT"), true) }} flat ATK).</li>
        <li><b>The bar</b>: the expected gain next to the best substat's.</li>
        <li>What a roll adds depends on what the build already has: Crit Rate past 100% is wasted, and a stat you stack adds a little less each time.</li>
        <li>A stat at 0.0% does nothing on this rotation. Energy Regen counts only up to the need of the resonator's teams (see Energy check): below it a roll is worth the share of the gap it closes, past it nothing.</li>
        <!-- Ryan's Echo Insights table (#693) answers the same question on the calculator, with other figures: say why -->
        <li data-test-my-rankings-substats-vs-insights>
          The calculator's Echo Insights panel shows other figures for the same roll: it measures the attack or rotation in its Live Result Bar, on the calculator's enemy.
          This list places the roll on an echo you wear and works out the best rotation on the ranking enemy (level {{ RANKING_ENEMY.enemyLevel }}, {{ Math.round(RANKING_ENEMY.enemyResist * 100) }}% RES).
          <RouterLink :to="{ path: '/', query: { screen: 'echoes' } }" class="plus-link" data-test-my-rankings-substats-insights-link @click="openInsights">Open Echo Insights</RouterLink>
        </li>
      </ul>
    </Fold>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ — the "Substats" tab of a /my-rankings row: substat weights on the build, scored on the same
// best rotation (src/sim/substats/substatWeights.ts). Runs once per row state, the first time the tab opens.
import { computed, ref, watch } from "vue";
import { storeToRefs } from "pinia";
import { useCharacterStore } from "../../stores/character";
import { useInventoryStore } from "../../stores/inventory";
import { RANKING_ENEMY, type CharacterRank } from "./rankRoster";
import { substatsStateOf } from "./panelState";
import { equippedSubstatWorth, expectedRoll, medianRoll, rotationScorer, substatWeights, tierStep, type EchoSubstatWorth, type SubstatWeightsResult } from "../substats/substatWeights";
import { mainEchoesData } from "../../echoes/index";
import { parsePresetName } from "../presets/presetName";
import { RouterLink } from "vue-router";
import Fold from "../ui/Fold.vue";
import { fmtInt, fmtSignedPct } from "../display/format";
import { mainLabel } from "../echoLab/echoLabView";
import { gainClass } from "./format";
import EnergySubstatNote from "../energy/EnergySubstatNote.vue";
import { erFloorScorer } from "../energy/energySubstats";
import { useEnergyNeeds } from "../energy/useEnergyNeeds";

const props = defineProps<{ rank: CharacterRank }>();

const characterStore = useCharacterStore();
const inventoryStore = useInventoryStore();
const { characters } = storeToRefs(characterStore) as unknown as { characters: { value: Record<string, unknown> } };

const state = computed(() => substatsStateOf(props.rank));
/** a substat that moves the figure by less than a printed tenth of a percent goes in one line under the list */
const useful = computed(() => (state.value.result?.weights ?? []).filter((w) => fmtSignedPct(w.gain) !== fmtSignedPct(0)));
const useless = computed(() => (state.value.result?.weights ?? []).filter((w) => fmtSignedPct(w.gain) === fmtSignedPct(0)));
const erPaysByItself = computed(() => !!state.value.er && !state.value.er.floor && useful.value.some((w) => w.key === "EnergyRegen"));
/** a phone shows the average roll; the other sizes on request */
const sizes = ref(false);
const rotationTitle = computed(() => parsePresetName(props.rank.best?.name).title || "the best rotation");

/** The link's target is the calculator's Echoes screen (`/?screen=echoes`), which shows its active character: make
 *  this row's character that one on the way. */
const openInsights = (): void => (characterStore as unknown as { setActiveCharacter: (id: string) => void }).setActiveCharacter(props.rank.id); // eslint-disable-line no-unused-vars -- the parameter of a method type

const rollLabel = (value: number, flat: boolean): string => (flat ? `+${Math.round(value)}` : `+${value.toFixed(1)}%`);
const echoLabel = (key: string | null): string => (key ? ((mainEchoesData as Record<string, { name?: string }>)[key]?.name ?? key) : "echo");
const lookFor = (r: SubstatWeightsResult): string => r.weights.filter((w) => w.weight >= 0.5).map((w) => w.label).join(", ") || "nothing: no substat moves this figure";
const echoesWorstFirst = (list: EchoSubstatWorth[]): EchoSubstatWorth[] => [...list].sort((a, b) => a.worth - b.worth);

watch(
  state,
  async (s) => {
    if (s.started) return;
    s.started = true;
    if (!props.rank.bestRotation) {
      s.error = "there is no rotation with actions";
      return;
    }
    s.running = true;
    try {
      const chars = JSON.parse(JSON.stringify(characters.value ?? {}));
      const echoes = JSON.parse(JSON.stringify(inventoryStore.echoes ?? []));
      // Wuthering Tools+ energy check: Energy Regen counts up to the character's ER need (src/sim/energy/)
      const er = await erFloorScorer(useEnergyNeeds(), props.rank.id, rotationScorer(props.rank.id, props.rank.bestRotation, RANKING_ENEMY));
      s.er = er;
      const score = er.score;
      const baseline = await score(chars, echoes);
      s.result = await substatWeights(props.rank.id, chars, echoes, score, { baseline });
      s.echoes = await equippedSubstatWorth(props.rank.id, chars, echoes, score, { baseline });
    } catch (error) {
      s.error = error instanceof Error ? error.message : String(error);
    } finally {
      s.running = false;
    }
  },
  { immediate: true },
);
</script>

<style scoped lang="scss">
/* a grid, not a nested table (the phone card rules turn every td into a block); each row is a
   `display: contents` wrapper so a phone can turn it into a wrapping flex line instead */
.subs__grid {
  display: grid;
  grid-template-columns: max-content max-content max-content max-content max-content minmax(4rem, 1fr);
  column-gap: 1rem;
  row-gap: 0.15rem;
  align-items: center;
  max-width: 60rem;
  font-size: var(--plus-fs-small);
}
.subs__row,
.subs__more {
  display: contents;
}
.subs {
  display: grid;
  gap: 0.6rem;
}
.subs__wait {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.subs__look,
.subs__h {
  font-size: var(--plus-fs-small);
}
.subs__h {
  margin-bottom: 0.25rem;
  font-weight: 650;
}
.subs__echoes ul {
  max-width: 40rem;
}
.subs__echo {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 0.6rem;
  min-height: 2.25rem;
  padding: 0.25rem 0;
  border-top: 1px solid oklch(var(--bc) / 0.08);
  font-size: var(--plus-fs-small);
}
a.subs__echo {
  color: oklch(var(--bc));
}
.subs__echo-name {
  font-weight: 600;
}
a.subs__echo:hover .subs__echo-name {
  text-decoration: underline;
}
.subs__echo-n {
  margin-left: auto;
}
.subs__help-list {
  list-style: disc;
  padding-left: 1.1rem;
  max-width: 60rem;
  display: grid;
  row-gap: 0.35rem;
}
.subs__head {
  font-size: var(--plus-fs-micro);
  font-weight: 600;
  color: oklch(var(--bc) / 0.7);
}
.subs__bar {
  height: 0.45rem;
  border-radius: 9999px;
  background: oklch(var(--bc) / 0.1);
  overflow: hidden;
}
.subs__fill {
  height: 100%;
  border-radius: 9999px;
  background: oklch(var(--p));
}
/* after the kit's button in the cascade: a plain md:hidden loses to .plus-btn */
@media (min-width: 768px) {
  .subs__sizes.plus-btn {
    display: none;
  }
}
@media (max-width: 767px) {
  .subs__sizes {
    justify-self: start;
  }
  a.subs__echo {
    min-height: var(--plus-tap);
  }
  /* one wrapping line per substat: name · expected roll → gain · bar; the median, best and one-tier rolls underneath in small print */
  .subs__grid {
    display: block;
  }
  .subs__row {
    display: grid;
    grid-template-columns: minmax(0, 5.5rem) max-content minmax(1.5rem, 1fr);
    align-items: center;
    column-gap: 0.6rem;
    padding: 0.3rem 0;
  }
  .subs__name {
    min-width: 0;
  }
  .subs__row--head {
    display: none;
  }
  .subs__gain {
    font-size: 0.8rem;
  }
  .subs__bar {
    order: 1;
  }
  .subs__more {
    display: none;
  }
  .subs__grid--sizes .subs__more {
    order: 2;
    grid-column: 1 / -1;
    display: flex;
    flex-wrap: wrap;
    column-gap: 0.75rem;
  }
  .subs__gain--more {
    font-size: var(--plus-fs-micro);
  }
}
</style>
