<template>
  <Nav cur-page="buffs" :disable-mobile-nav="true"></Nav>
  <div class="plus-page plus-stack bf" data-test-buffs>
    <PlusPageHeader title="Buff finder" intro="Every buff a teammate can bring. Pick a resonator to see which ones reach their damage." />

    <!-- the resonator asked for comes first, then the search; the chips fold behind one button on a phone (batch 31) -->
    <section class="plus-stack plus-stack--item" aria-label="Filter the buffs">
      <FilterBar
        v-model:query="query"
        v-model:values="picked"
        label="Filter the buffs"
        placeholder="Search buffs"
        :groups="groups"
        :extra-on="mineOnly ? 1 : 0"
        :summary="countText"
        :search-attrs="{ 'data-test-buffs-search': '' }"
        :summary-attrs="{ 'data-test-buffs-count': '', role: 'status' }"
        @clear="mineOnly = false">
        <template #lead>
          <label class="bf-for">
            <span class="bf-for__label">Buffs that fit</span>
            <select v-model="forKey" class="select select-bordered select-sm bf-select" data-test-buffs-for @change="forMissing = ''">
              <option value="">Any resonator</option>
              <optgroup v-if="mineOptions.length" label="On your account">
                <option v-for="o in mineOptions" :key="o.key" :value="o.slug">{{ o.label }}</option>
              </optgroup>
              <optgroup :label="mineOptions.length ? 'Everyone else' : 'Resonators'">
                <option v-for="o in otherOptions" :key="o.key" :value="o.slug">{{ o.label }}</option>
              </optgroup>
            </select>
          </label>
        </template>
        <template #groups>
          <label class="bf-mine">
            <input v-model="mineOnly" type="checkbox" class="checkbox checkbox-sm" :disabled="has.empty && !mineOnly" data-test-buffs-mine />
            <span>Only what my account has<template v-if="has.empty"> (no account in this browser yet)</template></span>
          </label>
        </template>
      </FilterBar>
      <!-- an address naming nobody the app has a brief for: said, as /kit says it, instead of a silent full list -->
      <p v-if="forMissing" class="plus-section-sub" role="status" data-test-buffs-for-missing>No brief for “{{ forMissing }}”, so this is the whole list. Pick a resonator above.</p>
    </section>

    <!-- the resonator the list is held against: where their damage comes from, so "reaches 96%" can be checked -->
    <section v-if="who" class="plus-card bf-who" :aria-label="`Buffs that fit ${who.label}`" data-test-buffs-who>
      <CharacterAvatar :id="who.accountKey" :size="44" dot title="" />
      <div class="bf-who__body">
        <p class="bf-who__mix">
          <b>{{ who.label }}</b> · {{ who.element }}<template v-if="mixText"> · their own damage: {{ mixText }}</template>
        </p>
        <p v-if="briefs === 'loading'" class="plus-section-sub" data-test-buffs-mix-loading>Reading where {{ who.label }}'s damage comes from…</p>
        <p v-else-if="briefs === 'failed'" class="plus-section-sub" role="alert" data-test-buffs-mix-failed>
          {{ who.label }}'s brief did not load, so the list is matched on their element only.
          <button type="button" class="plus-link bf-tap" data-test-buffs-mix-retry @click="loadBriefs">{{ TRY_AGAIN }}</button>
        </p>
      </div>
      <RouterLink :to="who.briefPath" class="plus-btn bf-who__go">{{ who.label }}'s brief</RouterLink>
    </section>

    <EmptyState v-if="!rows.length" :title="emptyTitle" compact data-test-buffs-empty>
      <template #actions><button type="button" class="plus-btn" data-test-buffs-clear @click="clear">Show every buff</button></template>
    </EmptyState>

    <section v-for="s in sections" :key="s.id" :aria-labelledby="`bf-h-${s.id}`" :data-test-buffs-section="s.id">
      <SectionHead :id="`bf-h-${s.id}`" :title="s.label" :count="s.rows.length" :sub="s.means" />
      <ul class="plus-card bf-list">
        <li v-for="r in s.shown" :key="r.buff.id" class="bf-row" :data-test-buffs-row="r.buff.id" :data-owned="r.owned.state">
          <!-- who gives it -->
          <div class="bf-row__who">
            <CharacterAvatar v-if="r.buff.kind === 'resonator'" :id="r.accountKey" :size="36" dot title="" />
            <WeaponIcon v-else-if="r.buff.kind === 'weapon'" :weapon-key="r.buff.providerKey" :size="36" :title="null" />
            <img v-else-if="r.buff.imageUrl && !broken.has(r.buff.id)" :src="r.buff.imageUrl" alt="" width="36" height="36" loading="lazy" class="bf-icon" @error="broken.add(r.buff.id)" />
            <span v-else class="bf-icon bf-icon--none" aria-hidden="true"></span>
            <div class="min-w-0">
              <RouterLink v-if="r.briefPath" :to="r.briefPath" class="bf-provider bf-tap" :title="`${r.provider}'s brief`">{{ r.provider }}</RouterLink>
              <span v-else class="bf-provider">{{ r.provider }}</span>
              <!-- a resonator's portrait says what it is; the other three look alike without the word -->
              <div class="bf-row__buff"><template v-if="r.buff.kind !== 'resonator'">{{ KIND_LABEL[r.buff.kind] }}<template v-if="!r.sameName"> · </template></template><template v-if="!r.sameName">{{ r.buff.name }}</template></div>
            </div>
          </div>
          <!-- what it raises, by how much -->
          <ul class="bf-effects" data-test-buffs-effects>
            <li v-for="e in r.effects" :key="e.key" :class="{ 'bf-effect--off': e.off }">
              <b>{{ e.text }}</b><span v-if="e.note"> ({{ e.note }})</span><span v-if="e.only"> · only for {{ e.only }}</span>
            </li>
          </ul>
          <!-- who can take it, and how much of their damage it reaches -->
          <div class="bf-row__how">
            <p v-if="r.conditions.length" class="bf-cond">{{ r.conditions.join(" · ") }}</p>
            <!-- said where it is the exception: most buffs of a list held against somebody reach all of their damage -->
            <p v-if="r.fitLine && !r.fitsAll" class="bf-fit" data-test-buffs-fit>
              <span class="bf-fit__bar" aria-hidden="true"><span :style="{ width: `${r.fitWidth}%` }"></span></span>
              <span>{{ r.fitLine }}</span>
            </p>
            <Fold v-if="r.buff.text" title="The game's wording" class="bf-more"><p>{{ r.buff.text }}</p></Fold>
          </div>
          <!-- whether the account has it, once. With no account in the browser there is nothing to hold a buff against -->
          <p v-if="!has.empty" class="bf-own" :class="`bf-own--${r.owned.state}`">
            <b data-test-buffs-owned><span aria-hidden="true">{{ OWN_MARK[r.owned.state] }}</span> {{ OWN_LABEL[r.owned.state] }}</b>
            <span v-if="r.ownNote" class="bf-own__note">{{ r.ownNote }}</span>
          </p>
        </li>
      </ul>
      <button v-if="s.folds" type="button" class="plus-btn bf-fold" :aria-expanded="s.open" :data-test-buffs-more="s.id" @click="toggle(s.id)">
        {{ s.open ? `Show the first ${FOLD}` : `Show all ${s.rows.length} under ${s.label}` }}
      </button>
    </section>

    <Fold v-if="who && faint.length" card :title="`${faint.length} more reach under ${Math.round(MIN_FIT * 100)}% of ${who.label}'s damage`" data-test-buffs-faint>
      <ul class="bf-faint">
        <li v-for="r in faint" :key="r.buff.id">
          <b>{{ r.provider }}</b>: {{ r.buff.name }}, {{ r.effects.map((e) => e.text).join(", ") }}. {{ sentence(r.fitLine ?? "") }}
        </li>
      </ul>
    </Fold>

    <Fold card data-test-buffs-source>
      <div class="bf-method">
        <p>
          {{ index.length }} buffs from {{ providerCount }} resonators, weapons, Sonata Effects and echoes, from the calculator's own Team Buffs lists: a figure here is the
          figure the calculator uses. A range is its least and its most: one stack to all of them, refinement rank 1 to 5, or a buff that grows with its owner's stat.
        </p>
        <p>"Next resonator only" is a buff an Outro hands to whoever comes on field next.</p>
        <p v-if="who && mixText">
          The shares are {{ who.label }}'s own hits in their best wuwa_calc team at S6 with R5 weapons ({{ basis }}); at another sequence they can shift. A buff is listed when it
          reaches at least {{ Math.round(MIN_FIT * 100) }}% of that damage. The buffs of {{ who.label }}'s own kit are left out: this is what a teammate adds.
        </p>
        <p>
          Whether a buff is up when your damage lands depends on the rotation. <RouterLink to="/rotation" class="plus-link">Rotation cue cards</RouterLink> show each buff's uptime in
          a real loop.
        </p>
      </div>
    </Fold>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ — /buffs, the Buff finder (batch 14, 2026-12-03; buffIndex.ts holds the rules). The list is
// the calculator's own team-buff definitions; the page adds three reads of them: a search by what a buff raises, a
// match against one resonator's damage (their brief's mix, fetched when one is picked), and what the account has.
import { computed, reactive, ref, watch } from "vue";
import { TRY_AGAIN } from "../display/terms";
import { storeToRefs } from "pinia";
import { useRoute, useRouter } from "vue-router";
import Nav from "../../components/navigation/Nav.vue";
import EmptyState from "../ui/EmptyState.vue";
import FilterBar, { type FilterGroup } from "../ui/FilterBar.vue";
import Fold from "../ui/Fold.vue";
import PlusPageHeader from "../ui/PlusPageHeader.vue";
import SectionHead from "../ui/SectionHead.vue";
import { useDocumentTitle } from "../../composables/useDocumentTitle";
import { useCharacterStore } from "../../stores/character";
import { useInventoryStore } from "../../stores/inventory";
import { accountCharacterOf } from "../account/accountState";
import { accountHasOf, findKitByAnyName, indexOptions, sameResonator, traitsOf } from "./buffAccount";
import CharacterAvatar from "../display/CharacterAvatar.vue";
import { characterShortName, characterSortName, isRosterCharacter, weaponDisplayName } from "../display/names";
import WeaponIcon from "../display/WeaponIcon.vue";
import { sonataName } from "../echoPlan/catalog";
import briefsUrl from "../kits/data/kits.json?url"; // the file's address, not its contents: fetched when a resonator is picked
import { kitPath, kitSlug, kitsInApp, type KitsFile } from "../kits/kits";
import { BriefsError, KIT_INDEX_ENTRIES, loadKits } from "../kits/load";
import { ifCalledOff, reloadOnce } from "../perf/chunkReload";
import { accountKeyOf, roverTwinOf, sameKit } from "../rankings/rileyNames";
import {
  EFFECT_GROUPS,
  buildBuffIndex,
  conditionsOf,
  effectText,
  fitOf,
  fitText,
  matches,
  ownedOf,
  profileOf,
  rangeNote,
  sortBuffs,
  worthOf,
  type AccountHas,
  type EffectGroup,
  type FinderBuff,
  type FinderKind,
  type Fit,
  type Owned,
  type OwnedState,
} from "./buffIndex";
import "./buffFinder.css";

useDocumentTitle(
  "Buff finder — Wuthering Waves Calculator & Optimizer",
  "Every team buff in Wuthering Waves by what it raises: resonator kits, weapons, Sonata Effects and echoes, matched against a resonator's damage and against what your account has.",
);

const ELEMENTS = ["Aero", "Electro", "Fusion", "Glacio", "Havoc", "Spectro"];
const KINDS: Array<{ id: FinderKind; label: string }> = [
  { id: "resonator", label: "Resonators" },
  { id: "weapon", label: "Weapons" },
  { id: "set", label: "Sonata Effects" },
  { id: "echo", label: "Echoes" },
];
const KIND_LABEL: Record<FinderKind, string> = { resonator: "Resonator", weapon: "Weapon", set: "5-piece Sonata Effect", echo: "Main echo" };
const OWN_LABEL: Record<OwnedState, string> = { have: "You have it", short: "Not yet", none: "Not yours" };
// a mark beside the words, so the state never rests on the badge's colour
const OWN_MARK: Record<OwnedState, string> = { have: "✓", short: "◐", none: "○" };
/** A buff reaching less of a resonator's damage than this is listed apart: it fits by the letter, not in practice. */
const MIN_FIT = 0.05;
/** A section shows this many rows until it is opened: 198 cards in one column are 35,000 px on a phone. */
const FOLD = 6;

/* eslint-disable @typescript-eslint/no-explicit-any */
const { characters } = storeToRefs(useCharacterStore()) as unknown as { characters: { value: Record<string, Record<string, any>> } };
const inventory = useInventoryStore() as unknown as { echoes: Array<Record<string, any>> };

const index = buildBuffIndex(indexOptions(isRosterCharacter));
const providerCount = new Set(index.map((b) => `${b.kind}:${b.providerKey}`)).size;
const broken = reactive(new Set<string>());

/* ---- the filters, kept in the address (/buffs?for=xuanling&group=amplify): Back from a brief lands on the list as
   it was left. Replaced, not pushed, so typing adds nothing to Back's stack. ---- */
const route = useRoute();
const router = useRouter();
const one = (v: unknown): string => (typeof v === "string" ? v : "");
const query = ref(one(route.query.q));
const group = ref<EffectGroup | null>(EFFECT_GROUPS.some((g) => g.id === one(route.query.group)) ? (one(route.query.group) as EffectGroup) : null);
const element = ref<string | null>(ELEMENTS.includes(one(route.query.element)) ? one(route.query.element) : null);
const kind = ref<FinderKind | null>(KINDS.some((k) => k.id === one(route.query.from)) ? (one(route.query.from) as FinderKind) : null);
const mineOnly = ref(one(route.query.mine) === "1");
const forKey = ref(one(route.query.for).trim());
/** a `for=` that names nobody: said on the page (the address is then cleaned) */
const forMissing = ref("");
function clear(): void {
  query.value = "";
  group.value = null;
  element.value = null;
  kind.value = null;
  mineOnly.value = false;
}
/** The three rows of chips. "any" lifts a filter ("all" is a group of its own: All DMG). A resonator's own element is
 *  the filter while one is picked, so that row steps aside. */
const ANY = "any";
const chips = (hook: string, options: Array<{ id: string; label: string; means?: string }>): FilterGroup["options"] =>
  [{ id: ANY, label: "All" }, ...options].map((o) => ({ value: o.id, label: o.label, attrs: { [hook]: o.id, ...("means" in o && o.means ? { title: o.means } : {}) } }));
const groups = computed<FilterGroup[]>(() => [
  { id: "group", label: "Raises", all: ANY, options: chips("data-test-buffs-group", EFFECT_GROUPS) },
  ...(who.value ? [] : [{ id: "element", label: "Element", all: ANY, options: chips("data-test-buffs-element", ELEMENTS.map((e) => ({ id: e, label: e }))) }]),
  { id: "from", label: "From", all: ANY, options: chips("data-test-buffs-kind", KINDS) },
]);
const picked = computed<Record<string, string>>({
  get: () => ({ group: group.value ?? ANY, element: element.value ?? ANY, from: kind.value ?? ANY }),
  set: (v) => {
    group.value = v.group && v.group !== ANY ? (v.group as EffectGroup) : null;
    element.value = v.element && v.element !== ANY ? v.element : null;
    kind.value = v.from && v.from !== ANY ? (v.from as FinderKind) : null;
  },
});
watch([query, group, element, kind, mineOnly, forKey], () => {
  const next = {
    ...(forKey.value ? { for: forKey.value } : {}),
    ...(group.value ? { group: group.value } : {}),
    ...(element.value && !who.value ? { element: element.value } : {}),
    ...(kind.value ? { from: kind.value } : {}),
    ...(mineOnly.value ? { mine: "1" } : {}),
    ...(query.value.trim() ? { q: query.value.trim() } : {}),
  };
  void router.replace({ query: next });
});

/* ---- the account ---- */
const has = computed<AccountHas>(() => accountHasOf(characters.value, inventory.echoes, roverTwinOf));
const accountKey = (key: string): string => accountKeyOf(key, characters.value ?? {});

/* ---- the resonator the list is held against ---- */
interface Option {
  key: string;
  slug: string;
  label: string;
  owned: boolean;
}
const options = computed<Option[]>(() =>
  kitsInApp(KIT_INDEX_ENTRIES, isRosterCharacter)
    .map((k) => {
      const key = accountKey(k.appKey);
      return { key: k.appKey, slug: kitSlug(k.name), label: characterShortName(key), owned: accountCharacterOf(key, characters.value?.[key]).owned };
    })
    .sort((a, b) => characterSortName(a.key).localeCompare(characterSortName(b.key))),
);
const mineOptions = computed(() => options.value.filter((o) => o.owned));
const otherOptions = computed(() => options.value.filter((o) => !o.owned));

// the name as /kit and the CLI take it: a slug, Riley's name, an app key in any case, the name the app shows
const kitEntry = computed(() => (forKey.value ? findKitByAnyName(kitsInApp(KIT_INDEX_ENTRIES, isRosterCharacter), forKey.value, (k) => characterShortName(accountKey(k))) : null));
// the address keeps the brief's own slug (what the picker's options are); a name nobody answers to (a typo, an old
// link, a resonator the app holds back) is said and filters nothing out
watch(
  kitEntry,
  (k) => {
    if (!forKey.value) return;
    if (!k) {
      forMissing.value = forKey.value;
      forKey.value = "";
    } else {
      forMissing.value = "";
      if (forKey.value !== kitSlug(k.name)) forKey.value = kitSlug(k.name);
    }
  },
  { immediate: true },
);

const file = ref<KitsFile | null>(null);
const briefs = ref<"idle" | "loading" | "ready" | "failed">("idle");
async function loadBriefs(): Promise<void> {
  briefs.value = "loading";
  try {
    file.value = await loadKits(briefsUrl);
    briefs.value = "ready";
  } catch (err) {
    // a tab older than the site asks for a briefs file the new build no longer has: one guarded reload fetches the
    // new page, as the brief page does (KitBriefView.vue); a dropped connection stays here, where Try again works
    const failed = (): void => void (briefs.value = "failed");
    if (err instanceof BriefsError && err.kind === "stale" && reloadOnce()) ifCalledOff(failed);
    else failed();
  }
}
watch(
  kitEntry,
  (k) => {
    if (k && !file.value && briefs.value !== "loading") void loadBriefs();
  },
  { immediate: true },
);

const who = computed(() => {
  const k = kitEntry.value;
  if (!k) return null;
  const key = accountKey(k.appKey);
  const mix = file.value?.kits[k.name]?.mix ?? null;
  return { name: k.name, appKey: k.appKey, accountKey: key, label: characterShortName(key), element: k.element, briefPath: kitPath(k.name), mix, profile: profileOf(k.appKey, k.element, mix, traitsOf(k.appKey)) };
});
const mixText = computed(() => (who.value?.mix?.types.length ? who.value.mix.types.map(([t, p]) => `${t} ${p}%`).join(", ") : ""));
const basis = computed(() => (file.value ? `wuwa_calc ${file.value._meta.wuwaCalcCommit}` : ""));

/* ---- the rows ---- */
interface Row {
  buff: FinderBuff;
  provider: string;
  accountKey: string;
  briefPath: string | null;
  owned: Owned;
  /** what the mark does not say already: whose copy, which sequence it needs. Null when the note only repeats it */
  ownNote: string | null;
  fit: Fit | null;
  worth: number;
  fitLine: string | null;
  /** the buff reaches all of the damage: the row says nothing about it */
  fitsAll: boolean;
  /** the buff is called what its weapon, Sonata or echo is called: named once */
  sameName: boolean;
  fitWidth: number;
  effects: Array<{ key: string; text: string; note: string | null; only: string | null; off: boolean }>;
  conditions: string[];
}

const providerName = (b: FinderBuff): string =>
  b.kind === "resonator" ? characterShortName(accountKey(b.providerKey)) : b.kind === "weapon" ? weaponDisplayName(b.providerKey) || b.name : b.kind === "set" ? sonataName(b.providerKey) : b.name;
const briefOf = (b: FinderBuff): string | null => {
  if (b.kind !== "resonator") return null;
  const k = KIT_INDEX_ENTRIES.find((e) => sameKit(e.appKey, b.providerKey));
  return k && isRosterCharacter(k.appKey) ? kitPath(k.name) : null;
};
const sentence = (s: string): string => (s ? `${s[0]!.toUpperCase()}${s.slice(1)}` : "");

const allRows = computed<Row[]>(() =>
  index.map((buff) => {
    const owned = ownedOf(buff, has.value, { character: (k) => characterShortName(k) });
    // with a group chosen the fit is that group's: "Element DMG that fits X" lists no buff for its ATK
    const fit = who.value ? fitOf(buff, who.value.profile, sameResonator, group.value) : null;
    const conditions = conditionsOf(buff);
    return {
      buff,
      provider: providerName(buff),
      accountKey: buff.kind === "resonator" ? accountKey(buff.providerKey) : buff.providerKey,
      briefPath: briefOf(buff),
      owned,
      ownNote: owned.state === "none" || owned.note === "on your account" ? null : sentence(owned.note),
      fit,
      worth: worthOf(buff, who.value?.profile ?? null),
      // a buff of several effects names the one the line is about
      fitLine: fit && who.value ? `${buff.effects.length > 1 ? `${fit.effect.label}: ` : ""}${fitText(fit, who.value.label)}` : null,
      fitsAll: fit != null && fit.coverage != null && fit.coverage >= 0.995,
      sameName: buff.kind !== "resonator" && buff.name === providerName(buff),
      fitWidth: fit ? Math.max(3, Math.round((fit.coverage ?? 0.5) * 100)) : 0,
      effects: buff.effects.map((e, i) => ({
        key: `${e.modifier}:${i}`,
        text: effectText(e),
        note: rangeNote(buff, e),
        only: e.only ? [...new Set(e.only.map((k) => characterShortName(accountKey(k)) || k))].join(", ") : null,
        // with a resonator chosen, an effect that does not reach them is shown dimmed, not hidden: the buff still has it
        off: Boolean(who.value && fit && fit.effect !== e && !fitOf({ ...buff, effects: [e] }, who.value.profile, sameResonator)),
      })),
      conditions,
    };
  }),
);

const passes = (r: Row): boolean =>
  matches(r.buff, { group: group.value, element: who.value ? null : element.value, kind: kind.value, query: query.value }, r.provider) && (!mineOnly.value || r.owned.state === "have");
/** with a resonator chosen: the buffs that reach their damage, the faint ones kept apart */
const fitting = computed(() => (who.value ? allRows.value.filter((r) => r.fit && passes(r)) : allRows.value.filter(passes)));
const rows = computed(() => (who.value ? fitting.value.filter((r) => r.fit!.coverage == null || r.fit!.coverage >= MIN_FIT) : fitting.value));
const faint = computed(() => (who.value ? sortBuffs(fitting.value.filter((r) => r.fit!.coverage != null && r.fit!.coverage < MIN_FIT)) : []));

const opened = reactive(new Set<EffectGroup>());
function toggle(id: EffectGroup): void {
  if (opened.has(id)) opened.delete(id);
  else opened.add(id);
}

/** a buff is listed once, under the first group (in the page's order) one of its effects belongs to; with a resonator
 *  chosen, under the group of the effect that reaches them */
const sections = computed(() => {
  const wanted = group.value;
  const groupOf = (r: Row): EffectGroup => {
    if (wanted) return wanted;
    if (r.fit) return r.fit.effect.group;
    return EFFECT_GROUPS.find((g) => r.buff.effects.some((e) => e.group === g.id))?.id ?? "other";
  };
  const all = EFFECT_GROUPS.map((g) => ({ ...g, rows: sortBuffs(rows.value.filter((r) => groupOf(r) === g.id)) })).filter((s) => s.rows.length);
  return all.map((s) => {
    // the one section a filter leaves is the list that was asked for; two rows past the fold are not worth a button
    const folds = all.length > 1 && s.rows.length > FOLD + 2;
    const open = !folds || opened.has(s.id);
    return { ...s, folds, open, shown: open ? s.rows : s.rows.slice(0, FOLD) };
  });
});

const emptyTitle = computed(() => `No buff matches${query.value.trim() ? ` “${query.value.trim()}”` : ""}${mineOnly.value ? " among what your account has" : ""}`);

const countText = computed(() => {
  const n = rows.value.length;
  const mine = rows.value.filter((r) => r.owned.state === "have").length;
  const head = who.value ? `${n} ${n === 1 ? "buff fits" : "buffs fit"} ${who.value.label}` : n === index.length ? `${n} buffs` : `${n} of ${index.length} buffs`;
  return mineOnly.value || !n || has.value.empty ? head : `${head} · ${mine} on your account`;
});
</script>
