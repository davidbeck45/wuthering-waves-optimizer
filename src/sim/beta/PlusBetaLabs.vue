<template>
  <section v-if="BETA_FEATURES.length" class="plus-beta" aria-labelledby="plus-beta-title" data-test-plus-beta>
    <h4 id="plus-beta-title" class="plus-section-title">Tools+ beta</h4>
    <p class="plus-section-sub plus-beta__intro">Parts of Tools+ that work and may still change. Turn one off and the site is as it was.</p>
    <p v-if="betaPaused" class="plus-beta__paused" role="status" data-test-plus-beta-paused>Every beta feature is off for this visit, because the address says so. Load the site again without <code>beta=off</code> to use them.</p>
    <ul class="plus-beta__list">
      <li v-for="f in BETA_FEATURES" :id="`beta-${f.id}`" :key="f.id" class="plus-beta__card" :data-test-beta-card="f.id">
        <label class="plus-beta__head">
          <span class="plus-beta__title">{{ f.title }}</span>
          <input type="checkbox" role="switch" class="toggle toggle-primary plus-beta__switch" :checked="stored(f.id)" :aria-describedby="`beta-${f.id}-text`" :data-test-lab-toggle="betaKey(f.id)" @change="setBeta(f.id, ($event.target as HTMLInputElement).checked)" />
        </label>
        <p :id="`beta-${f.id}-text`" class="plus-beta__text">{{ f.details }}<template v-if="gapsOf(f)"> Good to know: {{ gapsOf(f) }}</template></p>
        <p class="plus-beta__foot">
          <RouterLink v-if="stored(f.id)" :to="f.to" class="plus-beta__go" :data-test-beta-try="f.id">{{ f.toLabel }}</RouterLink>
          <span>On trial until {{ fmtDate(f.until) }}</span>
        </p>
      </li>
    </ul>
    <div class="plus-beta__report">
      <p>Found something wrong? Copy the details and send them, with what you saw, to whoever showed you this site: version, what is on, your last page, screen and browser. Nothing from your account is in them.</p>
      <button type="button" class="plus-btn" data-test-beta-note @click="copyNote">Copy the details</button>
      <textarea v-if="byHand" class="textarea plus-beta__note" readonly rows="10" aria-label="The details, to copy by hand" :value="byHand" data-test-beta-note-text @focus="($event.target as HTMLTextAreaElement).select()"></textarea>
    </div>
    <h4 class="plus-section-title plus-beta__next">More experiments</h4>
  </section>
</template>

<script setup lang="ts">
// Wuthering Tools+: the beta features' switches, over Ryan's own labs in Settings, Labs (one marked line in
// SettingsLabs.vue). Each says what changes, what it writes and until when it is on trial; once it is on, where to try
// it (src/sim/README.md, "Beta features").
import { ref } from "vue";
import { useToast } from "../../composables/useToast";
import { useSettingsStore } from "../../stores/settings";
import { isLabEnabled } from "../../utils/labs";
import { fmtDate } from "../display/format";
import { copyText } from "../share/capture";
import { BETA_FEATURES, betaKey, type BetaFeature } from "./betaFeatures";
import { testerFacts, testerNote } from "./testerNote";
import { betaPaused, setBeta } from "./useBeta";

const settings = useSettingsStore();
const { showToast } = useToast();
/** the note, where the clipboard refuses it */
const byHand = ref("");
async function copyNote(): Promise<void> {
  const note = testerNote(testerFacts(settings, betaPaused.value));
  try {
    await copyText(note);
    byHand.value = "";
    showToast("Copied. Add what you did and what you saw.", "success", 4000);
  } catch {
    byHand.value = note;
  }
}
/** the switch as the player left it, also while the address holds every feature off */
const stored = (id: string): boolean => isLabEnabled(settings, betaKey(id));
const gapsOf = (f: BetaFeature): string | undefined => f.gaps;
</script>

<style>
.plus-beta {
  margin-bottom: 0.25rem;
}
.plus-beta__intro {
  max-width: 75ch;
}
.plus-beta__paused {
  margin-top: 0.6rem;
  padding: 0.6rem 0.8rem;
  border-radius: 0.6rem;
  font-size: 0.875rem;
  background: oklch(var(--wa) / 0.16);
}
.plus-beta__list {
  display: grid;
  gap: var(--plus-gap-item, 0.6rem);
  margin: 0.75rem 0 0;
  padding: 0;
  list-style: none;
}
.plus-beta__card {
  padding: 0.85rem 1rem;
  border-radius: 0.9rem;
  background: oklch(var(--b2));
  scroll-margin-top: calc(var(--nav-h, 0px) + 1rem);
}
.plus-beta__card:target {
  box-shadow: inset 0 0 0 2px oklch(var(--p) / 0.7);
}
.plus-beta__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  min-height: 44px;
  cursor: pointer;
}
.plus-beta__title {
  font-weight: 700;
  line-height: 1.3;
}
.plus-beta__switch {
  flex: none;
}
.plus-beta__text {
  max-width: 75ch;
  margin-top: 0.25rem;
  font-size: 0.875rem;
  line-height: 1.45;
  color: oklch(var(--bc) / 0.8);
}
.plus-beta__foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 1rem;
  margin-top: 0.4rem;
  font-size: 0.8rem;
  color: oklch(var(--bc) / 0.7);
}
.plus-beta__go {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 0.2em;
  color: var(--wt-text-p, oklch(var(--p)));
}
.plus-beta__report {
  display: grid;
  gap: 0.6rem;
  justify-items: start;
  margin-top: 1rem;
  font-size: 0.875rem;
  line-height: 1.45;
  color: oklch(var(--bc) / 0.8);
}
.plus-beta__report > p {
  max-width: 75ch;
}
.plus-beta__note {
  width: 100%;
  font-family: ui-monospace, monospace;
  font-size: 0.8rem;
}
.plus-beta__next {
  margin-top: var(--plus-gap-section, 1.75rem);
}
</style>
