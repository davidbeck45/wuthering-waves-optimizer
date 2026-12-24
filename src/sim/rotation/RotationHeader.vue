<template>
  <section class="rot-team" aria-labelledby="rot-team-title" data-test-rotation-header>
    <SectionHead id="rot-team-title" title="This team" :sub="origin" />
    <div class="rot-team__figures">
      <div class="rot-team__dps">
        <p><span class="rot-team__total plus-num" data-test-rotation-dps>{{ int(run.total) }}</span> <span class="rot-team__unit">DPS, on average</span></p>
        <!-- crit luck: the DPS is an average; each hit of a real run crits or doesn't -->
        <p v-if="rangeLine" class="rot-team__line" :title="rangeTitle" data-test-rotation-dps-range><b>Crit luck:</b> {{ rangeLine }} (crits only, not enemy actions or your timing)</p>
      </div>
      <!-- how busy the loop is on the hands (batch 14) -->
      <EffortNote v-if="effort" :effort="effort" :stretch="stretch" @show="(frame) => emit('show', frame)" />
    </div>

    <ul class="rot-members" :aria-label="'Share of the team\'s DPS'">
      <li v-for="m in run.members" :key="m.name" class="rot-member" :data-test-rotation-member="m.name" :style="{ '--hue': hueOf(m.name) || undefined }">
        <MemberAvatar :app-key="m.appKey" :name="m.name" :hue="hueOf(m.name)" :size="36" />
        <div class="rot-member__words">
          <p class="rot-member__top">
            <span class="rot-member__name rv-hue-text">{{ m.name }}</span>
            <span class="rot-member__quiet">S{{ m.sequence }} R{{ m.refinement }}</span>
            <span v-if="!m.owned" class="plus-tag plus-tag--warn" :title="notYoursTitle(m)" data-test-rotation-not-owned>not yours</span>
            <span class="rot-member__share plus-num" :title="`${int(m.dps)} DPS of the team's ${int(run.total)}`">{{ Math.round(m.share * 100) }}%<span class="rot-member__quiet"> of DPS</span></span>
          </p>
          <span class="rot-member__bar" aria-hidden="true"><span class="rv-hue-dot" :style="{ width: `${Math.round(m.share * 100)}%` }"></span></span>
          <p class="rot-member__quiet rot-member__gear" :title="`${sonataText(m.echo)} · ${m.mainStats} · ${m.spread}`">
            {{ m.weapon }}<template v-if="m.weaponApproximated"> (stand-in: your weapon is not on this loadout's list)</template>, {{ sonataText(m.echo) }}
          </p>
          <p v-if="offOf(m.appKey)" class="rot-member__quiet" data-test-rotation-off>{{ offOf(m.appKey) }}</p>
        </div>
      </li>
    </ul>
    <!-- Riley scores a Tune Break slot beside the members: its part of the DPS, so the shares above add up -->
    <p v-for="r in rest" :key="r.name" class="rot-member__quiet" data-test-rotation-share-rest>
      {{ r.name }}: {{ Math.round(r.share * 100) }}% of team DPS ({{ int(r.dps) }}), dealt by the team, not by one member.
    </p>

    <div class="rot-team__picks">
      <label v-if="variants.length > 1" class="rot-team__pick">
        <span>Loadout</span>
        <select class="select select-bordered" :value="teamKey ?? ''" data-test-rotation-variant @change="emit('variant', ($event.target as HTMLSelectElement).value)">
          <option v-for="v in variants" :key="v.teamKey" :value="v.teamKey" :disabled="v.status !== 'ok'">
            {{ v.label }}{{ v.total != null ? ` · ${int(v.total)} DPS` : " · no build" }}
          </option>
        </select>
      </label>
      <div class="rot-team__pick">
        <span>Substats <InfoPop id="rot-subs" label="What the substats are"><p><b>My echoes</b>: the echoes you wear, with their sets, main stats and substats. Where wuwa_calc has no build with them, the nearest one it has, and the line under the resonator says so.</p><p class="mt-2"><b>Standard</b>: the best set for the team with wuwa_calc's ChemX32 substats, 32 rolls spread the usual way.</p><p class="mt-2"><b>High Invest</b>: wuwa_calc's spread for echoes farmed much longer.</p></InfoPop></span>
        <SegControl :model-value="subs" :options="SPREADS" label="Substats" data-test-rotation-subs @update:model-value="(v: SubsMode) => emit('subs', v)" />
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { RunLite, RunMember, SubsMode } from "../engine/rileyRun";
import { runRange } from "../critLuck/runRange";
import { rangeSentence } from "../critLuck/format";
import { sonataText } from "../echoPlan/catalog";
import { shareRest } from "./shares";
import type { Busiest, Effort } from "./effort";
import { fmtInt } from "../display/format";
import InfoPop from "../ui/InfoPop.vue";
import SectionHead from "../ui/SectionHead.vue";
import SegControl, { type SegOption } from "../ui/SegControl.vue";
import EffortNote from "./EffortNote.vue";
import MemberAvatar from "./MemberAvatar.vue";
import { wornOffLines } from "../engine/wornWords";
import type { WornOff } from "../engine/wornPicks";
import type { Variant } from "./useRotationRun";

const props = defineProps<{ run: RunLite; hues: Map<string, string>; variants: Variant[]; teamKey: string | null; subs: SubsMode; exactRow: boolean; off?: WornOff[][]; effort?: Effort | null; /** the busiest five seconds */ stretch?: Busiest | null }>();
const emit = defineEmits<{ subs: [SubsMode]; variant: [string]; /** a frame to show on the cue card */ show: [number] }>();

const SPREADS = [
  { value: "mine", label: "My echoes" },
  { value: "standard", label: "Standard" },
  { value: "high", label: "High Invest" },
].map((s) => ({ ...s, attrs: { "data-test-rotation-subs-option": s.value } })) as Array<SegOption<SubsMode>>;

/** what the member wears that the run could not, in a line; one who is not set up has the "not yours" tag instead */
const off = computed(() => new Map(wornOffLines(props.run.members.map((m, i) => ({ appKey: m.appKey, off: m.owned ? props.off?.[i] : [] }))).map((l) => [l.appKey, l.text])));
const offOf = (appKey: string): string => off.value.get(appKey) ?? "";
const hueOf = (name: string): string => props.hues.get(name) ?? "";
/** report slots beyond the members ("Tune Break") and their share of the team DPS */
const rest = computed(() => shareRest(props.run));
const int = (n: number): string => fmtInt(n);
const origin = computed(() => (props.exactRow ? "As in the Team rankings row you opened, not at your account." : props.subs === "mine" && props.run.members.some((m) => m.spread === "My build") ? "wuwa_calc's figures at your sequences and weapons, on the echoes you wear." : "wuwa_calc's figures at your sequences and weapons."));
/** one run's DPS, crit by crit: "8 runs in 10 land between 82,412 and 91,230 DPS" (null for a run without crit data) */
const range = computed(() => runRange(props.run));
const rangeLine = computed(() => (range.value ? rangeSentence(range.value, int, "DPS") : null));
const rangeTitle = computed(() =>
  range.value
    ? `Each of the run's ${range.value.hits} hits crits or not at its own Crit Rate (${range.value.rolls} of them could go either way). Average ${int(range.value.mean)} DPS, typical swing ±${int(range.value.sd)}. Enemy actions, dodges and your timing are not in it.`
    : undefined,
);
/** what the run wore for a member the account lacks (read off the run: a /rankings row keeps its own S / R) */
const notYoursTitle = (m: RunMember): string =>
  `Not on your account: ${props.exactRow ? "the row you opened runs" : "wuwa_calc runs"} ${m.name} at S${m.sequence} with ${m.weapon} R${m.refinement}`;
</script>
