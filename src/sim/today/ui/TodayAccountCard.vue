<template>
  <!-- Wuthering Tools+ /today: the top upgrades /account worked out and saved for this account (batch 21, ideas-05).
       Nothing is scored here; an empty browser sees no card. -->
  <section v-if="line.state !== 'none'" class="td-card td-acc" :class="{ 'td-acc--empty': line.state === 'missing' }" :data-state="line.state" aria-labelledby="td-acc-title" data-test-today-account>
    <div class="td-card__head">
      <h2 id="td-acc-title" class="td-eyebrow">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 17l6-6 4 4 8-8M15 7h6v6" /></svg>
        For your account
      </h2>
      <span v-if="line.state === 'ok' || line.state === 'nothing'" class="td-meta td-head-actions" data-test-today-account-age>
        {{ line.state === "ok" && line.before ? "from before your last change" : "worked out on My account" }} · {{ fmtAgo(line.savedAt, now) }}
      </span>
    </div>

    <p v-if="line.state === 'reading'" class="td-meta td-acc__wait" aria-busy="true">Reading what My account saved…</p>

    <template v-else-if="line.state === 'ok'">
      <p class="td-acc__lede">Your best next upgrades, by damage gained</p>
      <ol class="td-list td-acc__list" data-test-today-account-list>
        <li v-for="r in line.rows" :key="r.id">
          <RouterLink :to="r.to" class="td-acc__row" :data-test-today-account-item="r.characterId">
            <span class="td-acc__text">
              <span class="td-row__name">{{ characterShortName(r.characterId) }}</span>
              <span class="td-acc__change">{{ r.change }}</span>
            </span>
            <span class="td-acc__gain">
              <span class="td-num">{{ fmtSignedPct(r.gain) }}</span>
              <small>{{ r.scope === "team" ? "team damage" : "own damage" }}</small>
            </span>
          </RouterLink>
        </li>
      </ol>
      <RouterLink to="/account" class="td-acc__more plus-link" data-test-today-account-open>{{ line.before ? "Work them out again on My account ›" : "All upgrades on My account ›" }}</RouterLink>
    </template>

    <p v-else-if="line.state === 'nothing'" class="td-acc__line">
      Nothing left to gain from one more sequence, refinement, weapon or echo roll.
      <RouterLink to="/account" class="td-acc__more plus-link" data-test-today-account-open>My account ›</RouterLink>
    </p>

    <p v-else class="td-acc__line" data-test-today-account-missing>
      Your three best next upgrades show here once My account has worked them out for your account as it is now.
      <RouterLink to="/account" class="td-acc__more plus-link" data-test-today-account-open>Work them out on My account ›</RouterLink>
    </p>
  </section>
</template>

<script setup lang="ts">
// Wuthering Tools+ — the "For your account" card on /today: the saved invest plan (account/investCache.ts readSavedPlan)
// for the account as it is now, read through the same ranking fingerprint /account files it under. A plan saved for
// an older state of the account is never shown as today's: its steps still ahead stand here marked "from before your last
// change" (batch 36, account-14). With none kept the card says where the list is worked out, and a phone shows no card.
import { computed, onBeforeUnmount, onMounted, ref, toRaw, watch } from "vue";
import { storeToRefs } from "pinia";
import { RouterLink } from "vue-router";
import { useCharacterStore } from "../../../stores/character";
import { useInventoryStore } from "../../../stores/inventory";
import { useTeamRotationsStore } from "../../../stores/teamRotations";
import { isSetUpCharacter, rankingFingerprintNow } from "../accountFingerprint";
import { readEarlierPlan, readSavedPlan } from "../../account/investCache";
import { characterShortName } from "../../display/names";
import { fmtAgo, fmtSignedPct } from "../../display/format";
import { earlierLineOf, investByOf, investLineOf } from "../accountReads";
import type { InvestPlan } from "../../account/investPlan";

const characterStore = useCharacterStore();
const inventoryStore = useInventoryStore();
const teamStore = useTeamRotationsStore();
const { characters } = storeToRefs(characterStore) as unknown as { characters: { value: Record<string, Record<string, unknown>> } };
const { teams } = storeToRefs(teamStore) as unknown as { teams: { value: unknown[] } };

const setUp = computed(() => Object.values(characters.value ?? {}).filter((c) => isSetUpCharacter(c)).length);
const fingerprint = computed(() =>
  setUp.value ? rankingFingerprintNow(toRaw(characters.value ?? {}), toRaw(inventoryStore.echoes ?? []), toRaw(teams.value ?? [])) : "",
);

/** undefined while reading, null on a miss */
const saved = ref<{ plan: InvestPlan; savedAt: number } | null | undefined>(undefined);
/** the plan kept before the account's last change, read on a miss only */
const earlier = ref<{ plan: InvestPlan; savedAt: number } | null>(null);
let gen = 0;
/** quiet: keep what is shown while the read runs (a re-read when the tab comes back, no "Reading…" flash) */
async function read(fp: string, quiet = false): Promise<void> {
  const mine = ++gen;
  if (!fp) return void (saved.value = null);
  if (!quiet) saved.value = undefined;
  const hit = await readSavedPlan(fp).catch(() => null);
  const last = hit ? null : await readEarlierPlan(fp).catch(() => null);
  if (mine !== gen) return;
  earlier.value = last;
  saved.value = hit;
}
watch(fingerprint, (fp) => void read(fp), { immediate: true });
// /account may work the plan out in another tab while this one is open: read again when the player comes back to it
// (a change to the account itself reaches this tab through the stores, crossTabSync.ts, and moves the fingerprint)
const onVisible = (): void => {
  if (document.visibilityState === "visible" && fingerprint.value) void read(fingerprint.value, true);
};
onMounted(() => document.addEventListener("visibilitychange", onVisible));
onBeforeUnmount(() => document.removeEventListener("visibilitychange", onVisible));

const investBy = (() => {
  try {
    return investByOf(localStorage.getItem("wtplus:account:prefs"));
  } catch {
    return "team" as const;
  }
})();
const line = computed(() => {
  const now = investLineOf(setUp.value, saved.value, investBy);
  return now.state === "missing" ? (earlierLineOf(earlier.value, characters.value ?? {}, investBy) ?? now) : now;
});

// "3 h ago" moves on while the page is open
const now = ref(Date.now());
const tick = setInterval(() => (now.value = Date.now()), 60_000);
onBeforeUnmount(() => clearInterval(tick));
</script>

<style scoped>
/* the room of a three-row list from the first paint while the saved read arrives, so nothing under it jumps */
.td-acc[data-state="reading"] {
  min-height: 15.5rem;
}
/* nothing worked out yet: on a phone the way to My account is one tab away, and the room goes to the day */
@media (max-width: 767px) {
  .td-acc--empty {
    display: none;
  }
}
.td-acc__wait {
  margin: 0;
}
.td-acc__lede {
  margin: 0 0 0.25rem;
  font-size: 0.78rem;
  color: oklch(var(--bc) / 0.7);
}
.td-acc__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  min-height: 2.75rem;
  padding: 0.45rem 0.1rem;
  color: inherit;
  text-decoration: none;
  border-radius: 0.5rem;
}
.td-acc__row:hover .td-row__name {
  color: oklch(var(--p));
  text-decoration: underline;
}
.td-acc__row:focus-visible {
  outline: 2px solid oklch(var(--p));
  outline-offset: 2px;
}
.td-acc__text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.td-acc__change {
  font-size: 0.75rem;
  color: oklch(var(--bc) / 0.7);
  overflow-wrap: anywhere;
}
.td-acc__gain {
  flex-shrink: 0;
  text-align: right;
  font-size: 0.9rem;
  font-weight: 700;
  color: oklch(var(--su));
}
.td-acc__gain small {
  display: block;
  font-size: var(--plus-fs-micro);
  font-weight: 600;
  color: oklch(var(--bc) / 0.6);
}
.td-acc__line {
  margin: 0;
  font-size: 0.82rem;
  line-height: 1.5;
  color: oklch(var(--bc) / 0.75);
}
.td-acc__more {
  display: inline-flex;
  align-items: center;
  min-height: 2.75rem;
  font-size: 0.82rem;
  font-weight: 600;
}
/* after a sentence: a line of its own. Inside the text its height pushed the paragraph's last line away from the others */
.td-acc__line .td-acc__more {
  display: flex;
}
</style>
