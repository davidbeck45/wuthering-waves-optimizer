<template>
  <div class="plus-stack plus-stack--block" data-test-rotation-cue>
    <!-- the loop to beat, and the timer to beat it with -->
    <div class="cue-bar">
      <p class="cue-bar__loop" data-test-rotation-loop-target>
        <span class="cue-bar__figure plus-num">{{ fmtSeconds(plan.loopTarget) }}</span>
        <span class="cue-bar__label">per loop</span>
      </p>
      <p class="cue-bar__facts">
        <span v-if="opener" :title="openerTitle" data-test-rotation-opener-seconds>Opener <b class="plus-num">{{ fmtSeconds(opener.seconds) }}</b></span>
        <span class="max-sm:hidden">Fight <b class="plus-num">{{ durationText(plan.fightSeconds) }}</b> ({{ loopCount }} loops)</span>
        <span class="max-sm:hidden" title="How far wuwa_calc's timing gets in two minutes">In 2:00 <b class="plus-num">opener + {{ budgetLoops }} loops</b></span>
      </p>
      <div class="cue-bar__actions">
        <button type="button" class="plus-btn plus-btn--primary" data-test-rotation-play-open @click="playOpen = true">
          <svg viewBox="0 0 24 24" class="size-4" fill="currentColor" aria-hidden="true"><path d="M7 5l12 7-12 7z" /></svg>
          Play along
        </button>
        <button type="button" class="plus-btn cue-bar__pop" :title="pip.pipSupported ? 'A small always-on-top window over a borderless game' : 'A small popup window'" data-test-rotation-pop @click="popOut">
          <svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><rect x="12" y="11" width="7" height="6" rx="1" fill="currentColor" /></svg>
          {{ pip.mode.value ? "Popped out" : "Pop out" }}
        </button>
        <button type="button" class="plus-btn cue-bar__copy" aria-label="Copy for Discord" title="Copy the cue card as text for Discord" data-test-rotation-copy @click="copyDiscord">
          <svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2" /></svg>
          <span class="max-sm:hidden">Copy for Discord</span>
        </button>
      </div>
    </div>
    <Notice v-if="pip.blocked.value" tone="warn" title="The pop-out window was blocked" summary="Allow popups for this site, or use Play along on a second screen." role="status" data-test-rotation-pop-blocked />

    <!-- the blocks: who, what to press, for how long -->
    <section v-for="block in plan.blocks" :key="block.key" class="cue-block" :aria-label="block.title" :data-test-rotation-block="block.key">
      <header class="cue-block__head">
        <h2 class="cue-block__title">{{ block.title }}<span v-if="block.repeat > 1" class="cue-block__times"> ×{{ block.repeat }}</span></h2>
        <span class="cue-block__quiet plus-num">{{ fmtSeconds(block.seconds) }}{{ block.repeat > 1 ? " each" : "" }}</span>
        <!-- a folded block shows its passes' total, so the blocks add up to the fight's damage (2026-11-02 desktop audit, D15) -->
        <span
          class="cue-block__damage cue-block__quiet plus-num"
          :title="block.repeat > 1 ? `Damage dealt while these ${block.repeat} loops run, every member (the last of them: ${compact(block.damage)})` : 'Damage dealt while this block runs, every member'"
          data-test-rotation-block-damage>
          {{ compact(block.totalDamage) }} damage<template v-if="block.repeat > 1"> in all {{ block.repeat }}</template>
        </span>
      </header>
      <ol class="cue-lines">
        <li v-for="v in block.visits" :key="v.index" class="cue-line" :style="{ '--hue': hueOf(v.member) || undefined }" :data-test-rotation-visit="members[v.member]!.name">
          <div class="cue-line__who">
            <MemberAvatar :app-key="members[v.member]!.appKey" :name="members[v.member]!.name" :hue="hueOf(v.member)" :size="28" />
            <span class="cue-line__name rv-hue-text">{{ members[v.member]!.name }}</span>
          </div>
          <div class="cue-line__press"><CueChips :visit="v" /></div>
          <div class="cue-line__time plus-num" :title="`${clockOf(v.start)} to ${clockOf(v.end)} on the fight clock`">{{ fmtSeconds(v.seconds) }}</div>
        </li>
      </ol>
      <p v-if="block.varies || block.breaksVary" class="cue-block__note">
        <span v-if="block.varies">Cancels and waits vary a little between these loops; this is the last one.</span>
        <span v-if="block.breaksVary" data-test-rotation-breaks-vary> The Tune Break comes out in a different swap from loop to loop; the marks are the last loop's.</span>
      </p>
    </section>

    <p v-if="plan.wrap" class="plus-section-sub" data-test-rotation-wrap>
      Then {{ members[plan.wrap.member]!.name }} again for the fight's last {{ fmtSeconds(plan.wrap.seconds) }}<template v-if="plan.wrap.damage >= 1"> ({{ compact(plan.wrap.damage) }} damage)</template>: the loop starts over.
    </p>
    <p v-else-if="plan.startsOver != null" class="plus-section-sub" data-test-rotation-wrap>Then {{ members[plan.startsOver]!.name }} again: the loop starts over.</p>

    <Fold title="How to read a line" card data-test-rotation-legend>
      <ul class="cue-legend">
        <li><b>BA</b> basic attack, <b>HA</b> heavy attack, <b>E</b> Resonance Skill, <b>R</b> Resonance Liberation, <b>Echo</b> the main echo. ×3 means three presses in a row.</li>
        <li><span class="rv-cp rv-cp--energy">R ready</span> <span class="rv-cp rv-cp--concerto">Outro ready</span> <span class="rv-cp rv-cp--tune">Tune Break</span> stand where that gauge fills. Look at it after the press before the mark.</li>
        <li>A dot on a press: it is cast in the enhanced (Forte) state.</li>
        <li>A small word after a press (jump, dodge, swap, hold): what you cut it short with.</li>
        <li>The seconds are wuwa_calc's, with every cancel and swap on its earliest frame. Expect to run a little slower: the timer in Play along shows by how much.</li>
      </ul>
    </Fold>

    <CuePlay
      :open="playOpen"
      :player="player"
      :plan="plan"
      :members="members"
      :hues="hues"
      :prefs="prefs"
      :title="title"
      :can-pop="true"
      @close="playOpen = false"
      @pop="popOut"
    />
    <Teleport v-if="pip.mount.value" :to="pip.mount.value">
      <CueStage compact :player="player" :plan="plan" :members="members" :hues="hues" />
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { fmtCompact, fmtSeconds } from "../display/format";
import Fold from "../ui/Fold.vue";
import Notice from "../ui/Notice.vue";
import { useRouter } from "vue-router";
import { useToast } from "../../composables/useToast";
import { installSheetBackGuard } from "../shell/askBackGuard";
import type { RunMember } from "../engine/rileyRun";
import CueChips from "./CueChips.vue";
import CuePlay from "./CuePlay.vue";
import CueStage from "./CueStage.vue";
import { durationText, loopsIn, type CuePlan } from "./cueModel";
import { discordMessage } from "./exportText";
import { clockOf, type RotationModel } from "./extract";
import MemberAvatar from "./MemberAvatar.vue";
import type { RotationPrefs } from "./prefs";
import { usePip } from "./usePip";
import { usePlayer } from "./usePlayer";

const props = defineProps<{ model: RotationModel; plan: CuePlan; hues: Map<string, string>; prefs: RotationPrefs; title: string; spreadLabel: string }>();

const members = computed<RunMember[]>(() => props.model.run.members);
const opener = computed(() => props.plan.blocks.find((b) => b.key === "opener") ?? null);
// the opener as played ends where the first loop's swap-in starts; Riley's section ends inside that swap, which is where
// the fight timeline starts Loop 1 (2026-11-02 desktop audit, D15: "Opener 27.4 s" there, Loop 1 at 0:28.8)
const openerTitle = computed(() => {
  const own = props.plan.sectionSeconds[0];
  const shown = opener.value?.seconds ?? 0;
  if (own === undefined || Math.abs(own - shown) < 0.05) return "The opener's swaps, up to the first loop";
  return `The opener's swaps, up to the swap into the first loop. wuwa_calc's own opener runs ${durationText(own)}: it ends inside that swap, which is where the fight timeline starts Loop 1.`;
});
const loopCount = computed(() => props.plan.sectionSeconds.length - 1);
const budgetLoops = computed(() => loopsIn(120, opener.value?.seconds ?? 0, props.plan.loopTarget));
const hueOf = (i: number): string => props.hues.get(members.value[i]?.name ?? "") ?? "";
// one formatter for every figure (display/format.ts): "19.5K", "378K", "7.41M"
const compact = fmtCompact;

const pip = usePip();
const playOpen = ref(false);
// Back leaves Play along and stays on the loop, as it closes the Ask sheet: it left for the team list, the lap with it
const router = useRouter();
if (router) onBeforeUnmount(installSheetBackGuard(router, { sheetOpen: () => playOpen.value, close: () => (playOpen.value = false) }));
const player = usePlayer(
  computed(() => props.plan),
  { beep: computed(() => props.prefs.beep), pace: computed(() => props.prefs.pace), host: pip.win },
);

// the clock runs while either view shows it
watch([playOpen, pip.mount], ([play, mount]) => {
  if (play || mount) player.open();
  else player.close();
});

/** Play along at the swap that holds this frame, its clock not started: what "Busiest" on the page opens. */
function showAt(frame: number): void {
  const i = props.plan.steps.findIndex((s) => frame >= s.visit.start && frame < s.visit.end);
  if (i < 0) return;
  player.reset();
  player.jump(i);
  playOpen.value = true;
}
defineExpose({ showAt });

function onPipKey(e: KeyboardEvent): void {
  if (e.key === " " || e.key === "ArrowRight" || e.key === "Enter" || e.key === "PageDown") {
    e.preventDefault();
    player.advance();
  } else if (e.key === "ArrowLeft" || e.key === "Backspace" || e.key === "PageUp") {
    e.preventDefault();
    player.back();
  } else if (e.key === "p" || e.key === "P") player.togglePause();
}
watch(pip.win, (w, old) => {
  old?.removeEventListener("keydown", onPipKey);
  w?.addEventListener("keydown", onPipKey);
});

async function popOut(): Promise<void> {
  const ok = await pip.open({ width: 340, height: 220, title: `${props.title}: cue card` });
  if (ok) playOpen.value = false;
}

const { showToast } = useToast();
async function copyDiscord(): Promise<void> {
  const url = typeof location === "undefined" ? "" : location.href;
  const msg = discordMessage(props.model, props.plan, { url, spreadLabel: props.spreadLabel });
  try {
    await navigator.clipboard.writeText(msg.text);
    showToast(
      msg.fits ? (msg.cancels ? "Cue card copied: paste it into Discord." : "Cue card copied without the cancel marks, to fit one Discord message.") : "Cue card copied. It is longer than one Discord message (2,000 characters).",
      msg.fits ? "success" : "warning",
    );
  } catch {
    showToast("The browser refused the clipboard.", "error");
  }
}
</script>
