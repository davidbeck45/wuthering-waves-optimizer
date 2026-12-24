<template>
  <section class="team-bar" :class="{ 'team-bar--card': card, 'team-bar--bare': bare }" lang="en" aria-label="This team">
    <div v-if="!bare" class="team-bar__team">
      <RouterLink v-if="back" :to="back.to" class="plus-btn plus-btn--ghost team-bar__back" :aria-label="back.label" v-bind="back.attrs">
        <svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M15 6l-6 6 6 6" stroke-linecap="round" stroke-linejoin="round" /></svg>
        <span class="team-bar__back-text">{{ back.label }}</span>
      </RouterLink>
      <TeamFaces class="team-bar__faces" :ids="ordered" :size="28" :dots="false" aria-hidden="true" />
      <component :is="`h${level}`" class="team-bar__name" :title="name || undefined" v-bind="nameAttrs">{{ title }}</component>
      <span v-if="chars && state !== 'none'" class="team-bar__dps" title="wuwa_calc's DPS for this team on the echoes you wear" v-bind="dpsAttrs"
        ><b class="plus-num">{{ dps == null ? (state === "loading" ? "\u2026" : "\u2014") : intText(dps) }}</b> DPS</span
      >
      <InfoPop v-if="marks.length" id="team-bar-note" :label="state === 'none' ? 'Not one of wuwa_calc\'s teams' : 'What this DPS counts'" align="right" class="team-bar__mark">
        <p v-for="m in marks" :key="m">{{ m }}</p>
      </InfoPop>
    </div>
    <div v-if="chars" class="team-bar__go">
      <nav class="plus-seg team-bar__places" aria-label="Tools for this team" data-test-team-tools>
        <template v-for="p in places" :key="p.id">
          <span v-if="p.off || (bare && here === p.place)" class="plus-seg__item" :aria-disabled="p.off || undefined" :aria-current="here === p.place ? 'page' : undefined" :data-test-team-place="p.place">{{ p.label }}</span>
          <RouterLink
            v-else
            :to="p.to"
            class="plus-seg__item"
            :aria-current="here === p.place ? 'page' : undefined"
            :title="p.title"
            :data-test-team-place="p.place"
            :data-test-team-plus-link="p.id"
            >{{ p.label }}</RouterLink
          >
        </template>
        <InfoPop id="team-bar-more" ref="more" label="More for this team" align="right" class="team-bar__more" data-test-team-more>
          <template #trigger>
            <span class="plus-seg__item" :class="{ 'plus-seg__item--on': here === 'timeline' }">{{ here === "timeline" ? "Timeline" : "More" }}</span>
          </template>
          <div class="team-bar__menu" data-test-team-menu @click="closeMenu">
            <RouterLink v-for="l in rest" :key="l.id" :to="l.to" class="team-bar__item" :data-test-team-plus-link="l.id">
              <b>{{ l.label }}</b><span>{{ l.title }}</span>
            </RouterLink>
            <h4 v-if="instead.length" class="team-bar__q">Who instead of</h4>
            <div v-if="instead.length" class="team-bar__who">
              <RouterLink v-for="w in instead" :key="w.id" :to="w.to" class="plus-btn" :aria-label="`Who instead of ${w.name}? Team rankings with the other two`" :data-test-team-instead="w.id">{{ w.name }}?</RouterLink>
            </div>
          </div>
        </InfoPop>
      </nav>
      <slot name="end" />
    </div>
    <p v-if="started" class="team-bar__last" data-test-team-started-last>
      The team you looked at last. <RouterLink v-if="back" :to="back.to" class="plus-link">Another team</RouterLink>
    </p>
    <slot />
  </section>
</template>

<script setup lang="ts">
// Wuthering Tools+ — one team's tools as one place (batch 36). Whichever page has a team open wears this bar at its top:
// the three, one DPS, and Play / Energy / Gear / Damage at the same spot, the page you are on marked. The strips it
// replaces stood 3.4 screens down on the cue card, 1.7 on Energy check and only at the end of Build my team, each in
// its own order and words. The DPS is the energy check's kept measurement (useEnergyNeeds: the team on the echoes worn),
// so the four pages read one figure and the engine is asked once.
//
//   <TeamBar :character-ids="keys" :team-id="savedId" here="play" :back="{ to: '/rotation?pick=1', label: 'All teams' }" />
//
// `hold`: the page is working the team out itself; the bar waits, so the same solve is not started twice.
// `bare`: the places alone, on a page that shows the three and a figure of its own (Team rankings' team page: a row of
// the table, not the team on the echoes worn). Nothing is measured for it.
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { RouterLink } from "vue-router";
import { characterShortName } from "../display/names";
import { teamTitle } from "../display/teamName";
import { memberIdOf } from "../energy/energyCheck";
import { intText } from "../energy/energyFormat";
import { useEnergyNeeds } from "../energy/useEnergyNeeds";
import { wornOffLines } from "../engine/wornWords";
import type { RotationTarget } from "../rotation/hash";
import InfoPop from "../ui/InfoPop.vue";
import TeamFaces from "../ui/TeamFaces.vue";
import { useTeamRotationsStore } from "../../stores/teamRotations";
import { rememberTeam, startedOnLast } from "./currentTeam";
import { notSetUpText, savedRotationOf, rankingsInsteadHash, teamCharsOf, teamPlaces, type TeamLinkId } from "./teamLinks";

type Place = "play" | "energy" | "gear" | "damage";
const props = withDefaults(
  defineProps<{
    characterIds: ReadonlyArray<string | null | undefined>;
    /** the saved team's id, when it is one */
    teamId?: string | null;
    /** the name it was saved with */
    name?: string | null;
    /** the page the bar stands on; "timeline" is under More */
    here?: Place | "timeline" | null;
    /** the exact /rotation row, when the page has one */
    rotationTarget?: RotationTarget | null;
    /** the way out: this page's list of teams */
    back?: { to: string; label: string; attrs?: Record<string, string> } | null;
    /** 1 where the team is the page's title */
    level?: 1 | 2 | 3;
    /** the page works this team out itself: measure once it has */
    hold?: boolean;
    /** a surface of its own, on a page that is not a plus page */
    card?: boolean;
    /** the places alone: the page names the team and its figure itself */
    bare?: boolean;
    /** the main DPS, where the page knows it before anything is measured */
    lead?: string | null;
    nameAttrs?: Record<string, string>;
    dpsAttrs?: Record<string, string>;
  }>(),
  { teamId: null, name: null, here: null, rotationTarget: null, back: null, level: 1, lead: null },
);

const store = useTeamRotationsStore() as unknown as { teams?: Array<{ id: string; characterIds: Array<string | null> }> };
const members = computed(() => props.characterIds.filter((c): c is string => !!c));
/** a full team: only those have a rotation, an energy check, a DPS */
const chars = computed(() => teamCharsOf(props.characterIds));
const key = computed(() => `${chars.value?.join("+") ?? ""}|${props.teamId ?? ""}`);

const energy = useEnergyNeeds();
const view = computed(() => (chars.value ? energy.viewOf(chars.value, undefined, { teamId: props.teamId }) : null));
const state = computed<"loading" | "ok" | "none" | "error">(() => {
  const s = view.value?.state;
  if (!s || s.status === "loading") return "loading";
  return s.status === "ok" ? "ok" : s.status === "error" ? "error" : "none";
});
const dps = computed(() => view.value?.energy?.total ?? null);
const main = computed(() => {
  if (props.lead && members.value.includes(props.lead)) return props.lead;
  const m = view.value?.energy?.members?.find((x) => x.mainDps);
  return m ? memberIdOf(m, members.value) : null;
});
const ordered = computed(() => (main.value ? [main.value, ...members.value.filter((c) => c !== main.value)] : members.value));
const title = computed(() => teamTitle(props.name, members.value, main.value));

/** what the figure could not count as worn, a member run without a build, or why there is none */
const marks = computed(() => {
  if (state.value === "none") return ["wuwa_calc has no rotation for these three, so there is no cue card, no energy check and no DPS for them. Gear and Damage work with any team."];
  const list = view.value?.energy?.members ?? [];
  return [...wornOffLines(list).map((l) => l.text), notSetUpText(list)].filter(Boolean);
});

const links = computed(() =>
  chars.value
    ? teamPlaces(ordered.value, { savedTeamId: props.teamId, rotationTarget: props.rotationTarget ?? savedRotationOf(ordered.value, props.teamId, store.teams ?? []), buffsFor: main.value })
    : [],
);
const PLACES: ReadonlyArray<{ place: Place; id: TeamLinkId; label: string }> = [
  { place: "play", id: "cue", label: "Play" },
  { place: "energy", id: "energy", label: "Energy" },
  { place: "gear", id: "build", label: "Gear" },
  { place: "damage", id: "damage", label: "Damage" },
];
const places = computed(() =>
  PLACES.map((p) => {
    const l = links.value.find((x) => x.id === p.id)!;
    return { ...p, to: l.to, title: l.title, off: state.value === "none" && (p.place === "play" || p.place === "energy") };
  }),
);
const REST: readonly TeamLinkId[] = ["timeline", "rankings", "buffs", "endgame"];
const rest = computed(() => REST.filter((id) => !(state.value === "none" && id !== "buffs" && id !== "endgame")).map((id) => links.value.find((l) => l.id === id)!).filter(Boolean));
/** "who instead of X?", for the two beside the main DPS: the teams that main DPS leads with the other one and without X */
const instead = computed(() => {
  const [lead, ...beside] = ordered.value;
  if (!main.value || !lead || beside.length !== 2) return [];
  return beside.map((id, i) => ({ id, name: characterShortName(id), to: `/rankings${rankingsInsteadHash(id, lead, beside[1 - i]!)}` }));
});

const more = ref<InstanceType<typeof InfoPop> | null>(null);
const closeMenu = (event: Event): void => {
  if ((event.target as Element | null)?.closest?.("a")) more.value?.close();
};

const started = ref(false);
let timer: ReturnType<typeof setTimeout> | null = null;
const measure = (): void => {
  if (!props.hold && !props.bare && chars.value) void energy.measure(chars.value, { teamId: props.teamId });
};
onMounted(() => {
  started.value = !props.bare && startedOnLast();
  measure();
});
watch(key, () => (started.value = !props.bare && startedOnLast()));
watch(() => [key.value, props.hold], measure);
// the account key moves on every edit in the calculator: settle first
watch(
  () => energy.accountKey.value,
  () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(measure, 400);
  },
);
onBeforeUnmount(() => timer && clearTimeout(timer));
// the team last looked at: any page with this bar open counts (a team without a rotation too)
watch(key, () => chars.value && rememberTeam(chars.value, props.teamId), { immediate: true });
</script>

<style>
.team-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem 1.25rem;
  min-width: 0;
}
.team-bar--card {
  padding: 0.7rem 0.9rem;
  border-radius: var(--plus-r-card);
  background: oklch(var(--b2));
  box-shadow: inset 0 0 0 1px oklch(var(--bc) / 0.07);
}
.team-bar__team {
  display: flex;
  flex: 0 1 auto;
  align-items: center;
  gap: 0.6rem;
  min-width: 0;
}
.team-bar__back {
  flex: none;
  margin-inline-start: -0.5rem;
  white-space: nowrap;
}
.team-bar__name {
  min-width: 0;
  font-size: var(--plus-fs-section);
  font-weight: 700;
  line-height: 1.25;
  overflow-wrap: anywhere;
}
.team-bar__dps {
  flex: none;
  font-size: var(--plus-fs-small);
  color: oklch(var(--bc) / 0.72);
  white-space: nowrap;
}
.team-bar__dps > b {
  display: inline-block;
  min-width: 4.4em;
  font-size: var(--plus-fs-body);
  text-align: end;
  color: oklch(var(--bc));
}
/* a quiet mark, the words behind it */
.team-bar__mark {
  flex: none;
}
.team-bar__mark > .plus-info__btn {
  color: oklch(var(--wa));
}
html[data-theme-style="light"] .team-bar__mark > .plus-info__btn {
  color: oklch(from oklch(var(--wa)) min(l, 0.5) c h);
}
/* the places follow the team, so they stand at one spot on every page; what a page adds goes to the right edge */
.team-bar__go {
  display: flex;
  flex: 1 1 auto;
  align-items: center;
  gap: 0.5rem;
  min-width: 0;
}
.team-bar__go > .team-bar__places + * {
  margin-inline-start: auto;
}
.team-bar__more > .plus-info__btn {
  border-radius: 0.45rem;
  text-decoration: none;
}
.team-bar__more > .plus-info__btn[aria-expanded="true"] > .plus-seg__item {
  color: oklch(var(--bc));
}
/* the place you are in, in the quiet tint the menus show it in: the one filled button of an open team is what the page
   does with it ("Import team"), and "Damage" stood beside it in the same colour */
@media not (forced-colors: active) {
  .team-bar__places .plus-seg__item[aria-current="page"],
  .team-bar__places .plus-seg__item--on {
    color: oklch(var(--bc)) !important;
    background: oklch(var(--p) / 0.12);
    box-shadow: inset 0 0 0 1px oklch(var(--p) / 0.45);
  }
}
.team-bar__menu {
  display: grid;
  gap: 0.15rem;
}
.plus-info__body .team-bar__item {
  display: grid;
  gap: 0.05rem;
  margin: 0;
  padding: 0.45rem 0.5rem;
  border-radius: var(--plus-r-control, 0.5rem);
  color: inherit;
  text-decoration: none;
}
.team-bar__item:hover {
  background: oklch(var(--bc) / 0.08);
}
.team-bar__item:focus-visible {
  outline: 2px solid oklch(var(--p));
  outline-offset: -2px;
}
.team-bar__item > span {
  font-size: var(--plus-fs-small);
  line-height: 1.35;
  color: oklch(var(--bc) / 0.72);
}
.team-bar__q {
  margin: 0.4rem 0.5rem 0.2rem;
  font-size: var(--plus-fs-small);
  font-weight: 650;
}
.team-bar__who {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  padding: 0 0.5rem;
}
.plus-info__body .team-bar__who > a {
  color: inherit;
  text-decoration: none;
}
.team-bar__last {
  flex-basis: 100%;
  margin: 0;
  font-size: var(--plus-fs-small);
  line-height: 1.4;
  color: oklch(var(--bc) / 0.75);
}
@media (max-width: 639.98px) {
  .team-bar {
    gap: 0.25rem 0;
  }
  .team-bar__team {
    flex-basis: 100%;
    gap: 0.45rem;
    min-height: var(--plus-tap, 44px);
  }
  .team-bar__back {
    width: 2rem;
    min-height: var(--plus-tap, 44px);
    padding: 0;
  }
  .team-bar__back-text {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
  }
  .team-bar__name {
    flex: 1 1 auto;
    font-size: var(--plus-fs-small);
    line-height: 1.2;
  }
  .team-bar__dps {
    display: grid;
    font-size: var(--plus-fs-micro);
    line-height: 1.15;
    text-align: end;
  }
  .team-bar__go {
    flex: 1 1 100%;
    flex-wrap: wrap;
  }
  .team-bar__places {
    display: flex;
    flex: 1 1 100%;
  }
  .team-bar__places > .plus-seg__item,
  .team-bar__more {
    flex: 1 1 auto;
  }
  .team-bar__places .plus-seg__item {
    min-height: var(--plus-tap, 44px);
    padding-inline: 0.35rem;
  }
  .team-bar__more > .plus-info__btn {
    width: 100%;
  }
  .team-bar__go > .team-bar__places + * {
    flex: 1 1 100%;
  }
  .team-bar__item {
    min-height: var(--plus-tap, 44px);
    align-content: center;
  }
}
@media (max-width: 379.98px) {
  .team-bar__team {
    gap: 0.3rem;
  }
  .team-bar__name {
    font-size: var(--plus-fs-micro);
  }
  /* on Teams the bar stands in a card: with its padding the last place, "More", was cut (304 px of places in 281) */
  .team-bar--card {
    padding-inline: 0.5rem;
  }
  .team-bar__places .plus-seg__item {
    padding-inline: 0.15rem;
  }
}
</style>
