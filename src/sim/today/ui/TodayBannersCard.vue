<template>
  <!-- Wuthering Tools+ /today: the Convene banners running now (convene's banner feed, on the player's clock) -->
  <section class="td-card" aria-labelledby="td-banners-title" data-test-today-banners>
    <div class="td-card__head td-card__head--tight">
      <h2 id="td-banners-title" class="td-eyebrow">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 4.9L19 9.8l-5.1 1.9L12 16.6l-1.9-4.9L5 9.8l5.1-1.9L12 3z" /></svg>
        Banners
        <span v-if="phaseLabel" class="td-count">{{ phaseLabel }}</span>
      </h2>
      <RouterLink to="/convene?tab=banners" class="td-head-actions td-link whitespace-nowrap text-xs font-semibold" data-test-today-banners-link>All<span class="max-sm:hidden"> banners</span> ›</RouterLink>
    </div>

    <ul v-if="banners.length" class="td-bn">
      <li v-for="b in banners" :key="b.id" :data-test-today-banner="b.fiveStars.map((f) => f.name).join(',')">
        <!-- the whole row opens the Pull advisor at this banner's item (?focus=); the card computes nothing -->
        <RouterLink :to="advisorTo(b)" class="td-bn__row" data-test-today-banner-link>
        <div class="td-bn__icons">
          <ConveneItemIcon v-for="f in b.fiveStars.slice(0, 2)" :key="f.name" :name="f.name" :item-key="f.key" :kind="b.type" size="md" />
        </div>
        <div class="min-w-0 flex-1">
          <div class="td-bn__name">{{ b.fiveStars.map((f) => f.name).join(" · ") }}</div>
          <div class="td-meta">{{ b.type === "weapon" ? "Weapon" : "Resonator" }}<template v-if="b.title && !sameAsName(b)"> · {{ b.title }}</template></div>
          <!-- the Pull advisor's saved answer for this item; the line keeps its room while the answer is read -->
          <div v-if="lineOf(b) || reading" class="td-bn__pull" :class="{ 'td-bn__pull--gain': (lineOf(b)?.gain ?? 0) > 0.0005 }" data-test-today-banner-pull>{{ lineOf(b) ? adviceLineText(lineOf(b)!) : "\u00a0" }}</div>
        </div>
        <div class="td-row__when" :class="{ 'td-urgent': b.endMs - t.now.value < DAY }">
          {{ fmtDuration(b.endMs - t.now.value) }}
          <small>left</small>
        </div>
        </RouterLink>
      </li>
    </ul>
    <p v-else-if="t.bannerFeed.feedLoading.value" class="td-empty"><span class="loading loading-spinner loading-xs"></span> Loading banners…</p>
    <p v-else class="td-empty">No Convene banner is running right now on this server clock.</p>
    <p v-if="banners.length && endsText" class="td-meta mt-2">{{ endsText }}</p>
    <p v-if="banners.length && !reading && !saved" class="td-bn__ask" data-test-today-banners-advisor>
      Worth pulling? <RouterLink to="/convene?tab=advisor" class="plus-link td-bn__ask-link">Pull advisor</RouterLink>
    </p>
    <p v-else-if="saved && scoredText" class="td-meta mt-1" data-test-today-banners-scored>From the Pull advisor, scored {{ scoredText }}.</p>
  </section>
</template>

<script setup lang="ts">
import { computed, inject, onMounted, ref, shallowRef, toRaw, watch } from "vue";
import { RouterLink } from "vue-router";
import { useCharacterStore } from "../../../stores/character";
import { useInventoryStore } from "../../../stores/inventory";
import { useTeamRotationsStore } from "../../../stores/teamRotations";
import { advisorTargets } from "../../convene/advisor";
import { adviceKey, adviceLineText, linesAtPityNow, poolPityNow, readSavedAdvice, type AdviceLine, type SavedAdvice } from "../../convene/advisorSaved";
import { useConveneHistory, useConvenePrefs } from "../../convene/ui/useConvene";
import type { ConveneBanner } from "../../convene/banners";
import { fmtAgo } from "../../display/format";
import { normalizeItemName } from "../../convene/items";
import ConveneItemIcon from "../../convene/ui/ConveneItemIcon.vue";
import { fmtDuration, fmtWhen, modeLabel } from "../format";
import { DAY_MS as DAY } from "../resets";
import { TODAY_KEY, type TodayModel } from "../useToday";

const t = inject(TODAY_KEY) as TodayModel;
// seed ∪ cache right away (no network — the page's refresh brings the banner cache up to date with the same menu read)
onMounted(() => void t.bannerFeed.load());

const banners = computed(() =>
  [...t.liveBanners.value].sort((a, b) => (a.type === b.type ? a.endMs - b.endMs : a.type === "resonator" ? -1 : 1)),
);
// ── the Pull advisor's saved answer, read only for the account and banners as they are now (advisorSaved.ts) ──
const characterStore = useCharacterStore();
const inventoryStore = useInventoryStore();
const teamStore = useTeamRotationsStore();
const saved = shallowRef<SavedAdvice | null>(null);
const reading = ref(true);
const targetIds = computed(() => advisorTargets(t.liveBanners.value, t.now.value));
// the running targets' ids: the same string on every clock tick, so the key below is only rebuilt when they change
const idsJoined = computed(() => targetIds.value.map((x) => x.id).join("\n")); // an id holds "|" itself
/** the key the answer must be filed under: the banners AND the account, watched, so an account adopted from another
 *  tab (storage/crossTabSync.ts replaces the stores wholesale) drops the old account's lines at once */
const wantKey = computed<string | null>(() => {
  const ids = idsJoined.value;
  if (!ids) return null;
  try {
    return adviceKey({
      characters: toRaw(characterStore.characters) ?? {},
      echoes: toRaw(inventoryStore.echoes) ?? [],
      teams: toRaw((teamStore as unknown as { teams?: unknown }).teams) ?? [],
      targets: ids.split("\n").map((id) => ({ id })),
    });
  } catch {
    return null;
  }
});
let readId = 0;
watch(
  wantKey,
  async (key) => {
    const id = ++readId;
    if (!key) {
      saved.value = null;
      reading.value = false;
      return;
    }
    // another account's lines go at once (the row keeps its room while the new key is read)
    if (saved.value && saved.value.key !== key) {
      saved.value = null;
      reading.value = true;
    }
    let hit: SavedAdvice | null = null;
    try {
      hit = await readSavedAdvice(key);
    } catch {
      hit = null;
    }
    if (id !== readId) return;
    saved.value = hit;
    reading.value = false;
  },
  { immediate: true },
);
// the pity now (typed on the advisor, else the imported history): a line priced at another pity loses its per-1,000 part
const convenePrefs = useConvenePrefs();
const { pity: historyPity } = useConveneHistory();
const linesNow = computed(() =>
  saved.value ? linesAtPityNow(saved.value, targetIds.value, (type) => poolPityNow(type, historyPity.value?.pools, convenePrefs.value.manualPity)) : null,
);
/** the best-ranked saved line among this banner's featured items */
function lineOf(b: ConveneBanner): AdviceLine | null {
  const lines = linesNow.value;
  if (!lines) return null;
  const mine = b.fiveStars.map((f) => lines.find((l) => l.targetId === `${b.id}|${f.name}`)).filter((l): l is AdviceLine => !!l);
  mine.sort((x, y) => (x.rank ?? 1000) - (y.rank ?? 1000));
  return mine[0] ?? null;
}
function advisorTo(b: ConveneBanner): { path: string; query: Record<string, string> } {
  const focus = lineOf(b)?.targetId ?? (b.fiveStars[0] ? `${b.id}|${b.fiveStars[0].name}` : null);
  return { path: "/convene", query: focus ? { tab: "advisor", focus } : { tab: "advisor" } };
}
const scoredText = computed(() => (saved.value ? fmtAgo(saved.value.scoredAt, t.now.value) : ""));

const phaseLabel = computed(() => banners.value[0]?.label ?? null);
const sameAsName = (b: ConveneBanner) => b.fiveStars.some((f) => normalizeItemName(f.name) === normalizeItemName(b.title ?? ""));
/** one line when every banner ends together (a phase) */
const endsText = computed(() => {
  const ends = new Set(banners.value.map((b) => b.endMs));
  if (ends.size !== 1) return null;
  const end = banners.value[0]!.endMs;
  return `This phase ends ${fmtWhen(end, t.now.value, t.timeMode.value, t.offsetHours.value)} ${modeLabel(t.timeMode.value)}.`;
});
</script>

<style scoped>
.td-bn {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}
.td-bn__row {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  min-width: 0;
  min-height: var(--plus-tap, 44px);
  color: inherit;
  text-decoration: none;
  border-radius: var(--plus-r-control, 0.5rem);
}
.td-bn__row:hover .td-bn__name {
  color: oklch(var(--p));
  text-decoration: underline;
}
.td-bn__row:focus-visible {
  outline: 2px solid oklch(var(--p));
  outline-offset: 2px;
}
.td-bn__pull {
  margin-top: 0.1rem;
  font-size: 0.74rem;
  line-height: 1.3;
  color: oklch(var(--bc) / 0.7);
  overflow-wrap: anywhere;
}
.td-bn__pull--gain {
  color: oklch(var(--bc) / 0.85);
  font-weight: 600;
}
.td-bn__ask {
  margin-top: 0.25rem;
  font-size: 0.8rem;
  color: oklch(var(--bc) / 0.7);
}
/* 44 px to press, and the sentence's line stays where it is */
.td-bn__ask-link {
  padding-block: calc((var(--plus-tap, 44px) - 1.25em) / 2);
}
.td-bn__icons {
  display: flex;
  flex-shrink: 0;
}
.td-bn__icons > * + * {
  margin-left: -0.6rem;
}
.td-bn__name {
  font-size: 0.86rem;
  font-weight: 650;
  line-height: 1.25;
  overflow-wrap: anywhere;
}
</style>
