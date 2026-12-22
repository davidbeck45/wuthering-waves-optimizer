<template>
  <!-- Wuthering Tools+ /today: the endgame cycles — Tower of Adversity, Whimpering Wastes, the Endstate Matrix phase -->
  <section class="td-card" aria-labelledby="td-endgame-title" data-test-today-endgame>
    <div class="td-card__head">
      <h2 id="td-endgame-title" class="td-eyebrow">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 21V5l8-3 8 3v16M9 21v-5h6v5M9 9h.01M15 9h.01M9 13h.01M15 13h.01" /></svg>
        Endgame
      </h2>
    </div>

    <ul class="td-eg">
      <li v-for="c in t.cycles.value" :key="c.rule.id" class="td-eg__row" :data-test-today-cycle="c.rule.id">
        <div class="td-eg__top">
          <div class="min-w-0">
            <component :is="hasRoute(c.rule.link) ? RouterLink : 'span'" :to="c.rule.link ?? undefined" class="td-eg__name" :class="{ 'td-eg__name--link': hasRoute(c.rule.link) }">
              {{ c.rule.name }}
            </component>
            <div class="td-eg__detail">
              {{ c.rule.detail }}<template v-if="c.window?.season">
                · <span class="whitespace-nowrap" data-test-today-nowrap>Season {{ c.window.season }}</span></template
              ><!-- no number yet (the Wastes anchor has none; the game data may bring one a second later): its room is
              kept, so the line does not wrap anew when it lands --><span v-else class="td-eg__room" aria-hidden="true"> · <span class="whitespace-nowrap">Season 00</span></span>
            </div>
          </div>
          <div v-if="c.window" class="td-row__when" :class="{ 'td-urgent': c.window.nextMs - t.now.value < 2 * DAY }">
            {{ fmtDuration(c.window.nextMs - t.now.value) }}
            <small>to reset</small>
          </div>
        </div>
        <template v-if="c.window">
          <div class="td-bar" :class="c.rule.id === 'ww' ? 'td-bar--secondary' : ''"><span :style="{ width: pct(c.progress) }"></span></div>
          <div class="td-eg__foot" :data-test-today-cycle-source="c.window.source">
            <span class="td-num">{{ fmtDateRange(c.window.startMs, c.window.nextMs - 1, { now: t.now.value, offsetHours: mode === "server" ? offset : undefined }) }}</span>
            <!-- the season after this one, where the game's list dates it from this reset: a name and nothing more (no
                 content of a season that has not begun is asked for) -->
            <span v-if="c.window.nextSeason" class="td-eg__then" data-test-today-cycle-next>then Season {{ c.window.nextSeason }}</span>
            <!-- the anchor's dates are the community's 28-day rhythm: the page does not trust them, so it says so -->
            <a v-if="c.window.source === 'anchor' && c.rule.confidence !== 'official'" :href="sourceUrl(c.rule.source) ?? undefined" target="_blank" rel="noopener noreferrer" class="td-chip td-chip--warn" :title="c.rule.source.label">check in game</a>
            <!-- the game's own season list disagrees with the usual rhythm: its dates, and the other date said out loud -->
            <span v-else-if="c.window.source === 'feed' && c.window.anchorNextMs" class="td-eg__src" data-test-today-cycle-differs :title="FEED_TITLE">
              Game data · the usual 28 days would end {{ fmtDate(c.window.anchorNextMs, mode, offset) }}
            </span>
            <span v-else-if="c.window.source === 'feed'" class="td-eg__src" :title="FEED_TITLE">From game data</span>
          </div>
        </template>
        <!-- the Tower check's last answer, read from what /endgame kept (batch 21, ideas-08) -->
        <RouterLink v-if="c.rule.id === 'toa' && toaLine.state !== 'none'" to="/endgame" class="td-eg__toa plus-link" data-test-today-toa-check>
          <template v-if="toaLine.state === 'current'">Your teams: {{ toaLine.cleared }} of {{ toaLine.floors }} floors cleared · checked {{ fmtAgo(toaLine.computedAt, t.now.value) }} ›</template>
          <template v-else-if="toaLine.state === 'changed'">Your account changed since the last check · {{ CHECK_AGAIN }} ›</template>
          <template v-else>Check your teams again for Season {{ toaLine.season }} ›</template>
        </RouterLink>
      </li>

      <li class="td-eg__row" data-test-today-cycle="matrix">
        <div class="td-eg__top">
          <div class="min-w-0">
            <RouterLink to="/rankings" class="td-eg__name td-eg__name--link">{{ m.rule.name }}</RouterLink>
            <div class="td-eg__detail">
              {{ m.rule.cycle }}
              <!-- the phase once: the game's own name for it with the count ("S2 Phase 3 of 4"), else the count alone, whose
                   room for the name's prefix is kept (no wrap when it lands) -->
              <template v-if="m.phaseNumber">
                ·
                <span v-if="m.phaseName" :title="FEED_PHASE_TITLE" class="whitespace-nowrap" data-test-today-matrix-phase data-test-today-nowrap>{{ phaseLabel(m.phaseName, m.phaseNumber, m.phases) }}</span>
                <span v-else class="whitespace-nowrap" data-test-today-nowrap>Phase {{ m.phaseNumber }} of {{ m.phases }}<span class="td-eg__room" aria-hidden="true"> S0</span></span>
              </template>
            </div>
          </div>
          <!-- Kuro dated this phase's opening after the update: until then the row counts down to it -->
          <div v-if="m.opensLater" class="td-row__when" data-test-today-matrix-opens>
            {{ fmtDuration(m.startMs! - t.now.value) }}
            <small>to opening</small>
          </div>
          <div v-else-if="m.endMs && !m.overdue" class="td-row__when">
            ≈ {{ fmtDuration(m.endMs - t.now.value) }}
            <small>to reset</small>
          </div>
          <!-- past the stated version end and the app doesn't know the next one yet: never a stuck "≈ 0m" -->
          <div v-else-if="m.overdue" class="td-row__when" data-test-today-matrix-overdue>
            {{ nextVersion ? `${nextVersion} is out` : "A new version is out" }}
            <small>check in game</small>
          </div>
        </div>
        <div v-if="m.progress != null && !m.overdue" class="td-bar td-bar--accent"><span :style="{ width: pct(m.progress) }"></span></div>
        <div class="td-eg__foot">
          <span v-if="m.overdue">{{ nextVersion ? `The ${nextVersion} update` : `The update after ${m.version}` }} was due ≈ {{ fmtDate(m.endMs!, mode, offset) }}, so a new {{ m.lastPhase ? "cycle" : "phase" }} has most likely started. Check in game.</span>
          <span v-else-if="m.inCycle">{{ matrixLine }}</span>
          <template v-else-if="m.version">
            <span>A new cycle: check in game</span>
          </template>
          <template v-else>
            <span>Phases reset with each version update</span>
          </template>
          <a :href="sourceUrl(m.rule.source) ?? undefined" target="_blank" rel="noopener noreferrer" class="td-link" :title="m.rule.source.label">Kuro ↗</a>
        </div>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { computed, inject, toRaw } from "vue";
import { RouterLink, useRouter } from "vue-router";
import { fmtDate, fmtDuration, fmtWhen } from "../format";
import { DAY_MS as DAY } from "../resets";
import { sourceUrl } from "../rules";
import { TODAY_KEY, type TodayModel } from "../useToday";
import { isAppRoute } from "../../shell/navigation";
import { fmtAgo, fmtDateRange } from "../../display/format";
import { readToaCheck, toaLineOf } from "../accountReads";
import { rankingFingerprintNow } from "../accountFingerprint";
import { CHECK_AGAIN } from "../../display/terms";
import { useCharacterStore } from "../../../stores/character";
import { useInventoryStore } from "../../../stores/inventory";
import { useTeamRotationsStore } from "../../../stores/teamRotations";

const t = inject(TODAY_KEY) as TodayModel;
const router = useRouter();
const mode = computed(() => t.timeMode.value);
const offset = computed(() => t.offsetHours.value);
const m = computed(() => t.matrix.value);

// the last Tower check /endgame kept, read from storage at the first paint: no endgame code loads on /today, and the
// line is there from the start (an import() after mount brought it 8 to 12 s late and pushed the cards under it)
const toaCheck = (() => {
  try {
    return readToaCheck(localStorage);
  } catch {
    return null;
  }
})();
// the account as it is now (another tab's change reaches the stores through crossTabSync.ts): a count shows only for
// the account the check was made on
const characterStore = useCharacterStore();
const inventoryStore = useInventoryStore();
const teamStore = useTeamRotationsStore();
const fpNow = computed(() =>
  rankingFingerprintNow(toRaw(characterStore.characters ?? {}), toRaw(inventoryStore.echoes ?? []), toRaw(teamStore.teams ?? [])),
);
const toaLine = computed(() =>
  toaLineOf(toaCheck, t.cycles.value.find((c) => c.rule.id === "toa")?.window?.season ?? null, () => fpNow.value),
);
/** The version after the live one, where the app can name it: inside a Matrix cycle the versions count up by 0.1 (Kuro:
 *  the cycle "lasts from Version 3.5 to Version 3.8"). After the cycle's last version nothing says what the next one is
 *  called (2.8 was followed by 3.0), so none is named: null. */
const nextVersion = computed<string | null>(() => {
  const v = m.value.version;
  if (!v || !m.value.inCycle || m.value.lastPhase) return null;
  const [a = 0, b = 0] = v.split(".").map(Number);
  return `${a}.${b + 1}`;
});
const matrixLine = computed(() => {
  const v = m.value;
  if (v.opensLater) return `Phase ${v.phaseNumber} opens ${fmtWhen(v.startMs!, t.now.value, mode.value, offset.value)} · the cycle runs through ${v.rule.toVersion}`;
  const date = v.endMs ? fmtDate(v.endMs, mode.value, offset.value) : null;
  const when = !date ? "Resets with the next version update" : nextVersion.value ? `Resets with the ${nextVersion.value} update, ≈ ${date}` : `Ends with version ${v.version}, ≈ ${date}`;
  return `${when} · ${v.lastPhase ? "the cycle's last phase" : `the cycle runs through ${v.rule.toVersion}`}`;
});
const FEED_PHASE_TITLE = "The phase's name in the game's own data";
const FEED_TITLE = "Season dates from the game's own data, on your server's clock";
const pct = (x: number) => `${Math.round(x * 1000) / 10}%`;

/** a mode's page exists in this build (the ToA planner lives in another track until it is merged) */
/** "S2 Phase 3" + 3 of 4 → "S2 Phase 3 of 4"; a name spelled otherwise ("S1 Stage II") keeps its count beside it */
function phaseLabel(name: string, n: number, of: number): string {
  return new RegExp(`\\b${n}$`).test(name) ? `${name} of ${of}` : `${name} (${n} of ${of})`;
}

function hasRoute(path: string | null): boolean {
  return !!path && isAppRoute(router, path);
}
</script>

<style scoped>
.td-eg__toa {
  display: inline-flex;
  align-items: center;
  min-height: 2.75rem;
  font-size: 0.78rem;
  font-weight: 600;
}
.td-eg {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}
.td-eg__row {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  padding: 0.65rem 0.7rem;
  border-radius: 0.7rem;
  background: oklch(var(--b1) / 0.6);
  box-shadow: inset 0 0 0 1px oklch(var(--bc) / 0.06);
}
.td-eg__top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;
}
.td-eg__name {
  font-size: 0.9rem;
  font-weight: 700;
  color: oklch(var(--bc));
}
.td-eg__name--link::after {
  content: " ›";
  color: oklch(var(--p));
}
.td-eg__name--link:hover {
  color: oklch(var(--p));
}
/* phones: the mode's link is a finger-sized target (it was 23 px tall) */
@media (max-width: 639px) {
  .td-eg__name--link {
    display: inline-flex;
    align-items: center;
    min-height: 2.25rem;
  }
}
.td-eg__detail {
  font-size: 0.74rem;
  color: oklch(var(--bc) / 0.6);
}
/* the next season's name only where the line has room: on a phone (130% text) it would wrap the row a second after the
   first paint, so it is left out there */
@media (max-width: 639px) {
  .td-eg__then {
    display: none;
  }
}
.td-eg__room {
  visibility: hidden;
}
/* the game data's source line takes the chip's place in the chip's height (1.35rem + its padding): the row does not
   move when the answer lands a second after the first paint */
.td-eg__src {
  display: inline-flex;
  align-items: center;
  min-height: 1.45rem;
  color: oklch(var(--bc) / 0.6);
}
/* phones: the chip is a 44 px touch target there (phone.css, .td-chip), so the line takes that height too */
@media (max-width: 767px) {
  .td-eg__src {
    min-height: max(44px, 2rem);
  }
}
.td-eg__foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.2rem 0.5rem;
  font-size: 0.72rem;
  color: oklch(var(--bc) / 0.55);
}
</style>
