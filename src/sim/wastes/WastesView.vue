<template>
  <Nav cur-page="wastes" :disable-mobile-nav="true"></Nav>
  <div class="wastes plus-page plus-page--wide" data-test-wastes>
    <PlusPageHeader
      title="Whimpering Wastes"
      intro="The season that is running on your server, as the game's data describes it: every stage's rule, the score each rank needs and the enemies of each half by attribute. Read in your browser, so it is right on the morning a season changes."
    >
      <template #actions>
        <div class="wastes-season rounded-box border border-base-300 bg-base-100 px-3 py-2 shadow-sm w-full sm:w-auto" data-test-wastes-season>
          <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span v-if="clock.current" class="badge badge-primary badge-sm font-semibold shrink-0 whitespace-nowrap" data-test-wastes-season-badge>{{ clock.current.name || `Season ${clock.current.id}` }}</span>
            <span v-if="clock.endsAt" class="text-sm whitespace-nowrap"
              >resets in <b class="tabular-nums" data-test-wastes-countdown>{{ countdown(clock.endsAt, now) }}</b></span
            >
            <span v-else-if="listPending" class="text-sm opacity-70">reading the season dates…</span>
            <span v-else class="text-sm opacity-80" data-test-wastes-no-reset>no season running</span>
          </div>
          <label class="flex items-center gap-1.5 mt-1 text-xs opacity-80 min-w-0">
            <span class="whitespace-nowrap">server time,</span>
            <select v-model="serverId" class="wastes-region select select-ghost select-xs px-1 font-semibold min-w-0 max-w-full" aria-label="your server region" data-test-wastes-region>
              <option v-for="r in SERVER_REGIONS" :key="r.id" :value="r.id">{{ r.label }} ({{ utcLabel(r.offsetHours) }})</option>
            </select>
          </label>
          <div v-if="clock.startsAt && clock.endsAt" class="text-[0.7rem] opacity-70 tabular-nums" data-test-wastes-dates>
            {{ dayLabel(clock.startsAt) }} – {{ dayLabel(clock.endsAt) }}, 04:00 server time<template v-if="clock.fromAnchor"> (from the reset schedule)</template>
          </div>
        </div>
      </template>
    </PlusPageHeader>

    <!-- the feed could not be read: one quiet line, the page still says what it can -->
    <Notice v-if="error && !season" tone="warn" title="The game's data could not be read" :summary="error" data-test-wastes-down>
      <template #actions>
        <button type="button" class="plus-btn" :disabled="loading" data-test-wastes-retry @click="retry">{{ loading ? "Trying…" : "Retry" }}</button>
      </template>
    </Notice>
    <p v-else-if="error && season" class="text-xs opacity-80 mb-3 flex flex-wrap items-center gap-x-2" data-test-wastes-asof>
      <span>Shown as of {{ fmtAgo(detail.held.value.fetchedAt, now) }}: the game's data could not be read just now.</span>
      <button type="button" class="plus-link min-h-11" :disabled="loading" data-test-wastes-retry @click="retry">{{ loading ? "Trying…" : "Retry" }}</button>
    </p>

    <p v-if="!season && !listPending && !seasonPending" class="text-sm opacity-90 mb-4 max-w-prose" data-test-wastes-about>
      The Whimpering Wastes is one of the game's recurring endgame modes: a new season every 28 days, with its own stages, enemies and tokens.
      <template v-if="clock.endsAt && !clock.current"> The next reset is in {{ countdown(clock.endsAt, now) }}.</template>
    </p>

    <!-- between two seasons, or past the last season the game's data lists -->
    <Notice v-if="list.data.value && !clock.current" tone="info" title="No season is running on your server now" data-test-wastes-between>
      <template v-if="clock.next">{{ clock.next.name || `Season ${clock.next.id}` }} begins in {{ countdown(clock.nextAt!, now) }}.</template>
      <template v-else>The game's data lists no season after the last one; this page shows a season once it has begun.</template>
    </Notice>

    <!-- loading: the room the stages will take, so nothing jumps when they land -->
    <div v-if="listPending || seasonPending" class="wastes-room" aria-busy="true" data-test-wastes-loading>
      <p class="text-sm opacity-70">Reading this season from the game's data…</p>
    </div>

    <template v-if="season">
      <p v-if="clock.next" class="text-sm opacity-80 mb-3" data-test-wastes-next>
        {{ clock.next.name || `Season ${clock.next.id}` }} begins in {{ countdown(clock.nextAt!, now) }}.
      </p>
      <p class="text-xs opacity-70 mb-4 max-w-prose">
        Each half lists the enemies the game's data names for it, grouped by attribute. How many are on the field at once, and their HP, are not in the data, so the page does not say.
      </p>

      <section v-for="group in season.groups" :key="group.id" class="mb-6" data-test-wastes-group>
        <h2 v-if="group.name" class="text-lg font-semibold mb-2">{{ group.name }}</h2>
        <div class="flex flex-col gap-3">
          <article v-for="stage in group.stages" :key="stage.id" class="plus-card p-3 sm:p-4" :data-test-wastes-stage="stage.title">
            <header class="flex flex-wrap items-baseline gap-x-3 gap-y-1 mb-2">
              <h3 class="text-base font-semibold">{{ stage.title }}</h3>
              <span v-if="stage.endless" class="badge badge-outline badge-sm">endless</span>
              <span v-if="stage.ranks.length" class="text-sm tabular-nums" data-test-wastes-ranks>
                <span class="opacity-80">Score for </span>
                <template v-for="(r, i) in stage.ranks" :key="r.rank"
                  ><template v-if="i"> · </template><span class="whitespace-nowrap" data-test-wastes-rank><b>{{ r.rank }}</b> {{ fmtInt(r.score) }}</span></template
                >
              </span>
            </header>
            <p v-if="stage.rule" class="text-sm whitespace-pre-line mb-3 max-w-prose" data-test-wastes-rule>{{ stage.rule }}</p>
            <div class="wastes-halves">
              <section v-for="(half, h) in stage.halves" :key="h" class="wastes-half rounded-box border border-base-300 p-2.5" data-test-wastes-half>
                <h4 class="text-sm font-semibold">{{ halfName(h, stage.halves.length) }}</h4>
                <p class="text-xs opacity-80 mb-2" data-test-wastes-mix>{{ mixLine(half.enemies) }}</p>
                <dl class="wastes-attrs">
                  <template v-for="g in byAttribute(half.enemies)" :key="g.attribute">
                    <dt class="text-xs font-semibold" data-test-wastes-attr>{{ g.attribute }}</dt>
                    <dd class="text-sm">
                      <ul class="wastes-enemies">
                        <li v-for="(e, i) in g.enemies" :key="e.name" data-test-wastes-enemy
                          ><img v-if="e.icon" :src="e.icon" alt="" width="20" height="20" loading="lazy" class="wastes-icon" />{{ e.name }}<template v-if="e.count > 1"> ×{{ e.count }}</template
                          ><template v-if="i < g.enemies.length - 1">,</template></li
                        >
                      </ul>
                    </dd>
                  </template>
                </dl>
                <p v-if="half.note" class="text-xs opacity-80 mt-2">{{ half.note }}</p>
                <ul v-if="half.effects.length" class="text-xs mt-1">
                  <li v-for="(f, i) in half.effects" :key="i"><b v-if="f.name">{{ f.name }}</b><template v-if="f.name && f.text">: </template>{{ f.text }}</li>
                </ul>
              </section>
            </div>
          </article>
        </div>
      </section>

      <section v-if="season.tokens.length" class="mb-6" data-test-wastes-tokens>
        <h2 class="text-lg font-semibold mb-1">This season's tokens</h2>
        <p class="text-xs opacity-70 mb-2 max-w-prose">The game's data names the tokens and their rarity; what each one does is not in it, so the page does not describe them.</p>
        <ul class="flex flex-wrap gap-2">
          <li v-for="t in season.tokens" :key="t.name" class="plus-card flex items-center gap-2 px-3 py-2 text-sm" data-test-wastes-token>
            <img v-if="t.icon" :src="t.icon" alt="" width="32" height="32" loading="lazy" class="wastes-token-icon" />
            <span>{{ t.name }}<span v-if="t.quality" class="opacity-70"> · {{ t.quality }}-star</span></span>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ — the Whimpering Wastes page (src/sim/README.md, "Whimpering Wastes"): the running season's
// stages, rules, ranks, enemies by attribute and tokens, read from the game-data feed in the player's browser. A
// reference page: no engine, no account. Everything from the feed is bound as text ({{ }}), images only through
// assetUrl (decoded in wastesData.ts) and the page reads in full without them.
import Nav from "../../components/navigation/Nav.vue";
import PlusPageHeader from "../ui/PlusPageHeader.vue";
import Notice from "../ui/Notice.vue";
import { SERVER_REGIONS } from "../convene/banners";
import { utcLabel } from "../today/resets";
import { fmtAgo, fmtInt } from "../display/format";
import { byAttribute, countdown, type WastesEnemy } from "./wastesData";
import { useWastes } from "./useWastes";

const { serverId, now, list, detail, clock, season, loading, listPending, seasonPending, error, retry } = useWastes();

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** the server day an instant falls on, "23 Nov" — the instants here are 04:00 on that server's clock */
function dayLabel(ms: number): string {
  const d = new Date(ms + serverOffset() * 3_600_000);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}
function serverOffset(): number {
  return SERVER_REGIONS.find((r) => r.id === serverId.value)?.offsetHours ?? 8;
}

function halfName(i: number, of: number): string {
  if (of === 2) return i === 0 ? "First half" : "Second half";
  return `Part ${i + 1}`;
}

/** "Mostly Havoc: 4 of 8 listed", "Electro and Spectro: 3 each of 7 listed" */
function mixLine(enemies: readonly WastesEnemy[]): string {
  const groups = byAttribute(enemies);
  const total = groups.reduce((n, g) => n + g.listed, 0);
  const top = groups.filter((g) => g.listed === groups[0]!.listed);
  if (groups.length === 1) return `All ${groups[0]!.attribute}: ${total} listed`;
  if (top.length === 1) return `Mostly ${top[0]!.attribute}: ${top[0]!.listed} of ${total} listed`;
  return `${top.map((g) => g.attribute).join(" and ")}: ${top[0]!.listed} each of ${total} listed`;
}
</script>

<style scoped>
.wastes-room {
  min-height: 70vh;
}
.wastes-halves {
  display: grid;
  gap: 0.75rem;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));
}
.wastes-attrs {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 0.25rem 0.75rem;
  align-items: baseline;
}
.wastes-attrs dd {
  min-width: 0;
  overflow-wrap: anywhere;
}
.wastes-enemies {
  display: flex;
  flex-wrap: wrap;
  gap: 0.125rem 0.5rem;
}
.wastes-enemies li {
  min-width: 0;
}
.wastes-icon {
  display: inline-block;
  width: 20px;
  height: 20px;
  margin-right: 0.25rem;
  vertical-align: -4px;
  border-radius: 9999px;
}
.wastes-token-icon {
  width: 32px;
  height: 32px;
  flex: none;
}
/* a 44 px target on a touch screen, the compact line on a desktop */
.wastes-region.wastes-region.select.select-xs {
  height: 2.75rem;
  min-height: 44px;
}
@media (min-width: 640px) and (pointer: fine) {
  .wastes-region.wastes-region.select.select-xs {
    height: 1.5rem;
    min-height: 1.5rem;
  }
}
@media (max-width: 400px) {
  .wastes-attrs {
    grid-template-columns: 1fr;
  }
}
</style>
