<template>
  <!-- Wuthering Tools+: the pull advisor — the featured 5★s on the running banners, priced in Astrite from your pity and
       scored by the app's engine on your own builds. Engine and simulator numbers only. -->
  <div class="convene-advisor" data-test-convene-advisor>
    <header class="mb-5 flex flex-wrap items-end gap-x-4 gap-y-3">
      <!-- phones: the intro takes the whole row and Score again sits under it (a 0 basis squeezed the text beside it) -->
      <div class="min-w-0 flex-1 max-sm:basis-full">
        <h1 class="plus-h1">Pull advisor</h1>
        <p class="plus-section-sub">What the next copy on each banner adds to your builds, and what it costs from your pity.</p>
      </div>
      <!-- when this answer was scored: kept in this browser for exactly these builds and banners (advisorSaved.ts) -->
      <RunStatus
        v-if="!noBanner"
        :state="running ? 'working' : error ? 'failed' : scoredAt != null ? 'fresh' : 'idle'"
        verb="Scored"
        busy-verb="Scoring"
        :at="scoredAt"
        :title="scoredTitle"
        :again="SCORE_AGAIN"
        :disabled="!targets.length"
        :state-attrs="{ 'data-test-convene-advisor-scored': '' }"
        :again-attrs="{ 'data-test-convene-advisor-rescore': '' }"
        @again="score(true)" />
    </header>

    <!-- how far the player's pulls reach, and the pity they start from -->
    <div class="mb-5 grid grid-cols-1 items-start gap-3 lg:grid-cols-2">
      <ConvenePullPlan :targets="targets" :pity="pityByPool" />
      <section v-if="!noBanner" data-test-convene-advisor-inputs class="rounded-box border border-base-content/5 bg-base-200 p-4">
        <div class="mb-2 flex flex-wrap items-baseline gap-2">
          <h2 class="font-semibold">Your pity</h2>
          <span class="text-xs text-base-content/60">{{ hasHistory ? "Read from My pulls. Change it to try another state." : "Type it in, or import your history under My pulls." }}</span>
          <button v-if="!hasHistory" type="button" class="link link-primary ml-auto text-xs" data-test-convene-advisor-import @click="emit('go', 'pulls')">Import my pulls</button>
        </div>
        <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div v-for="p in pityPools" :key="p.type" class="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg bg-base-100/55 px-3 py-2" :data-test-convene-advisor-pity="p.type">
            <span class="w-full text-sm font-medium">{{ p.name }}</span>
            <label class="flex items-center gap-1.5 text-sm">
              <span class="text-base-content/60">pity</span>
              <input
                type="number"
                min="0"
                max="79"
                class="input input-bordered input-xs w-16 tabular-nums"
                :value="p.state.pity"
                data-test-convene-advisor-pity-input
                @change="setPity(p.type, { pity: Number(($event.target as HTMLInputElement).value), guaranteed: p.state.guaranteed })" />
            </label>
            <label v-if="!p.alwaysFeatured" class="flex cursor-pointer items-center gap-1.5 text-sm">
              <input
                type="checkbox"
                class="checkbox checkbox-xs"
                :checked="p.state.guaranteed"
                data-test-convene-advisor-guaranteed
                @change="setPity(p.type, { pity: p.state.pity, guaranteed: ($event.target as HTMLInputElement).checked })" />
              <span>guaranteed</span>
            </label>
            <span class="ml-auto text-[0.7rem] text-base-content/50">
              <template v-if="p.source === 'typed' && p.fromHistory">
                edited · <button type="button" class="link" @click="clearPity(p.type)">use my history</button>
              </template>
              <template v-else-if="p.source === 'history'">
                from your history<template v-if="p.note"> · <span class="text-warning" :title="p.noteTitle">{{ p.note }}</span></template>
              </template>
              <template v-else>{{ p.source === "typed" ? "typed" : hasHistory ? "no history: 0" : "" }}</template>
            </span>
          </div>
        </div>
      </section>
    </div>

    <!-- over the banners it speaks of: under the page's title it stood between the player and the pulls they have -->
    <p v-if="!noBanner" class="plus-section-sub mb-3" data-test-convene-advisor-source>Only banners in Kuro's news are listed. A new resonator's or weapon's own banner is often missing there, and is then not scored here.</p>

    <!-- between banners (journeys-06): with Kuro's feed down only the copy saved with the app is known, so "no banner is
         running" would be a guess. The question a player has here, who to pull next, is Roster value's -->
    <EmptyState
      v-if="noBanner"
      :title="feed?.error ? 'The running banners are not known yet' : 'Kuro\'s news lists no running banner'"
      :text="feed?.error ? 'Kuro\'s news did not answer. The banners are scored here once it does.' : 'Meanwhile, Roster value says what each resonator you do not have would add.'"
      data-test-convene-advisor-none>
      <template #actions>
        <RouterLink to="/roster-value" class="plus-btn plus-btn--primary" data-test-convene-advisor-roster-value>See who would add most to your account</RouterLink>
      </template>
    </EmptyState>

    <WorkStatus :busy="running" busy-text="Scoring the banners on your builds" :done-text="error || noBanner ? '' : 'The banners are scored'" />
    <div v-if="running" class="mb-4 rounded-box bg-base-200 p-3" data-test-convene-advisor-progress>
      <div class="flex items-center gap-2 text-sm"><span class="loading loading-spinner loading-sm text-primary"></span> Scoring {{ progress.label }} ({{ Math.min(progress.done + 1, progress.total) }}/{{ progress.total }}) on your builds…</div>
      <progress class="progress progress-primary mt-2 w-full" aria-label="Banners scored" :value="progress.done" :max="progress.total || 1"></progress>
    </div>
    <Notice v-if="error" tone="error" title="The banners could not be scored" :summary="error" role="alert" class="mb-4" />

    <template v-if="rows.length && !running">
      <!-- the headline -->
      <div class="summary mb-5" data-test-convene-advisor-summary>
        <svg viewBox="0 0 24 24" class="size-5 shrink-0 text-primary" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M12 3l1.9 4.9L19 9.8l-5.1 1.9L12 16.6l-1.9-4.9L5 9.8l5.1-1.9L12 3zM18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8.8-2z" />
        </svg>
        <p class="text-sm leading-relaxed">{{ summary }}</p>
      </div>

      <ConveneCompareNew v-if="compareOn && newKeys.length > 1" class="mb-5" :keys="newKeys" :cost-of="costOf" />

      <ol class="grid grid-cols-1 gap-3" data-test-convene-advisor-rows>
        <li
          v-for="r in rows"
          :key="r.target.id"
          class="adv-row"
          :class="{ 'adv-row--muted': r.rank == null, 'adv-row--focus': focusId === r.target.id }"
          :data-test-convene-advisor-row="r.target.item.name"
          :data-target-id="r.target.id"
          :data-status="r.status"
          :aria-current="focusId === r.target.id ? 'true' : undefined">
          <div class="adv-row__head">
            <div class="adv-rank" :class="r.rank === 1 ? 'adv-rank--top' : ''">{{ r.rank != null ? `#${r.rank}` : "—" }}</div>
            <div class="relative shrink-0">
              <ConveneItemIcon :name="r.target.item.name" :item-key="r.target.item.key" :kind="r.target.kind" size="lg" />
              <ConveneItemIcon
                v-if="r.target.kind === 'weapon' && r.characterKey"
                :name="r.characterName ?? ''"
                :item-key="r.characterKey"
                kind="resonator"
                size="xs"
                class="absolute -bottom-1 -right-1 ring-2 ring-base-200" />
            </div>
            <div class="min-w-0 flex-1">
              <div class="line-clamp-2 break-words font-semibold leading-tight sm:truncate">
                <template v-if="r.status === 'ok' && r.steps[0]">{{ headline(r) }}</template>
                <template v-else>{{ r.target.item.name }}</template>
              </div>
              <div class="text-xs text-base-content/60 sm:truncate" :title="r.status === 'ok' ? (r.rotation ?? undefined) : undefined">
                <template v-if="r.status === 'ok'">
                  {{ r.target.kind === "weapon" ? `${r.characterName} uses ${r.current}` : `you have ${r.current}` }} · best rotation: {{ shortRotation(r.rotation) }}
                </template>
                <template v-else>{{ r.target.bannerLabel ?? r.target.bannerTitle ?? "" }} · {{ r.target.kind === "weapon" ? "weapon" : "resonator" }}</template>
              </div>
            </div>
            <div v-if="r.status === 'ok' && r.steps[0]" class="adv-metrics">
              <div class="adv-metric">
                <div class="adv-metric__value" :class="r.steps[0].gain > 0.0005 ? 'text-success' : 'text-base-content/60'" data-test-convene-advisor-gain>{{ fmtGain(r.steps[0].gain) }}</div>
                <div class="adv-metric__label" :title="`${r.characterName}'s own rotation damage, enemy level 100; team buffs not counted`">
                  of {{ r.characterName }}'s own damage<template v-if="r.steps[0].low"> · stats only {{ fmtGain(r.steps[0].low.gain) }}</template>
                </div>
              </div>
              <div class="adv-metric">
                <div class="adv-metric__value">{{ fmtK(r.steps[0].cost.meanAstrite) }}</div>
                <div class="adv-metric__label">Astrite expected</div>
              </div>
              <div class="adv-metric adv-metric--key">
                <div class="adv-metric__value" data-test-convene-advisor-per1k>{{ r.steps[0].perThousand.toFixed(2) }}%</div>
                <div class="adv-metric__label">per 1k Astrite</div>
              </div>
            </div>
          </div>

          <ConvenePlaysWith v-if="r.target.kind === 'resonator' && r.characterKey && r.status !== 'maxed'" :character-key="r.characterKey" />
          <template v-if="r.status === 'ok' && r.steps[0]">
            <div class="adv-bar" aria-hidden="true"><div :style="{ width: `${Math.max(2, (r.steps[0].perThousand / bestPerThousand) * 100)}%` }"></div></div>
            <p v-if="gainDamageText(r, r.steps[0])" class="mt-2 text-xs text-base-content/70" data-test-convene-advisor-abs>
              That is <b class="text-base-content">{{ gainDamageText(r, r.steps[0]) }}</b> damage per rotation for {{ r.characterName }} (now {{ damageText(r.baseDamage!) }} on {{ shortRotation(r.rotation) }}).
              <template v-if="supportNote(r, rows)">{{ supportNote(r, rows) }}</template>
            </p>
            <p class="mt-2 text-xs text-base-content/60">
              About {{ fmtInt(r.steps[0].cost.meanPulls) }} pulls on average from your pity: half of players get it within {{ r.steps[0].cost.p50Pulls }}, nine in ten within
              {{ r.steps[0].cost.p90Pulls }}<template v-if="r.steps[0].chance != null">; <b class="text-base-content">{{ fmtChance(r.steps[0].chance) }}</b> with the pulls you will have by {{ reachDay(r.target) }}</template>.
              <template v-if="r.note"> {{ capitalize(r.note) }}.</template>
            </p>
            <div class="mt-2 flex flex-wrap items-center gap-2">
              <button type="button" class="plus-btn plus-btn--ghost" :aria-expanded="open[r.target.id] === true" :data-test-convene-advisor-ladder-toggle="r.target.item.name" @click="open[r.target.id] = !open[r.target.id]">
                {{ open[r.target.id] ? "Hide" : "Show" }} every step to {{ r.target.kind === "weapon" ? "R5" : "S6" }}
              </button>
              <button type="button" class="plus-btn plus-btn--ghost" :data-test-convene-advisor-simulate="r.target.item.name" @click="simulate(r, r.steps[0])">Odds for {{ r.steps[0].label }} in the simulator</button>
              <!-- a weapon row: the same signature on /weapons, every refinement on that build -->
              <RouterLink
                v-if="r.target.kind === 'weapon' && r.characterKey"
                :to="{ path: '/weapons', query: { focus: r.characterKey } }"
                class="plus-btn plus-btn--ghost"
                :data-test-convene-advisor-weapons="r.target.item.name">
                {{ r.characterName }} in Weapon value
              </RouterLink>
            </div>
            <div v-if="open[r.target.id]" class="mt-2 overflow-x-auto" :data-test-convene-advisor-ladder="r.target.item.name">
              <table class="table table-xs ladder">
                <thead>
                  <tr>
                    <th>Step</th>
                    <th class="text-right">Copies</th>
                    <th class="text-right">Damage</th>
                    <th class="text-right">Astrite (avg)</th>
                    <th class="text-right">9 in 10 within</th>
                    <th class="text-right">% per 1k</th>
                    <th class="text-right" title="the gain of this step over the one before, per 1,000 extra Astrite">this step, per 1k</th>
                    <th v-if="r.steps[0].chance != null" class="text-right">By {{ reachDay(r.target) }}</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="s in r.steps" :key="s.label">
                    <td class="font-medium">{{ s.label }}</td>
                    <td class="text-right tabular-nums">{{ s.copies }}</td>
                    <td class="text-right tabular-nums" :class="s.gain > 0.0005 ? 'text-success' : 'text-base-content/60'">{{ fmtGain(s.gain) }}</td>
                    <td class="text-right tabular-nums">{{ fmtK(s.cost.meanAstrite) }}</td>
                    <td class="text-right tabular-nums">{{ s.cost.p90Pulls }} pulls</td>
                    <td class="text-right tabular-nums">{{ s.perThousand.toFixed(2) }}%</td>
                    <td class="text-right tabular-nums">{{ s.marginalPerThousand.toFixed(2) }}%</td>
                    <td v-if="s.chance != null" class="text-right tabular-nums">{{ fmtChance(s.chance) }}</td>
                    <td class="text-right"><button type="button" class="link link-hover text-xs" @click="simulate(r, s)">odds</button></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </template>

          <p v-else class="mt-2 text-sm text-base-content/70" :data-test-convene-advisor-status="r.status">
            <template v-if="r.status === 'not-owned'">
              {{ r.target.kind === "weapon" ? `${r.characterName}, whose signature this is, isn't` : `${r.characterName ?? r.target.item.name} isn't` }} in your account.
              Scoring {{ r.target.kind === "weapon" ? "it" : "a resonator you don't own" }} would need a made-up S0 build, so the advisor leaves it out.
              <RouterLink to="/rankings" class="link link-primary" data-test-convene-advisor-rankings>See {{ r.characterName ?? r.target.item.name }} in Team rankings</RouterLink>
            </template>
            <template v-else-if="r.status === 'not-set-up'">
              {{ r.characterName }} is in your calculator without a weapon, so there's no build to score.
              <button type="button" class="link link-primary" @click="openInCalculator(r.characterKey)">Set {{ r.characterName }} up</button>
            </template>
            <template v-else-if="r.status === 'maxed'">{{ r.target.kind === "weapon" ? `${r.characterName} already has it at R5` : `You already have ${r.characterName} at S6` }}, so another copy adds no damage.</template>
            <template v-else-if="r.status === 'no-owner'">No resonator in the app lists this as a signature weapon, so there's no build to score it on.</template>
            <template v-else-if="r.status === 'not-in-app'">The calculator doesn't have this item yet.</template>
            <template v-else>Couldn't score this one{{ r.note ? `: ${r.note}` : "" }}.</template>
          </p>
          <!-- a featured resonator the account lacks, or has only opened: wuwa_calc can say what one copy would add (newResonator.ts) -->
          <ConveneNewResonator
            v-if="isNewResonator(r)"
            :character-key="r.characterKey!"
            :name="r.characterName ?? r.target.item.name" />
        </li>
      </ol>
    </template>

    <!-- for everyone at once, not only who is on a banner -->
    <p v-if="!noBanner" class="plus-section-sub mt-4">
      <RouterLink to="/roster-value" class="plus-link" data-test-convene-advisor-roster-value>See who would add most to your account</RouterLink>, on a banner or not.
    </p>

    <Fold card class="mt-6" data-test-convene-advisor-assumptions>
      <ul class="convene-method">
        <li><b>Damage</b> is {{ OWN_ENGINE }} on your saved build, on the best rotation among your saved ones, the presets and the wuwa_calc loops, as on My roster rankings. Enemy: level 100, 20% resistance. It is one resonator's rotation damage, not a whole team's.</li>
        <li><b>A sequence</b> switches on that node and scores the same rotation again. <b>A signature weapon</b> you don't use yet is shown with its passive at full stacks; "stats only" is the same weapon with the passive off. A refinement of the weapon you use keeps your own passive settings.</li>
        <li><b>Cost</b> uses the odds page's pity curve (about 54.1 pulls to any 5★, 81.15 to a featured one from zero), your pity and guarantee, and a 50/50 on every later copy of a resonator. 160 Astrite a pull. The average is exact.</li>
        <li><b>The pulls you will have</b> are your Astrite and Lunite plus the steady income until that day (the lines under "Where they come from"), 160 each, and the tides of that kind. A row's chance is for that step alone; the chances under "In this order" are for one wish after another.</li>
        <li><b>Plays best with</b> is the strongest of Riley's standard teams with that resonator, for one you own the strongest you can field. Your own builds can put another team first.</li>
        <li><b>Not counted:</b> 4★s, Afterglow Coral and the Wavebands it buys, what a copy does for teammates, and anything that is not damage. For a resonator you don't own, <b>Check … on my account</b> asks wuwa_calc what one copy would add to your teams, in its own DPS.</li>
      </ul>
    </Fold>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, toRaw, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useCharacterStore } from "../../../stores/character";
import { useInventoryStore } from "../../../stores/inventory";
import { useTeamRotationsStore } from "../../../stores/teamRotations";
import { fmtDateTime } from "../../display/format";
import { OWN_ENGINE, SCORE_AGAIN } from "../../display/terms";
import WorkStatus from "../../display/WorkStatus.vue";
import { onAccountAdopted } from "../../storage/crossTabSync";
import { useBeta } from "../../beta/useBeta";
import EmptyState from "../../ui/EmptyState.vue";
import Fold from "../../ui/Fold.vue";
import Notice from "../../ui/Notice.vue";
import RunStatus from "../../ui/RunStatus.vue";
import { adviceKey, adviceLines, poolPityNow, readSavedAdvice, writeSavedAdvice } from "../advisorSaved";
import { refinementOf, sequenceOf } from "../../myRankings/rankRoster";
import { scoreAdvisorTargets } from "../advisorEngine";
import { adviceSummary, advisorTargets, chanceWithin, damageText, featuredCost, gainDamageText, priceAdvice, shortRotation, stepTitle, supportNote, type AdviceDamage, type AdviceRow, type AdviceStep, type AdviceTarget, type PoolPityInput } from "../advisor";
import { isNewResonator } from "../newResonator";
import { poolOf } from "../pools";
import type { ConveneTab, ManualPity } from "../prefs";
import ConveneItemIcon from "./ConveneItemIcon.vue";
import ConveneCompareNew from "./ConveneCompareNew.vue";
import ConveneNewResonator from "./ConveneNewResonator.vue";
import ConvenePlaysWith from "./ConvenePlaysWith.vue";
import ConvenePullPlan from "./ConvenePullPlan.vue";
import { useBannerFeed, useConveneHistory, useConvenePrefs, useNow } from "./useConvene";
import { fmtChance, fmtGain, fmtInt, fmtK, fmtServerTime } from "./format";
import { usePullPlan } from "./usePullPlan";
import type { ConvenePrefillRequest } from "./types";

const emit = defineEmits<{ prefill: [request: ConvenePrefillRequest]; go: [tab: ConveneTab] }>();

const router = useRouter();
const route = useRoute();
const characterStore = useCharacterStore();
const inventoryStore = useInventoryStore();
const teamStore = useTeamRotationsStore();
const prefs = useConvenePrefs();
const now = useNow();
const { feed, banners, feedLoading, load } = useBannerFeed();
const { pity: historyPity, hasPulls } = useConveneHistory();

const targets = computed(() => advisorTargets(banners.value, now.value));
/** the feed was read and nothing it lists is running */
const noBanner = computed(() => !targets.value.length && banners.value.length > 0 && !feedLoading.value);
const hasHistory = computed(() => hasPulls.value);

// ── pity per pool ──
const pityPools = computed(() => {
  const types = [...new Set(targets.value.map((t) => t.poolType))].sort((a, b) => a - b);
  if (!types.length) types.push(1, 2);
  return types.map((type) => {
    const pool = poolOf(type);
    const hist = historyPity.value?.pools.find((p) => p.poolType === type) ?? null;
    const typed = prefs.value.manualPity[String(type)];
    const fromHistory: PoolPityInput | null = hist ? { pity: hist.pity5, guaranteed: hist.guaranteed === true } : null;
    const state: PoolPityInput = typed ?? fromHistory ?? { pity: 0, guaranteed: false };
    // a history that starts mid-count: the counter is a minimum and the 50/50 state unread until a 5★ settles them
    const note = !hist ? null : hist.pity5LowerBound ? (hist.guaranteeKnown ? "pity is a minimum" : "minimum · 50/50 unknown") : !hist.guaranteeKnown ? "50/50 unknown" : null;
    return {
      type,
      name: pool ? `${pool.short} pool` : `Pool ${type}`,
      alwaysFeatured: pool?.alwaysFeatured ?? false,
      state,
      source: typed ? "typed" : fromHistory ? "history" : "none",
      fromHistory: fromHistory != null,
      note,
      noteTitle: "Kuro keeps six months of pulls and your history has no 5★ on this pool yet, so pulls from before the window are missing. Type your real pity if you know it.",
    };
  });
});

const pityByPool = computed(() => {
  const out: Record<number, PoolPityInput> = {};
  // the same reading /today uses to tell whether a saved line's per-1,000 figure is still this pity's (advisorSaved.ts)
  for (const p of pityPools.value) out[p.type] = poolPityNow(p.type, historyPity.value?.pools, prefs.value.manualPity);
  return out;
});

function setPity(type: number, v: ManualPity): void {
  const pity = Math.min(79, Math.max(0, Math.floor(Number(v.pity)) || 0));
  prefs.value = { ...prefs.value, manualPity: { ...prefs.value.manualPity, [String(type)]: { pity, guaranteed: v.guaranteed } } };
}

function clearPity(type: number): void {
  const manualPity = { ...prefs.value.manualPity };
  delete manualPity[String(type)];
  prefs.value = { ...prefs.value, manualPity };
}

/** the plan's pulls and day: every row's chance stands on them */
const { plan, have, astriteFor, pullsFor, end: planEnd, offsetHours } = usePullPlan(targets);
const reachDay = (t: AdviceTarget): string => fmtServerTime(Math.min(t.endMs, planEnd.value.endMs), offsetHours.value, { time: false });

// ── scoring (main thread, yielding — the same pieces /my-rankings runs) ──
const damage = ref<AdviceDamage[]>([]);
const running = ref(false);
const error = ref<string | null>(null);
const progress = ref({ done: 0, total: 0, label: "" });
const open = reactive<Record<string, boolean>>({});

/** when the damage on screen was scored (a saved answer keeps its own time); null before any answer */
const scoredAt = ref<number | null>(null);
/** the key the damage on screen was scored for */
let shownKey: string | null = null;
let runId = 0;

/** everything the damage side reads: the account (ranking fingerprint) and the featured items on the running banners */
function accountKey(): string {
  return adviceKey({
    characters: toRaw(characterStore.characters) ?? {},
    echoes: toRaw(inventoryStore.echoes) ?? [],
    teams: toRaw((teamStore as unknown as { teams?: unknown }).teams) ?? [],
    targets: targets.value,
  });
}

const scoredTitle = computed(() =>
  scoredAt.value == null ? undefined : `Scored on ${fmtDateTime(scoredAt.value)} on your builds as they are now. Shown without scoring again because nothing it reads has changed since; press ${SCORE_AGAIN} for a fresh one.`,
);

async function score(force = false): Promise<void> {
  if (!targets.value.length) {
    damage.value = [];
    scoredAt.value = null;
    shownKey = null;
    return;
  }
  const key = accountKey();
  const id = ++runId;
  running.value = false; // a run before this one no longer answers: the two ways out below would leave it counting
  if (!force) {
    if (shownKey === key && damage.value.length) return;
    const hit = await readSavedAdvice(key);
    if (id !== runId) return;
    if (hit) {
      damage.value = hit.damage;
      scoredAt.value = hit.scoredAt;
      shownKey = key;
      return;
    }
  }
  running.value = true;
  error.value = null;
  progress.value = { done: 0, total: targets.value.length, label: targets.value[0]?.item.name ?? "" };
  try {
    const result = await scoreAdvisorTargets(
      {
        targets: targets.value,
        characters: (toRaw(characterStore.characters) ?? {}) as Record<string, any>,
        echoes: (toRaw(inventoryStore.echoes) ?? []) as any[],
      },
      { onProgress: (done, total, label) => id === runId && (progress.value = { done, total, label }) },
    );
    if (id !== runId) return;
    damage.value = result;
    scoredAt.value = Date.now();
    shownKey = key;
  } catch (e) {
    if (id === runId) error.value = `The engine stopped: ${e instanceof Error ? e.message : String(e)}`;
  } finally {
    if (id === runId) running.value = false;
  }
}

onMounted(async () => {
  void score();
  await load({ revalidate: true });
});
watch(
  () => targets.value.map((t) => t.id).join("|"),
  () => void score(),
);
// another tab changed the account: the answer, "scored on your builds as they are now", follows it
onAccountAdopted(() => {
  if (accountKey() !== shownKey) void score();
});

const rows = computed<AdviceRow[]>(() =>
  damage.value.length ? priceAdvice(targets.value, damage.value, { pity: pityByPool.value, pullsFor }) : [],
);
const summary = computed(() => adviceSummary(rows.value));

// ── the featured resonators the account lacks, side by side (beta) ──
const compareOn = useBeta("compareNew");
const newRows = computed(() => rows.value.filter(isNewResonator));
const newKeys = computed(() => [...new Set(newRows.value.map((r) => r.characterKey!))].sort());
function costOf(key: string): string | null {
  const target = newRows.value.find((r) => r.characterKey === key)?.target;
  if (!target) return null;
  const state = pityByPool.value[target.poolType] ?? { pity: 0, guaranteed: false };
  const cost = featuredCost({ alwaysFeatured: target.alwaysFeatured, ...state, copies: 1 });
  return `${fmtInt(cost.meanPulls)} pulls on average, ${fmtChance(chanceWithin(cost, pullsFor(target)))} by ${reachDay(target)}.`;
}

// keep the answer (and its lines as priced now) whenever it or the pity / budget on screen changes; an answer with a
// target that failed to score is kept for this visit only, so the next one scores again
watch(rows, (list) => {
  if (!list.length || running.value || !shownKey || scoredAt.value == null) return;
  if (list.some((r) => r.status === "error")) return;
  writeSavedAdvice(
    {
      key: shownKey,
      damage: toRaw(damage.value),
      lines: adviceLines(list),
      pricedAt: { pity: { ...pityByPool.value }, budgetAstrite: prefs.value.budgetAstrite ?? null },
      scoredAt: scoredAt.value,
    },
  );
});

// ?focus=<target id> (from /today's Banners card, /weapons' banner chip): scroll to that row and mark it, once per id
const focusId = computed(() => (typeof route.query.focus === "string" ? route.query.focus : null));
let focused: string | null = null;
watch(
  [focusId, () => rows.value.some((r) => r.target.id === focusId.value)],
  async ([focus, ready]) => {
    if (!focus || !ready || focused === focus) return;
    focused = focus;
    await nextTick();
    // after the router's own scroll to the top of a new page (the pattern of /weapons?focus=)
    setTimeout(() => {
      const el = document.querySelector(`[data-target-id="${CSS.escape(focus)}"]`);
      if (!el) return;
      const reduce = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 96, behavior: reduce ? "auto" : "smooth" });
    }, 120);
  },
  { immediate: true },
);
const bestPerThousand = computed(() => Math.max(0.0001, ...rows.value.filter((r) => r.rank != null).map((r) => r.steps[0]?.perThousand ?? 0)));

const headline = (r: AdviceRow): string => stepTitle(r, r.steps[0]!);

const capitalize = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** what the simulator needs to show the odds of reaching `step` from where the account is */
function simulate(r: AdviceRow, step: AdviceStep): void {
  const chars = toRaw(characterStore.characters) as Record<string, any>;
  const state = pityByPool.value[r.target.poolType] ?? { pity: 0, guaranteed: false };
  const mode = r.target.kind === "weapon" ? "weapon" : "character";
  let owned = -1;
  if (r.target.kind === "resonator" && r.characterKey && chars[r.characterKey]) owned = sequenceOf(chars[r.characterKey]);
  if (r.target.kind === "weapon" && r.characterKey && chars[r.characterKey]?.weapon === r.target.item.key) owned = refinementOf(chars[r.characterKey]) - 1;
  const targetIndex = Math.min(mode === "character" ? 6 : 5, owned + step.copies);
  const what = r.target.kind === "weapon" ? `${r.target.item.name} R${targetIndex + 1}` : `${r.characterName} S${targetIndex}`;
  // the same Astrite and Tides the row's chance stands on, each named: the simulator then says that chance too
  const astrite = astriteFor(r.target);
  const tides = r.target.kind === "weapon" ? plan.value.forging : plan.value.radiant;
  const toCome = astrite - have.value;
  const parts = [
    ...(have.value ? [`${fmtInt(have.value)} Astrite and Lunite you have`] : []),
    ...(toCome > 0 ? [`${fmtInt(toCome)} Astrite to come by ${reachDay(r.target)}`] : []),
    ...(tides ? [`${fmtInt(tides)} ${r.target.kind === "weapon" ? "Forging" : "Radiant"} ${tides === 1 ? "Tide" : "Tides"}`] : []),
  ];
  const counted = parts.length ? `Taken over from the Advisor: ${parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0]}.` : "Add your Astrite to see the chance.";
  emit("prefill", {
    prefill: { mode, startingPity: state.pity, guaranteedNextFeatured: mode === "character" && state.guaranteed, currentOwnedIndex: owned, targetIndex },
    note: `The simulator now aims for ${what} from pity ${state.pity}${mode === "character" ? (state.guaranteed ? " with the guarantee" : " on a 50/50") : ""}.`,
    counted,
    amounts: { astrite, wishes: tides },
  });
}

function openInCalculator(key: string | null): void {
  if (!key) return;
  characterStore.setActiveCharacter(key);
  void router.push("/");
}
</script>

<style scoped>
/* the simulator button names the step ("Odds for Firstlight's Herald R1 in the simulator"): on a phone at 130 % text
   it wraps inside the row instead of widening the page (as ConveneNewResonator's "Check <name> on my account") */
[data-test-convene-advisor-simulate] {
  max-width: 100%;
  height: auto;
  padding-block: 0.25rem;
  white-space: normal;
  text-align: left;
}
.summary {
  display: flex;
  gap: 0.75rem;
  align-items: flex-start;
  padding: 0.85rem 1rem;
  border-radius: var(--rounded-box, 1rem);
  background: linear-gradient(135deg, oklch(var(--p) / 0.12), oklch(var(--p) / 0.04));
  /* a neutral edge: a saturated primary border antialiases into odd hues at the corners on light themes */
  border: 1px solid oklch(var(--bc) / 0.1);
}
.adv-row {
  padding: 0.85rem 1rem;
  border-radius: var(--rounded-box, 1rem);
  background: oklch(var(--b2));
  border: 1px solid oklch(var(--bc) / 0.06);
}
.adv-row--muted {
  background: oklch(var(--b2) / 0.55);
}
/* the row a link from /today or /weapons opened: an outline, not a new colour */
.adv-row--focus {
  outline: 2px solid oklch(var(--p));
  outline-offset: 2px;
}
.adv-row__head {
  display: flex;
  align-items: center;
  gap: 0.85rem;
  flex-wrap: wrap;
}
.adv-rank {
  width: 2.4rem;
  flex-shrink: 0;
  text-align: center;
  font-weight: 700;
  font-size: 1.05rem;
  font-variant-numeric: tabular-nums;
  color: oklch(var(--bc) / 0.45);
}
.adv-rank--top {
  color: oklch(var(--p));
}
.adv-metrics {
  display: flex;
  gap: 1.1rem;
  flex-shrink: 0;
}
.adv-metric {
  min-width: 5.5rem;
  text-align: right;
}
.adv-metric__value {
  font-size: 1.15rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 1.2;
}
.adv-metric__label {
  font-size: 0.7rem;
  color: oklch(var(--bc) / 0.55);
}
.adv-metric--key .adv-metric__value {
  color: oklch(var(--p));
}
.adv-bar {
  margin-top: 0.7rem;
  height: 0.35rem;
  border-radius: 9999px;
  background: oklch(var(--bc) / 0.07);
  overflow: hidden;
}
.adv-bar > div {
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, oklch(var(--p) / 0.6), oklch(var(--p)));
}
.ladder th {
  font-weight: 500;
  white-space: nowrap;
}
/* phones: the three numbers drop under the name as one row of three */
@media (max-width: 639px) {
  .adv-row__head > .min-w-0 {
    flex: 1 1 0;
  }
  .adv-metrics {
    flex-basis: 100%;
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.75rem;
  }
  .adv-metric {
    min-width: 0;
    text-align: left;
  }
  .adv-rank {
    width: auto;
  }
}
</style>
