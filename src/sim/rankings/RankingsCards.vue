<template>
  <Teleport :to="host">
    <section v-if="view" class="wt-cards plus-surface" :class="{ 'wt-cards--mine': view.mine, 'wt-cards--desktop': !view.phone, 'wt-cards--table': view.phone && face === 'table' }" data-test-rankings-cards>
      <!-- a phone's list heads itself (it used to sit in a toolbar row of its own): how many teams, what the figure is,
           which substats every row wears, and the DPR / DPS switch; it scrolls away with the cards -->
      <div v-if="view.phone" class="wt-cards-head" data-test-rankings-cards-head>
        <div class="flex min-w-0 flex-wrap items-center gap-2">
          <!-- rankings-06: only the count here, never cut ("102 team…" at 360 px): with no room the switches wrap under it;
               what the % chip means is in the unit line -->
          <p class="shrink-0 grow whitespace-nowrap text-xs">
            <span class="text-sm font-semibold tabular-nums" data-test-rankings-cards-count>{{ count(view.cards.length) }} team{{ view.cards.length === 1 ? "" : "s" }}<template v-if="solving"> so far</template></span>
          </p>
          <SegControl class="shrink-0" :model-value="view.mode" :options="MODES" label="Rank by" @update:model-value="setRankingsTeamMode" />
          <!-- the cards, or Riley's own grid as a phone drew it before them (a Slot heading opens that member's Personal DPR) -->
          <SegControl class="wt-cards-faces shrink-0" :model-value="face" :options="FACES" label="Show the teams as" @update:model-value="setRankingsPhoneFace">
            <template #option="{ option }">
              <span class="sr-only">{{ option.label }}</span>
              <svg v-if="option.value === 'cards'" viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="4" y="4" width="16" height="7" rx="1.5" /><rect x="4" y="13" width="16" height="7" rx="1.5" /></svg>
              <svg v-else viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="1.5" /><path d="M3 9.5h18M3 14.5h18M9.5 4v16" /></svg>
            </template>
          </SegControl>
        </div>
        <RankingsSolving />
        <p v-if="view.cards.length" class="wt-cards-unit" data-test-rankings-cards-unit>
          {{ view.mode === "dps" ? "Team damage per second" : "Team damage per rotation" }},
          <span data-test-rankings-cards-share-key>{{ view.pinned ? "% of the pinned team" : "% of the top team" }}</span
          >. {{ view.mine ? "Your sequences and weapons" : "This tier" }}, <span data-test-rankings-cards-spread>{{ spreadLabel }}</span
          >.<template v-if="hiding.length">
            <span data-test-rankings-cards-hiding>Hiding teams with {{ hiding.join(", ") }}.</span></template
          >
          <!-- journeys-11: Energy check and Rotation run the player's echoes, so one team has two figures: say which this
               is, and offer the other -->
          {{ " " }}<button v-if="view.mine && spread !== 'm'" type="button" class="wt-cards-own" data-test-rankings-cards-own-echoes @click="useOwnEchoes">Use my echoes</button>
        </p>
      </div>
      <!-- while his rows are still being solved an empty list is "not yet" (his overlay says so), not "no match" -->
      <div v-if="!view.cards.length && !view.loading" class="wt-cards__empty" data-test-rankings-cards-empty>
        <template v-if="view.mine && !ownedCount">
          <p class="text-base font-semibold">No team you can field yet</p>
          <p class="mt-1 text-sm opacity-70">
            Set your resonators up in the calculator (an equipped weapon counts one as owned), or switch Teams I can field off
            {{ view.phone ? "under the account button above" : "in the bar above" }}.
          </p>
          <!-- the three ways in the other plus pages offer when nothing is set up (MyRankingsEmpty) -->
          <div class="mt-3 flex flex-wrap gap-2">
            <RouterLink to="/" class="btn btn-primary btn-sm" data-test-rankings-cards-setup>Open the calculator</RouterLink>
            <RouterLink to="/settings?section=backup-restore" class="btn btn-ghost btn-sm border-base-300" data-test-rankings-cards-import title="Settings › Backup & Restore: restore a Wuthering Tools export">Import your export</RouterLink>
            <RouterLink to="/inventory" class="btn btn-ghost btn-sm border-base-300" data-test-rankings-cards-scan title="Inventory › Import echoes › Phone screenshots">Scan echoes from screenshots</RouterLink>
          </div>
        </template>
        <template v-else>
          <p class="text-base font-semibold">No team matches these filters</p>
          <p class="mt-1 text-sm opacity-70">
            Take a Main DPS / With / Without chip off above, or
            {{ view.phone ? "press Search (the magnifier above) for the weapon, echo and sequence filters." : "remove a weapon, echo or sequence filter from the search panel." }}
          </p>
        </template>
      </div>

      <ol v-else-if="view.phone && face === 'cards' && view.cards.length" class="wt-cards__list">
        <li v-for="c in shown" :key="c.key">
          <a
            :href="hrefOf(c.key)"
            class="wt-card"
            :style="{ '--wt-k': c.strength.toFixed(3), '--wt-share': c.width.toFixed(4) }"
            :aria-label="`#${c.rank}${c.pinned ? ' (pinned)' : ''}: ${c.members.map((m) => (m.fig ? `${m.label} ${count(m.fig.figure)}` : m.label)).join(', ')} — ${c.error ? `could not run: ${c.error}` : `${count(c.figure)} ${view.mode === 'dps' ? 'DPS' : 'DPR'}, ${c.share}`}`"
            data-test-rankings-card
            :data-team="c.key"
            @click.prevent="openRankingsTeam(c.key)">
            <div class="wt-card__top">
              <span class="wt-card__rank tabular-nums">
                <svg v-if="c.pinned" viewBox="0 0 24 24" class="wt-card__pin" fill="currentColor" aria-label="pinned" data-test-rankings-card-pinned><path d="M16 9V4h1a1 1 0 0 0 0-2H7a1 1 0 0 0 0 2h1v5a3 3 0 0 1-3 3v2h5.97v7l1 1 1-1v-7H19v-2a3 3 0 0 1-3-3z" /></svg>{{ c.rank }}
              </span>
              <span class="wt-card__share tabular-nums" data-test-rankings-card-share>{{ c.share }}</span>
              <span v-if="c.error" class="wt-card__figure text-error" data-test-rankings-card-figure data-error>Could not run</span>
              <span v-else class="wt-card__figure tabular-nums" data-test-rankings-card-figure>
                {{ count(c.figure) }}<span v-if="c.loop != null" class="wt-card__loop" data-test-rankings-card-loop>{{ fmtSeconds(c.loop) }} loop</span>
              </span>
              <svg viewBox="0 0 24 24" class="size-4 shrink-0 opacity-40" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M9 6l6 6-6 6" stroke-linecap="round" stroke-linejoin="round" /></svg>
            </div>
            <div class="wt-card__members">
              <div v-for="m in c.members" :key="m.slot" class="wt-card__member" data-test-rankings-card-member :data-name="m.name" :data-main="m.mainDps ? '1' : '0'">
                <span class="relative inline-flex">
                  <RankingsPortrait :app-key="m.appKey" :name="m.name" :color="m.color" :main="m.mainDps" size="2.6rem" />
                  <span v-if="m.mainDps" class="wt-card__dps">DPS</span>
                </span>
                <span class="wt-card__name" :title="m.label" data-test-rankings-card-name>{{ m.name }}</span>
                <span v-if="m.mode" class="wt-card__mode" data-test-rankings-card-mode>{{ m.mode }}</span>
                <!-- the member's own figure, his table's Personal column: what they deal of the team's number, and its share -->
                <span v-if="m.fig" class="wt-card__dmg tabular-nums" :title="dmgTitle(m, c.figure)" data-test-rankings-card-member-dmg :data-figure="m.fig.figure"
                  >{{ count(m.fig.figure) }}<span class="wt-card__dmgshare">{{ memberShareText(m.fig.share) }} of team</span></span
                >
                <span class="wt-card__inv">
                  <span class="wt-card__token tabular-nums" :title="tokenTitle(m)">{{ m.token }}</span>
                  <span v-if="m.status" class="wt-card__own" :class="`wt-own--${m.status.kind}`" :title="m.status.title" data-test-rankings-card-own :data-kind="m.status.kind">{{ m.status.text }}</span>
                </span>
              </div>
            </div>
            <!-- his engine stopped this team's fight (an errored row): his words, so the player knows which team and why -->
            <p v-if="c.error" class="wt-card__error" data-test-rankings-card-error>wuwa_calc stopped this team's fight at this state: {{ c.error }}</p>
            <span class="wt-card__bar" aria-hidden="true"></span>
          </a>
        </li>
      </ol>

      <div v-if="view.phone && face === 'cards' && view.cards.length > limit" ref="sentinel" class="wt-cards__more">
        <button type="button" class="btn btn-ghost btn-sm w-full border-base-300" data-test-rankings-cards-more @click="showMore">
          Show {{ Math.min(PAGE, view.cards.length - limit) }} more
          <span class="font-normal opacity-60 tabular-nums">· {{ count(limit) }} of {{ count(view.cards.length) }}</span>
        </button>
      </div>
    </section>
  </Teleport>
</template>

<script setup lang="ts">
// Wuthering Tools+: /rankings on a phone — Riley's comparison rows as cards (controller.ts `cardsPass`
// publishes them in his table's order, phoneCards.ts builds them). The controller re-attaches the host
// inside his page after each of his draws and hides his grid while this is mounted; tapping a card opens
// the team's rotation detail the same way his "view rotation" link does.
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import type { AccountState } from "../account/accountState";
import { cardsHost, claimCards, openRankingsTeam, rankingsCards, rankingsPhoneFace, rankingsRoster, rankingsSolving, setRankingsPhoneFace, setRankingsTeamMode, type PhoneFace } from "./controller";
import { readResonatorFilters } from "./filterChips";
import RankingsSolving from "./RankingsSolving.vue";
import { fmtSeconds } from "../display/format";
import { isRosterCharacter } from "../display/names";
import { buildStatus, memberFigure, memberShareText, ownByRileyName, ownStatus, unreleasedStatus, type CardMember, type OwnLike, type OwnStatus } from "./phoneCards";
import type { TeamMode } from "./compareColumn";
import RankingsPortrait from "./RankingsPortrait.vue";
import SegControl, { type SegOption } from "../ui/SegControl.vue";

const props = defineProps<{ account: AccountState }>();

const host = cardsHost();
const view = rankingsCards;
const face = rankingsPhoneFace;
const FACES: ReadonlyArray<SegOption<PhoneFace>> = [
  { value: "cards", label: "Cards", title: "One team a card, each member's own damage under their portrait", attrs: { "data-test-rankings-cards-face": "cards" } },
  { value: "table", label: "Table", title: "Riley's table: it scrolls sideways, and a Slot heading opens that member's own damage", attrs: { "data-test-rankings-cards-face": "table" } },
];
/** a pass is still solving: the cards are its rows so far. A computed flag, so the list re-renders when it turns on or
 *  off, not on every team that lands (RankingsSolving.vue shows the count) */
const solving = computed(() => !!rankingsSolving.value);
const route = useRoute();
const router = useRouter();
/** the substat spread every row wears (the bar's Substats, hash `sb=`): named on the list, since My account still
 *  defaults to Riley's ChemX32 rather than the player's own echoes */
const spread = computed(() => new URLSearchParams((route.hash ?? "").replace(/^#/, "")).get("sb") ?? "");
const spreadLabel = computed(() =>
  spread.value === "m" ? "your own echoes" : spread.value === "h" ? "high-investment substats (not your echoes)" : "standard substats (not your echoes)",
);
/** the bar's Substats › My builds, one press from the sentence that says the figures are not on the player's echoes */
function useOwnEchoes(): void {
  const p = new URLSearchParams((route.hash ?? "").replace(/^#/, ""));
  p.set("sb", "m");
  void router.replace({ path: route.path, query: route.query, hash: `#${p.toString()}` });
}
/** the bar's Without names (hash `x=`, also "Only teams I can import"): on a phone their chips sit past the right edge
 *  of the chip row, so the list says what it leaves out */
const hiding = computed(() => readResonatorFilters(new URLSearchParams((route.hash ?? "").replace(/^#/, "")), rankingsRoster.value).exclude);
const PAGE = 50;
const MODES: ReadonlyArray<SegOption<TeamMode>> = [
  { value: "dpr", label: "DPR", title: "Damage of one rotation, averaged over the fight's 4 rotations (the opening one and three loops)", attrs: { "data-test-rankings-cards-mode": "dpr" } },
  { value: "dps", label: "DPS", title: "Team damage per second: the 4 rotations' damage over the seconds they take", attrs: { "data-test-rankings-cards-mode": "dps" } },
];

// ---- 50 at a time: the table can hold 500+ rows, and a phone only ever reads the top of it
const limit = ref(PAGE);
watch(
  () => view.value?.listId,
  (id, was) => {
    if (id !== was) limit.value = PAGE;
  },
);
/** the cards on screen, each member with where the account stands against them */
const shown = computed(() => {
  const v = view.value;
  if (!v) return [];
  // a Rover's portrait follows the gender the account set up (his one "Aero Rover" is either of the app's two)
  return v.cards.slice(0, limit.value).map((c) => ({
    ...c,
    members: c.members.map((m) => ({ ...m, appKey: ownMap.value.get(m.name)?.key ?? m.appKey, status: own(m, v.mine), fig: memberFigure(m.damage, v.mode) })),
  }));
});
function showMore(): void {
  limit.value += PAGE;
}
// the next 50 come in on their own as the list's end nears (the button stays for keyboards and old browsers)
const sentinel = ref<HTMLElement | null>(null);
let io: IntersectionObserver | null = null;
watch(sentinel, (el, was) => {
  if (was) io?.unobserve(was);
  if (el) io?.observe(el);
});

const fmt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const count = (n: number): string => fmt.format(Math.trunc(n));

/** a real link (long-press opens it in a tab); a tap goes through the router like his table's link */
function hrefOf(key: string): string {
  const p = new URLSearchParams(location.hash.replace(/^#/, ""));
  p.set("team", key);
  return `${location.pathname}#${p.toString()}`;
}

// ---- against the player's account
const ownMap = computed(() => {
  const chars: Record<string, OwnLike & { rileyName: string; key: string }> = {};
  for (const [k, c] of Object.entries(props.account.characters)) chars[k] = { ...c, echoes: c.build?.echoes ?? [] };
  return ownByRileyName(chars);
});
/** The short line beside a member's token: where the account stands against this row (Riley's tiers), or,
 *  under My account (where the token already is the account's own), only what is missing — a resonator
 *  not set up, or one set up without five echoes on the build the calculator runs. */
type CardBadge = { kind: OwnStatus["kind"] | "build"; text: string; title: string };
const ownedCount = computed(() => props.account.summary.owned);
function own(m: CardMember, mine: boolean): CardBadge | null {
  const o = ownMap.value.get(m.name);
  // a resonator the app has no character for: listed only while "Unreleased resonators" is on
  if (!o && !isRosterCharacter(m.appKey)) return unreleasedStatus(m, mine);
  const status = ownStatus(m, o, mine);
  if (!mine || status.kind !== "same") return status;
  const build = buildStatus(o);
  if (build.kind === "full" || build.kind === "missing") return null;
  return {
    kind: "build",
    text: build.kind === "none" ? "no build" : `${build.echoes}/5`,
    title: build.kind === "none" ? `${m.name} has no echoes equipped in the calculator yet` : `${m.name} has ${build.echoes} of five echoes on the build the calculator runs`,
  };
}
function dmgTitle(m: CardMember & { fig: { figure: number; share: number } | null }, team: number): string {
  if (!m.fig) return "";
  const unit = view.value?.mode === "dps" ? "DPS" : "DPR";
  return `${m.label}'s own ${unit}: ${count(m.fig.figure)}, ${memberShareText(m.fig.share)} of the team's ${count(team)} (the rest is the other two and the Tune Break)`;
}
const tokenTitle = (m: CardMember): string =>
  `${m.label}: sequence ${m.sequence}, ${m.weapon} at R${m.refinement}${m.token.endsWith("R0") ? " (R0 = no signature weapon)" : ""}${m.subs === "h" ? " · High Invest substats" : m.subs === "u" ? " · your own build's substats" : ""}`;

onMounted(() => {
  claimCards(true);
  io = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting) && view.value && view.value.cards.length > limit.value) showMore();
    },
    { rootMargin: "0px 0px 600px 0px" },
  );
  if (sentinel.value) io.observe(sentinel.value);
});
onBeforeUnmount(() => {
  io?.disconnect();
  io = null;
  claimCards(false);
});
</script>

<style scoped>
.wt-cards {
  padding-bottom: 0.5rem;
  color: oklch(var(--bc));
  font-family: var(--sans, inherit);
}
.wt-cards-head {
  min-width: 0;
  padding: 0.55rem 0.15rem 0;
  color: oklch(var(--bc));
}
.wt-cards-unit {
  margin-top: 0.3rem;
  font-size: var(--plus-fs-small);
  line-height: 1.4;
  color: oklch(var(--bc) / 0.75);
}
.wt-cards-own {
  position: relative;
  color: oklch(var(--p));
  font-weight: 650;
  text-decoration: underline;
  text-underline-offset: 2px;
}
/* a line of text to the eye, 44 px to a finger */
.wt-cards-own::after {
  content: "";
  position: absolute;
  inset: 50% -0.5rem auto;
  height: var(--plus-tap);
  transform: translateY(-50%);
}

@media (max-width: 767px) {
  /* the last card clears the Ask button */
  .wt-cards {
    padding-bottom: calc(4rem + env(safe-area-inset-bottom));
  }
  /* the Table face: only the heading, with his grid right under it */
  .wt-cards--table {
    padding-bottom: 0;
  }
}
.wt-cards__list {
  display: grid;
  gap: 0.5rem;
  padding-top: 0.6rem;
}
.wt-cards--desktop {
  padding: 0 0 1rem;
}
.wt-cards__empty {
  margin-top: 1rem;
  padding: 1.25rem 1rem;
  border: 1px dashed oklch(var(--bc) / 0.2);
  border-radius: var(--rounded-box, 0.75rem);
  text-align: center;
}
.wt-cards__more {
  margin-top: 0.75rem;
}
.wt-card {
  position: relative;
  display: block;
  overflow: hidden;
  padding: 0.5rem 0.7rem 0.65rem;
  border: 1px solid oklch(var(--bc) / 0.09);
  border-radius: var(--rounded-box, 0.75rem);
  background: oklch(var(--b2));
  color: inherit;
  text-decoration: none;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 0.12s, border-color 0.12s;
}
.wt-card:hover {
  border-color: oklch(var(--bc) / 0.18);
}
.wt-card:active {
  background: oklch(var(--b3));
}
.wt-card:focus-visible {
  outline: 2px solid oklch(var(--p));
  outline-offset: 2px;
}
.wt-card__top {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
}
.wt-card__rank {
  display: inline-flex;
  align-items: baseline;
  gap: 0.15rem;
  min-width: 1.6rem;
  font-size: 0.75rem;
  font-weight: 600;
  color: oklch(var(--bc) / 0.5);
}
.wt-card__pin {
  width: 0.7rem;
  height: 0.7rem;
  align-self: center;
  color: oklch(var(--p));
}
/* the share, on the Compare column's heat: neutral at the weakest row, the accent at the top. The heat lives on the
   background only: text mixed toward the accent fell under 4.5:1 on seven of the nine themes (rankings-02) */
.wt-card__share {
  padding: 0.05rem 0.4rem;
  border-radius: 9999px;
  font-size: 0.75rem;
  font-weight: 600;
  color: oklch(var(--bc));
  background: color-mix(in oklch, oklch(var(--p)) calc(var(--wt-k, 0) * 22%), oklch(var(--bc) / 0.06));
}
/* the number never breaks (no break inside "2,944,297"); its "26.2 s loop" drops under it when the row has no room
   (a 360 px phone at 130 % text) instead of pushing the card past the screen */
.wt-card__figure {
  margin-left: auto;
  min-width: 0;
  font-size: 1.125rem;
  font-weight: 700;
  letter-spacing: -0.01em;
  text-align: right;
}
.wt-card__error {
  margin: 0.4rem 0 0;
  font-size: 0.75rem;
  line-height: 1.3;
  overflow-wrap: anywhere;
  color: oklch(var(--bc) / 0.85);
}
.wt-card__loop {
  display: inline-block;
  margin-left: 0.25rem;
  font-size: 0.7rem;
  font-weight: 500;
  white-space: nowrap;
  color: oklch(var(--bc) / 0.5);
}
.wt-card__members {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.25rem;
  margin-top: 0.45rem;
}
.wt-card__member {
  display: flex;
  min-width: 0;
  flex-direction: column;
  align-items: center;
  gap: 0.15rem;
  text-align: center;
}
.wt-card__dps {
  position: absolute;
  top: -0.3rem;
  left: 50%;
  transform: translateX(-50%);
  padding: 0 0.3rem;
  border-radius: 9999px;
  background: oklch(var(--p));
  color: oklch(var(--pc));
  font-size: 0.55rem;
  font-weight: 800;
  line-height: 1.35;
  letter-spacing: 0.04em;
}
/* the whole name, wrapping onto a second line rather than cut ("Xiangli Yao", "Spectro Rover" at 360 px /
   130 % text); a Resonance Mode is its own short line under it, never a bracket the ellipsis eats */
.wt-card__name {
  max-width: 100%;
  margin-top: 0.1rem;
  font-size: 0.8125rem;
  font-weight: 600;
  line-height: 1.2;
  overflow-wrap: anywhere;
  text-align: center;
}
.wt-card__mode {
  max-width: 100%;
  font-size: 0.7rem;
  line-height: 1.2;
  color: oklch(var(--bc) / 0.75);
  overflow-wrap: anywhere;
}
.wt-card__dmg {
  display: inline-flex;
  max-width: 100%;
  flex-direction: column;
  align-items: center;
  margin-top: 0.05rem;
  font-size: 0.8125rem;
  font-weight: 700;
  line-height: 1.25;
  color: oklch(var(--bc) / 0.92);
}
.wt-card__dmgshare {
  font-size: 0.6875rem;
  font-weight: 600;
  color: oklch(var(--bc) / 0.6);
}
.wt-card__inv {
  display: inline-flex;
  max-width: 100%;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0 0.3rem;
  font-size: 0.6875rem;
  line-height: 1.3;
}
.wt-card__token {
  padding: 0 0.3rem;
  border-radius: 0.3rem;
  background: oklch(var(--bc) / 0.08);
  font-weight: 600;
  color: oklch(var(--bc) / 0.85);
}
.wt-card__own {
  font-weight: 600;
  white-space: nowrap;
}
.wt-own--same,
.wt-own--above {
  color: oklch(var(--su));
}
.wt-own--below,
.wt-own--build {
  color: oklch(var(--wa));
}
/* light themes: DaisyUI's success / warning are too pale on a white card */
html[data-theme-style="light"] .wt-own--same,
html[data-theme-style="light"] .wt-own--above {
  color: color-mix(in oklch, oklch(var(--su)) 60%, black);
}
html[data-theme-style="light"] .wt-own--below,
html[data-theme-style="light"] .wt-own--build {
  color: color-mix(in oklch, oklch(var(--wa)) 50%, black);
}
.wt-own--missing {
  color: oklch(var(--bc) / 0.5);
  font-weight: 500;
}
.wt-own--unreleased {
  color: oklch(var(--in));
}
html[data-theme-style="light"] .wt-own--unreleased {
  color: color-mix(in oklch, oklch(var(--in)) 55%, black);
}
.wt-own--assumed {
  color: oklch(var(--bc) / 0.55);
}
/* the share as a hairline along the card's foot, accent-strong at the top of the table */
.wt-card__bar {
  position: absolute;
  left: 0;
  bottom: 0;
  height: 3px;
  width: calc(var(--wt-share, 0) * 100%);
  background: color-mix(in oklch, oklch(var(--p)) calc(35% + var(--wt-k, 0) * 65%), transparent);
}
</style>
