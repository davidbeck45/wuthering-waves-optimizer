<template>
  <section class="acc-hero" data-test-account-hero>
    <div class="acc-hero__lead" :style="leadStyle" data-test-account-hero-team>
      <div class="acc-hero__eyebrow" data-test-account-hero-eyebrow>Best team you can field<template v-if="status.state === 'running'"> · so far</template></div>
      <!-- Wuthering Tools+ (batch 21, cls): while the first team is being scored the card already has the finished card's
           shape (faces, figure, name, share bar, links) with placeholders where a figure will be, so the tiles and notices
           under it do not jump ~350 px when the first team lands (layout shift 0.159 at 412 px / 130 %). No figure shows
           before it exists: the placeholders are skeletons or invisible copies of fixed words. -->
      <template v-if="best || pending">
        <div class="acc-hero__team">
          <span class="acc-hero__faces">
            <template v-if="best"><CharacterAvatar v-for="m in shares" :id="m.id" :key="m.id" :size="44" :ring="m.color" dot /></template>
            <template v-else><span v-for="i in 3" :key="i" class="acc-hero__skeleton acc-hero__face-skel" aria-hidden="true"></span></template>
          </span>
          <div class="acc-hero__figure">
            <span v-if="best" class="acc-hero__value" data-test-account-hero-damage>{{ compact(best.avgDamage) }}</span>
            <span v-else class="acc-hero__value" aria-hidden="true"><span class="acc-hero__skeleton acc-hero__value-skel">{{ "\u00a0" }}</span></span>
            <span v-if="best" class="acc-hero__unit">per rotation<template v-if="best.dps"> · {{ compact(best.dps) }} DPS</template></span>
            <span v-else class="acc-hero__unit acc-hero__ghost" aria-hidden="true">per rotation</span>
            <span class="acc-hero__engine" data-test-account-hero-engine>this app's engine · your builds</span>
            <!-- whose rotation it is: the same three saved under Teams read another figure, on their own rotation -->
            <span class="acc-hero__engine" :class="{ 'acc-hero__ghost': !best }" :aria-hidden="best ? undefined : 'true'" data-test-account-hero-rotation>{{ rotationBasis(best?.source) }}</span>
          </div>
        </div>
        <div class="acc-hero__name">
          <PresetNameLabel v-if="best" :name="best.name" :source="best.source" :owned="owned" :max-chips="2" />
          <div v-else class="acc-hero__name-wait" data-test-account-hero-wait>
            <span class="acc-hero__wait-text">Scoring your teams… {{ status.done }} / {{ status.total || "…" }}</span>
          </div>
        </div>
        <div class="acc-hero__shares">
          <div class="acc-hero__bar" :class="{ 'acc-hero__skeleton': !best }" aria-hidden="true">
            <span v-for="m in shares" :key="m.id" :style="{ width: `${m.share * 100}%`, background: m.color }"></span>
          </div>
          <ul v-if="best" class="acc-hero__legend" aria-label="Share of the team's damage">
            <li v-for="m in shares" :key="m.id">
              <span class="acc-hero__swatch" :style="{ background: m.color }" aria-hidden="true"></span>{{ characterShortName(m.id) }}
              <b>{{ Math.round(m.share * 100) }}%</b>
            </li>
          </ul>
          <ul v-else class="acc-hero__legend acc-hero__ghost" aria-hidden="true"><li>{{ "\u00a0" }}</li></ul>
        </div>
        <div class="acc-hero__links">
          <template v-if="best">
            <!-- Wuthering Tools+ AI: the hero's number, explained by Claude with the team's figures attached -->
            <ExplainButton
              :request="() => (best ? explainTeamRank(best, { rank: 1, of: kpis.fieldable ?? 1, page: 'account' }) : null)"
              what="your best team's damage"
              test-id="account-hero"
              variant="outline"
              size="xs"
              label="Explain this team" />
            <!-- the same three in Riley's engine, on the player's own echoes (My builds) like /energy and /rotation, so the
                 row it lands on is the team as you built it; the bar's note there says why it still differs from this hero -->
            <RouterLink
              :to="{ path: '/rankings', hash: rankingsMineHash(best.characterIds, { subs: 'm' }) }"
              class="acc-hero__link"
              title="Riley31415's wuwa_calc engine at your sequences and weapons, on your own echoes (My builds). A different simulation from this app's engine, so its figure differs."
              data-test-account-hero-rankings>
              This team in wuwa_calc
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-3" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8" stroke-linecap="round" stroke-linejoin="round" /></svg>
            </RouterLink>
          </template>
          <!-- the two that need the team: invisible copies of the same size, so the links under them keep their place -->
          <span v-else class="acc-hero__ghost contents" aria-hidden="true" inert>
            <span class="wt-explain btn gap-1 btn-xs btn-outline wt-explain--outline">
              <svg viewBox="0 0 24 24" class="size-4 shrink-0" aria-hidden="true"></svg><span>Explain this team</span>
            </span>
            <span class="acc-hero__link">
              This team in wuwa_calc
              <svg viewBox="0 0 24 24" class="size-3" aria-hidden="true"></svg>
            </span>
          </span>
          <RouterLink :to="{ path: '/rankings', hash: rankingsMineHash() }" class="acc-hero__link" data-test-account-hero-rankings-best>
            wuwa_calc's best teams at my account
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-3" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8" stroke-linecap="round" stroke-linejoin="round" /></svg>
          </RouterLink>
          <!-- the link above reads another figure for this team: the reason, in words a phone can reach (no hover there) -->
          <details class="acc-hero__why" data-test-account-hero-why>
            <summary>Why does wuwa_calc read differently?</summary>
            <p>{{ WHY_ENGINES_DIFFER }}</p>
          </details>
          <!-- the calculator shows the same character with the player's own enemy and saved rotation, so the numbers
               differ: name the rotation and the enemy here -->
          <span v-if="kpis.strongest" class="acc-hero__strongest" :title="strongestTitle" data-test-account-hero-strongest>
            Strongest character: <b>{{ kpis.strongest.name }}</b> {{ compact(kpis.strongest.damage ?? 0) }} per rotation
            <span class="acc-hero__strongest-on">on {{ strongestRotation }} · enemy Lv 100</span>
          </span>
          <span v-else-if="pending" class="acc-hero__strongest acc-hero__ghost" aria-hidden="true">
            Strongest character<span class="acc-hero__strongest-wrap">{{ "\u00a0" }}</span><span class="acc-hero__strongest-on">{{ "\u00a0" }}</span>
          </span>
        </div>
      </template>
      <div v-else class="acc-hero__none">
        <span class="acc-hero__none-title">No team you can field yet</span>
        <span class="acc-hero__none-text">A team needs three characters with a weapon equipped.</span>
        <RouterLink to="/teams" class="acc-hero__link">Open Team Rotations</RouterLink>
      </div>
      <!-- Wuthering Tools+ share cards: the whole roster as one picture (src/sim/share/RosterShareButton.vue) -->
      <RosterShareButton v-if="kpis.owned" class="self-start" />
    </div>

    <div class="acc-hero__kpis">
      <div class="kpi" data-test-account-kpi="characters">
        <div class="kpi__label"><span class="max-md:hidden">Characters set up</span><span class="md:hidden">Set up</span></div>
        <div class="kpi__value">{{ kpis.owned }}<span class="kpi__of">/ {{ kpis.characters }}</span></div>
        <div class="kpi__meter"><span :style="{ width: ratio(kpis.owned, kpis.characters) }"></span></div>
        <div class="kpi__sub"><span class="max-md:hidden">{{ kpis.built }} fully built · weapon + 5 echoes</span><span class="md:hidden">with a weapon</span></div>
      </div>
      <div class="kpi" data-test-account-kpi="s6">
        <div class="kpi__label"><span class="max-md:hidden">At S6</span><span class="md:hidden">S6</span></div>
        <div class="kpi__value">{{ kpis.s6 }}<span class="kpi__of">/ {{ kpis.owned }}</span></div>
        <div class="kpi__meter kpi__meter--gold"><span :style="{ width: ratio(kpis.s6, kpis.owned) }"></span></div>
        <div class="kpi__sub"><span class="max-md:hidden">of your set-up characters</span><span class="md:hidden">of {{ kpis.owned }} set up</span></div>
      </div>
      <div class="kpi" data-test-account-kpi="r5">
        <div class="kpi__label"><span class="max-md:hidden">Weapon at R5</span><span class="md:hidden">R5</span></div>
        <div class="kpi__value">{{ kpis.r5 }}<span class="kpi__of">/ {{ kpis.owned }}</span></div>
        <div class="kpi__meter kpi__meter--gold"><span :style="{ width: ratio(kpis.r5, kpis.owned) }"></span></div>
        <div class="kpi__sub"><span class="max-md:hidden">worn weapons fully refined</span><span class="md:hidden">weapons at R5</span></div>
      </div>
      <div class="kpi" data-test-account-kpi="echoes">
        <div class="kpi__label"><span class="max-md:hidden">Echoes equipped</span><span class="md:hidden">Echoes</span></div>
        <div class="kpi__value">{{ kpis.echoes.equipped }}<span class="kpi__of">/ {{ kpis.echoes.total }}</span></div>
        <div class="kpi__meter"><span :style="{ width: ratio(kpis.echoes.equipped, kpis.echoes.total) }"></span></div>
        <div class="kpi__sub"><span class="max-md:hidden">of the echoes in your inventory</span><span class="md:hidden">equipped</span></div>
      </div>
      <div class="kpi" data-test-account-kpi="teams">
        <!-- the phone tile is too narrow for the whole label at 130 % text ("Teams you c…"); "Teams" alone read as the
             saved teams, which /my-rankings counts (batch 21, account-06) -->
        <div class="kpi__label"><span class="max-md:hidden">Teams you can field</span><span class="md:hidden">Fieldable</span></div>
        <div class="kpi__value">
          <!-- teams are scored after the characters: "…" until the first one lands, then "N so far" until the end -->
          <template v-if="kpis.fieldable !== null && !(status.state === 'running' && !kpis.fieldable)">{{ kpis.fieldable }}<span v-if="status.state === 'running'" class="kpi__of" data-test-account-kpi-sofar> so far</span></template>
          <span v-else class="kpi__dash">…</span>
        </div>
        <div class="kpi__meter kpi__meter--none"></div>
        <div class="kpi__sub" data-test-account-kpi-teams-sub>{{ teamsSubLine(kpis.fieldable, kpis.teamsFieldable) }}</div>
      </div>
      <div class="kpi" data-test-account-kpi="score">
        <div class="kpi__label"><span class="max-md:hidden">Avg Build Score</span><span class="md:hidden">Build Score</span></div>
        <div class="kpi__value">
          <template v-if="kpis.averageScore !== null">
            <span class="kpi__grade" :class="gradeClass">{{ averageGrade.grade }}</span>{{ Math.round(kpis.averageScore) }}<span class="kpi__of">%</span>
          </template>
          <span v-else class="kpi__dash">—</span>
        </div>
        <div class="kpi__meter"><span :style="{ width: `${Math.min(100, kpis.averageScore ?? 0)}%` }"></span></div>
        <div class="kpi__sub"><span class="max-md:hidden">substat quality of equipped echoes</span><span class="md:hidden">echo substats</span></div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
// Wuthering Tools+ — the /account hero: the strongest team the roster can field as the page's one big number, and the
// Account State as KPI tiles (set up, S6, R5, echoes, fieldable teams, the average of upstream's Build Score).
import { computed } from "vue";
import CharacterAvatar from "../display/CharacterAvatar.vue";
import PresetNameLabel from "../display/PresetNameLabel.vue";
import { characterMeta, characterShortName, elementColor } from "../display/names";
import { rankingsMineHash } from "./accountState";
import { WHY_ENGINES_DIFFER } from "../display/numberBasis";
import { parsePresetName } from "../presets/presetName";
import { memberShares } from "../myRankings/rows";
import { compact } from "../myRankings/format";
import { getGradeForSubstatScorePercent } from "../../echoes/rating";
import ExplainButton from "../ai/explain/ExplainButton.vue";
import RosterShareButton from "../share/RosterShareButton.vue";
import { explainTeamRank } from "../ai/explain/explainPayloads";
import { rotationBasis, teamsSubLine, type AccountKpis } from "./accountView";
import type { RunStatus } from "./useAccountData";

const props = defineProps<{ kpis: AccountKpis; status: RunStatus; owned: string[] }>();

const best = computed(() => props.kpis.bestTeam);
/** no team yet and the answer is still coming: the saved result being read ("idle", before the run starts: it used to
 *  say "No team you can field yet" for that second) or the run scoring. The card keeps the finished card's shape. */
const pending = computed(() => !best.value && (props.status.state === "running" || props.status.state === "idle"));
const strongestRotation = computed(() => parsePresetName(props.kpis.strongest?.rotation, { owned: props.owned }).title || "the best rotation");
const strongestTitle = computed(
  () =>
    `${props.kpis.strongest?.name ?? ""}'s best rotation: ${props.kpis.strongest?.rotation ?? "—"}. Average damage per rotation against a level 100 enemy with 20% resistance, the same target for every character here. The calculator uses your own enemy settings and saved rotation, so its number can differ.`,
);
const shares = computed(() => (best.value ? memberShares(best.value) : []));
const ratio = (n: number, of: number): string => `${of > 0 ? Math.min(100, (n / of) * 100) : 0}%`;
const averageGrade = computed(() => getGradeForSubstatScorePercent(props.kpis.averageScore ?? 0));
const gradeClass = computed(() => `kpi__grade--${averageGrade.value.color}`);
/** a wash of the main DPS's element colour behind the hero */
const leadStyle = computed(() => {
  const main = shares.value[0]?.id ?? props.kpis.strongest?.id ?? null;
  const color = elementColor(characterMeta(main)?.element);
  return { "--acc-hero-tint": color };
});
</script>

<style scoped>
.acc-hero {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.55fr);
  gap: 0.75rem;
}
.acc-hero__lead {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  min-width: 0;
  padding: 1rem 1.15rem 1rem;
  border-radius: 0.9rem;
  overflow: hidden;
  background:
    radial-gradient(28rem 14rem at 0% 0%, color-mix(in oklab, var(--acc-hero-tint) 12%, transparent), transparent 70%), /* 26 % put the links and chips under AA on six dark themes (3.97 : 1; batch 21, account-04) */
    radial-gradient(22rem 12rem at 100% 120%, oklch(var(--p) / 0.12), transparent 70%),
    oklch(var(--b2));
  box-shadow: inset 0 0 0 1px oklch(var(--bc) / 0.08);
}
.acc-hero__eyebrow,
.kpi__label {
  font-size: 0.62rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.07em;
  color: oklch(var(--bc) / 0.6);
}
.acc-hero__team {
  display: flex;
  align-items: center;
  gap: 0.9rem;
  min-width: 0;
}
.acc-hero__faces {
  display: inline-flex;
  gap: 0.35rem;
  flex-shrink: 0;
}
.acc-hero__figure {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.acc-hero__value {
  font-size: 3rem;
  font-weight: 650;
  line-height: 1;
  letter-spacing: -0.02em;
}
.acc-hero__unit {
  margin-top: 0.2rem;
  font-size: 0.75rem;
  color: oklch(var(--bc) / 0.6);
  white-space: nowrap;
}
.acc-hero__name {
  min-width: 0;
  font-size: 0.9rem;
}
.acc-hero__shares {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}
/* one bar split by member share, 2 px surface gaps between the fills */
.acc-hero__bar {
  display: flex;
  gap: 2px;
  height: 0.35rem;
  border-radius: 9999px;
  overflow: hidden;
}
.acc-hero__bar > span {
  display: block;
  height: 100%;
}
.acc-hero__legend {
  display: flex;
  flex-wrap: wrap;
  gap: 0.15rem 0.85rem;
  font-size: 0.72rem;
  color: oklch(var(--bc) / 0.7);
}
.acc-hero__legend li {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
}
.acc-hero__legend b {
  font-weight: 650;
  color: oklch(var(--bc) / 0.9);
}
.acc-hero__swatch {
  width: 0.55rem;
  height: 0.55rem;
  border-radius: 0.15rem;
}
.acc-hero__links {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem 1rem;
  margin-top: auto;
  font-size: 0.75rem;
}
.acc-hero__link {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  font-weight: 600;
  color: oklch(var(--p));
}
.acc-hero__link:hover {
  text-decoration: underline;
}
.acc-hero__why {
  flex-basis: 100%;
  color: oklch(var(--bc) / 0.75);
}
.acc-hero__why summary {
  cursor: pointer;
  font-weight: 600;
}
/* a 40 px tap target on a phone, as the plus pages' other small controls */
@media (max-width: 767px) {
  .acc-hero__why summary {
    min-height: 40px;
    padding-block: 0.55rem;
  }
}
.acc-hero__why p {
  margin-top: 0.2rem;
  line-height: 1.4;
}
.acc-hero__engine {
  display: block;
  font-size: 0.68rem;
  color: oklch(var(--bc) / 0.5);
}
.acc-hero__strongest {
  color: oklch(var(--bc) / 0.6);
}
.acc-hero__strongest b {
  font-weight: 650;
  color: oklch(var(--bc) / 0.85);
}
.acc-hero__strongest-on {
  display: block;
  font-size: 0.85em;
  color: oklch(var(--bc) / 0.5);
}
/* the placeholders of the card while its first team is scored: the same boxes as the finished card (em / px like it) */
.acc-hero__ghost {
  visibility: hidden;
}
.acc-hero__skeleton.acc-hero__face-skel {
  display: block;
  width: 44px;
  height: 44px;
  border-radius: 9999px;
}
.acc-hero__value-skel {
  display: inline-block;
  width: 3.2em;
  height: 1em;
  vertical-align: top;
}
/* the name and its chips take two lines here, three on a phone (the chips wrap) */
.acc-hero__strongest-wrap {
  display: none;
}
.acc-hero__name-wait {
  display: flex;
  align-items: flex-start;
  min-height: 2.7em;
}
.acc-hero__skeleton {
  border-radius: 0.5rem;
  background: linear-gradient(90deg, oklch(var(--bc) / 0.06), oklch(var(--bc) / 0.12), oklch(var(--bc) / 0.06));
  background-size: 200% 100%;
  animation: acc-hero-shimmer 1.2s linear infinite;
}
@keyframes acc-hero-shimmer {
  to {
    background-position: -200% 0;
  }
}
.acc-hero__wait-text,
.acc-hero__none-text {
  font-size: 0.78rem;
  color: oklch(var(--bc) / 0.6);
}
.acc-hero__none {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
}
.acc-hero__none-title {
  font-size: 1.1rem;
  font-weight: 650;
}
.acc-hero__kpis {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.6rem;
}
.kpi {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  /* beside the best team (1024 px and up) the tiles take the hero card's height: label at the top, the figure and its
     bar in the middle (.kpi__value / .kpi__sub auto margins), the line under it at the foot, so a tile does not stand
     half empty (the hero opens the page) */
  min-width: 0;
  padding: 0.7rem 0.85rem 0.75rem;
  border-radius: 0.8rem;
  background: oklch(var(--b2));
  box-shadow: inset 0 0 0 1px oklch(var(--bc) / 0.07);
}
.kpi__value {
  margin-top: auto; /* with the sub's own auto margin: the figure and its bar sit in the middle of a stretched tile */
  display: flex;
  align-items: baseline;
  gap: 0.3rem;
  font-size: 1.55rem;
  font-weight: 650;
  line-height: 1.15;
}
.kpi__sub {
  margin-top: auto;
}
.kpi__of {
  font-size: 0.8rem;
  font-weight: 600;
  color: oklch(var(--bc) / 0.5);
}
.kpi__dash {
  color: oklch(var(--bc) / 0.35);
}
.kpi__grade {
  align-self: center;
  margin-right: 0.15rem;
  padding: 0.05rem 0.4rem;
  border-radius: 0.35rem;
  font-size: 0.8rem;
  font-weight: 800;
  line-height: 1.4;
  color: oklch(var(--bc));
  background: oklch(var(--bc) / 0.1);
}
.kpi__grade--green {
  color: #fff;
  background: #047857;
}
.kpi__grade--blue {
  color: #fff;
  background: #2563eb;
}
.kpi__grade--purple {
  color: #fff;
  background: #9333ea;
}
.kpi__grade--gold {
  color: #1c1400;
  background: #eab308;
}
.kpi__grade--red {
  color: #fff;
  background: #dc2626;
}
/* the meter's track is a light step of its own fill */
.kpi__meter {
  height: 0.25rem;
  border-radius: 9999px;
  background: oklch(var(--p) / 0.16);
  overflow: hidden;
}
.kpi__meter > span {
  display: block;
  height: 100%;
  border-radius: 9999px;
  background: oklch(var(--p));
  transition: width 0.3s ease;
}
.kpi__meter--gold {
  background: rgb(224 172 70 / 0.18);
}
.kpi__meter--gold > span {
  background: #e0ac46;
}
.kpi__meter--none {
  background: transparent;
}
.kpi__sub {
  font-size: 0.7rem;
  color: oklch(var(--bc) / 0.55);
  /* up to two lines: at 1024 px the tiles are narrow and one line read "23 fully built · weapon + 5 e…"
     (2026-11-02 desktop audit, D17) */
  line-height: 1.3;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
}
@media (max-width: 1023px) {
  .acc-hero {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (max-width: 767px) {
  .acc-hero {
    gap: 0.5rem;
  }
  .acc-hero__lead {
    padding: 0.8rem 0.85rem;
    gap: 0.45rem;
  }
  .acc-hero__faces :deep(.wt-avatar) {
    width: 34px !important;
    height: 34px !important;
  }
  .acc-hero__skeleton.acc-hero__face-skel {
    width: 34px;
    height: 34px;
  }
  .acc-hero__name-wait {
    min-height: 4.2em;
  }
  /* the line takes two lines on a phone ("Strongest character: <name> <figure> per / rotation") */
  .acc-hero__strongest-wrap {
    display: block;
  }
  .acc-hero__team {
    gap: 0.6rem;
  }
  .acc-hero__value {
    font-size: 2rem;
  }
  .acc-hero__kpis {
    gap: 0.35rem;
  }
  .kpi {
    padding: 0.45rem 0.5rem 0.5rem;
    gap: 0.15rem;
    border-radius: 0.65rem;
  }
  .kpi__label {
    font-size: 0.55rem;
    letter-spacing: 0.04em;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .kpi__value {
    font-size: 1rem;
    flex-wrap: wrap;
    column-gap: 0.15rem;
    row-gap: 0;
  }
  .kpi__of {
    font-size: 0.6rem;
  }
  .kpi__grade {
    font-size: 0.6rem;
    padding: 0 0.25rem;
  }
  /* a short line under each figure, so a tile never reads as a bare "12/24" (they were hidden on phones) */
  .kpi__sub {
    font-size: 0.6rem;
    line-height: 1.2;
    white-space: normal;
    overflow-wrap: anywhere;
  }
}
</style>
