<template>
  <section class="bt-choose plus-card plus-surface" aria-labelledby="bt-choose-h" data-test-build-team-chooser>
    <h2 id="bt-choose-h" class="bt-h2">Another three</h2>
    <div class="bt-choose__slots">
      <label v-for="(id, i) in picked" :key="i" class="bt-choose__slot">
        <span class="bt-choose__face" :class="{ 'bt-choose__face--empty': !id }" aria-hidden="true">
          <CharacterAvatar v-if="id" :id="id" :size="40" />
          <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-4"><path d="M12 5v14M5 12h14" stroke-linecap="round" /></svg>
        </span>
        <span class="sr-only">Resonator {{ i + 1 }}</span>
        <select class="select select-bordered bt-choose__select" :value="id" :data-test-build-team-choose="i" @change="picked[i] = ($event.target as HTMLSelectElement).value">
          <option value="">Resonator {{ i + 1 }}</option>
          <option v-for="o in options" :key="o.id" :value="o.id" :disabled="o.id !== id && picked.includes(o.id)">{{ o.name }}</option>
        </select>
      </label>
    </div>
    <div class="bt-choose__go">
      <button type="button" class="plus-btn plus-btn--primary" :disabled="picked.some((id) => !id)" data-test-build-team-choose-go @click="go">Plan this team</button>
      <p class="plus-section-sub">{{ options.length < 3 ? "You need three resonators with a weapon set. Set them up in the calculator first." : "You see the plan first. Nothing is saved until you press Save." }}</p>
    </div>
  </section>
</template>

<script lang="ts">
/** the last three chosen in this tab: Back from the plan opens on them, to change one and plan again */
let kept: string[] = ["", "", ""];
</script>

<script setup lang="ts">
// Wuthering Tools+ — Build my team's first answer (batch 31): any three of the account's resonators, without a saved
// team. Only those with a weapon set are offered: the others have no build to start from. Three that are a saved
// team already open that team, so its own rotation scores them.
import { computed, ref, watch } from "vue";
import { useRouter } from "vue-router";
import CharacterAvatar from "../display/CharacterAvatar.vue";
import { characterDisplayName } from "../display/names";
import { chosenTeamQuery } from "./chosenTeam";
import { standsForKit } from "../rankings/rileyNames";

/* eslint-disable @typescript-eslint/no-explicit-any */
const props = defineProps<{ teams: any[]; characters: Record<string, any> }>();
const router = useRouter();
// with both forms of a Rover set up, the one that counts on every page: wuwa_calc's figures beside the plan are that one's
const offered = (id: string): boolean => !!props.characters?.[id]?.weapon && standsForKit(id, props.characters);
const picked = ref<string[]>(kept.map((id) => (offered(id) ? id : "")));
watch(picked, (ids) => (kept = [...ids]), { deep: true });
const options = computed(() =>
  Object.keys(props.characters ?? {})
    .filter(offered)
    .map((id) => ({ id, name: characterDisplayName(id) }))
    .sort((a, z) => a.name.localeCompare(z.name)),
);
const go = (): void => void router.push({ path: "/build-team", query: chosenTeamQuery(picked.value, props.teams, props.characters) });
</script>
