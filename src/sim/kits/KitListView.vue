<template>
  <Nav cur-page="kit" :disable-mobile-nav="true"></Nav>
  <div class="kit plus-page" data-test-kit-list>
    <PlusPageHeader title="Resonator briefs" intro="How each resonator is played, what to build, their best teams and what each sequence is worth." />

    <FilterBar
      v-model:query="query"
      v-model:values="picked"
      label="Filter the briefs"
      placeholder="Search a resonator"
      :groups="groups"
      :summary="countText"
      :search-attrs="{ 'data-test-kit-search': '' }"
      :summary-attrs="{ 'data-test-kit-count': '', role: 'status' }" />

    <EmptyState v-if="!shown.length" :title="`No brief matches${query.trim() ? ` “${query.trim()}”` : ''}`" compact data-test-kit-empty>
      <template #actions><button type="button" class="plus-btn" data-test-kit-clear @click="clear">Show every brief</button></template>
    </EmptyState>

    <section v-if="mine.length" aria-labelledby="kit-mine-h">
      <SectionHead id="kit-mine-h" title="On your account" :count="mine.length" />
      <ul class="kit-grid kit-grid--tiles" data-test-kit-mine>
        <li v-for="k in mine" :key="k.name">
          <RouterLink :to="k.path" class="kit-row kit-tile" :style="{ '--kit-el': elementColor(k.element) }" :data-test-kit-row="k.slug">
            <CharacterAvatar :id="k.key" :size="64" dot :ring="elementColor(k.element)" title="" />
            <span class="kit-row__body">
              <span class="kit-row__name">{{ k.label }}</span>
              <span class="kit-muted kit-tile__el">{{ k.element }} · {{ k.weapon }}</span>
              <span class="kit-row__meta">
                <span class="kit-chip kit-chip--own" :title="`Sequence ${k.sequence}, ${k.weaponName} at refinement rank ${k.refinement}`">S{{ k.sequence }} · {{ k.weaponName }} R{{ k.refinement }}</span>
                <span v-for="r in k.roles" :key="r" class="kit-chip">{{ ROLE_LABEL[r] }}</span>
              </span>
            </span>
          </RouterLink>
        </li>
      </ul>
    </section>

    <section v-if="others.length" aria-labelledby="kit-others-h">
      <SectionHead id="kit-others-h" :title="mine.length ? 'Not set up on your account' : 'Every resonator with a brief'" :count="others.length" />
      <ul class="kit-grid kit-grid--tiles" data-test-kit-others>
        <li v-for="k in others" :key="k.name">
          <RouterLink :to="k.path" class="kit-row kit-tile" :style="{ '--kit-el': elementColor(k.element) }" :data-test-kit-row="k.slug">
            <CharacterAvatar :id="k.key" :size="64" dot title="" />
            <span class="kit-row__body">
              <span class="kit-row__name">{{ k.label }}</span>
              <span class="kit-row__meta">
                <span class="kit-chip">{{ k.element }} · {{ k.weapon }}</span>
                <span v-for="r in k.roles" :key="r" class="kit-chip">{{ ROLE_LABEL[r] }}</span>
              </span>
            </span>
          </RouterLink>
        </li>
      </ul>
    </section>

    <Fold card data-test-kit-source>
      <p class="kit-method">
        The briefs are built from wuwa_calc at {{ KIT_INDEX._meta.wuwaCalcCommit }}, {{ KIT_INDEX._meta.generated }}, and read against your account. A resonator shows here once both
        wuwa_calc and this app have them.
      </p>
    </Fold>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ — /kit: every resonator the app has a brief for (src/sim/kits/), the ones set up on the account
// first with their sequence and weapon rank, filtered by element, role and a search box. Reads the small index only
// (data/kitIndex.json); the briefs themselves load when one is opened.
import { computed, ref, watch } from "vue";
import { storeToRefs } from "pinia";
import { useRoute, useRouter } from "vue-router";
import Nav from "../../components/navigation/Nav.vue";
import { useDocumentTitle } from "../../composables/useDocumentTitle";
import { useCharacterStore } from "../../stores/character";
import { accountCharacterOf } from "../account/accountState";
import CharacterAvatar from "../display/CharacterAvatar.vue";
import { characterShortName, characterSortName, elementColor, isRosterCharacter, weaponDisplayName } from "../display/names";
import { accountKeyOf } from "../rankings/rileyNames";
import { ROLE_LABEL, filterKits, kitPath, kitSlug, kitsInApp, rolesOf, type KitIndexEntry, type KitRole } from "./kits";
import { KIT_INDEX, KIT_INDEX_ENTRIES } from "./load";
import EmptyState from "../ui/EmptyState.vue";
import FilterBar, { type FilterGroup } from "../ui/FilterBar.vue";
import Fold from "../ui/Fold.vue";
import PlusPageHeader from "../ui/PlusPageHeader.vue";
import SectionHead from "../ui/SectionHead.vue";
import "./kits.css";

useDocumentTitle(
  "Resonator briefs — Wuthering Waves Calculator & Optimizer",
  "A brief per Wuthering Waves resonator from the wuwa_calc engine: how they are played, builds, the sequences that change the rotation, best teams and what each sequence and weapon is worth, read against your account.",
);

const ROLES: KitRole[] = ["main", "support", "sustain"];
const ROLE_HELP: Record<KitRole, string> = {
  main: "Fielded as the main damage dealer in at least one of Riley's teams",
  support: "Fielded in a support slot in at least one of Riley's teams",
  sustain: "One of the healers and shielders Riley's table treats as interchangeable",
};

const { characters } = storeToRefs(useCharacterStore()) as unknown as { characters: { value: Record<string, Record<string, any>> } };

// the filters live in the address (/kit?element=Fusion&role=main&q=aem): Back from a brief lands on the list as it
// was left, and a filtered list can be bookmarked. Replaced, not pushed, so typing adds nothing to Back's stack.
const route = useRoute();
const router = useRouter();
const one = (v: unknown): string => (typeof v === "string" ? v : "");
const query = ref(one(route.query.q));
const element = ref<string | null>(one(route.query.element) || null);
const role = ref<KitRole | null>(ROLES.includes(one(route.query.role) as KitRole) ? (one(route.query.role) as KitRole) : null);
function clear(): void {
  query.value = "";
  element.value = null;
  role.value = null;
}
watch([query, element, role], () => {
  const next = { ...(element.value ? { element: element.value } : {}), ...(role.value ? { role: role.value } : {}), ...(query.value.trim() ? { q: query.value.trim() } : {}) };
  void router.replace({ query: next });
});

interface Row extends KitIndexEntry {
  /** the key the account plays them under (a male Rover) */
  key: string;
  label: string;
  slug: string;
  path: string;
  roles: KitRole[];
  owned: boolean;
  sequence: number;
  weaponName: string;
  refinement: number;
}

/** the briefs the app shows: its own character list decides (a kit of a resonator it lacks is left out) */
const all = computed<Row[]>(() =>
  kitsInApp(KIT_INDEX_ENTRIES, isRosterCharacter).map((k) => {
    const key = accountKeyOf(k.appKey, characters.value ?? {});
    const side = accountCharacterOf(key, characters.value?.[key]);
    return { ...k, key, label: characterShortName(key), slug: kitSlug(k.name), path: kitPath(k.name), roles: rolesOf(k), owned: side.owned, sequence: side.sequence, weaponName: weaponDisplayName(side.weapon), refinement: side.refinement };
  }),
);
const elements = computed(() => [...new Set(all.value.map((k) => k.element))].sort());
// an element the address names and no brief has (a typo, an old link) filters nothing out
if (element.value && !KIT_INDEX_ENTRIES.some((k) => k.element === element.value)) element.value = null;
const shown = computed(() =>
  filterKits(all.value, { element: element.value, role: role.value, query: query.value }, (k) => k.label).sort((a, b) => characterSortName(a.key).localeCompare(characterSortName(b.key))),
);
const mine = computed(() => shown.value.filter((k) => k.owned));
const others = computed(() => shown.value.filter((k) => !k.owned));
const countText = computed(
  () => (shown.value.length === all.value.length ? `${all.value.length} briefs` : `${shown.value.length} of ${all.value.length} briefs`) + (mine.value.length ? ` · ${mine.value.length} on your account` : ""),
);

const ANY = "all";
const groups = computed<FilterGroup[]>(() => [
  { id: "element", label: "Element", all: ANY, options: [{ value: ANY, label: "All", attrs: { "data-test-kit-element": ANY } }, ...elements.value.map((e) => ({ value: e, label: e, attrs: { "data-test-kit-element": e } }))] },
  { id: "role", label: "Role", all: ANY, options: [{ value: ANY, label: "All", attrs: { "data-test-kit-role": ANY } }, ...ROLES.map((r) => ({ value: r, label: ROLE_LABEL[r], attrs: { "data-test-kit-role": r, title: ROLE_HELP[r] } }))] },
]);
const picked = computed<Record<string, string>>({
  get: () => ({ element: element.value ?? ANY, role: role.value ?? ANY }),
  set: (v) => {
    element.value = v.element && v.element !== ANY ? v.element : null;
    role.value = v.role && v.role !== ANY ? (v.role as KitRole) : null;
  },
});
</script>
