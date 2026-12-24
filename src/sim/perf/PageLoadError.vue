<template>
  <!-- nothing else is on screen: the frame of the page (perf/appShell.ts) with the words in it -->
  <div v-if="failed?.first" class="wt-boot-hold wt-load-fail" data-test-page-load-error="first">
    <div class="wt-load-fail__card" role="alert">
      <h1 class="wt-load-fail__title">{{ name }} could not load</h1>
      <p class="wt-load-fail__text">{{ words }}</p>
      <div class="wt-load-fail__ways">
        <button type="button" class="plus-btn plus-btn--primary" :disabled="busy" data-test-page-load-again @click="again()">{{ button }}</button>
        <a v-if="failed.path !== '/'" class="plus-btn" href="/" data-test-page-load-home>Open the calculator</a>
      </div>
    </div>
  </div>
  <!-- a page is on screen and stays: the press did not get through -->
  <div v-else-if="failed" class="wt-load-fail-bar" role="alert" data-test-page-load-error="later">
    <p class="wt-load-fail-bar__words">
      <b>{{ name }} could not load.</b> {{ words }}
    </p>
    <button type="button" class="wt-load-fail-bar__close plus-btn plus-btn--ghost plus-btn--icon" aria-label="Dismiss" data-test-page-load-dismiss @click="dismissFailedPage()">
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" d="M6 6l12 12M18 6L6 18" /></svg>
    </button>
    <button type="button" class="wt-load-fail-bar__again plus-btn" :disabled="busy" data-test-page-load-again @click="again()">{{ button }}</button>
  </div>
</template>

<script setup lang="ts">
// Wuthering Tools+ — says that a page could not be loaded, and tries again (perf/pageLoad.ts; batch 31, states-03).
// A second failure while online offers a full reload of that address: a file that is really gone does not come back by
// asking again. When the connection returns, the page the player asked for opens by itself.
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { TRY_AGAIN } from "../display/terms";
import { dismissFailedPage, failedPage, loadFailureWords, reloadTo } from "./pageLoad";

const router = useRouter();
const failed = failedPage;
const name = computed(() => failed.value?.title || "This page");
const words = computed(() => (failed.value ? loadFailureWords(failed.value) : ""));
const reloads = computed(() => !!failed.value && !failed.value.offline && failed.value.times > 1);
const button = computed(() => (reloads.value ? "Reload the page" : TRY_AGAIN));
const busy = ref(false);

async function again(): Promise<void> {
  const f = failed.value;
  if (!f || busy.value) return;
  if (reloads.value) {
    reloadTo(f.path);
    return;
  }
  busy.value = true;
  try {
    await (f.again ? f.again() : router.push(f.path));
  } catch {
    // failed again: router.onError has renewed the words
  } finally {
    busy.value = false;
  }
}

const onOnline = (): void => {
  if (failed.value?.offline) void again();
};
onMounted(() => window.addEventListener("online", onOnline));
onBeforeUnmount(() => window.removeEventListener("online", onOnline));
</script>

<style>
.wt-load-fail {
  display: grid;
  place-items: center;
  padding: 1.25rem;
}
.wt-load-fail__card {
  width: 100%;
  max-width: 26rem;
  padding: 1.5rem;
  border-radius: 0.9rem;
  background: oklch(var(--b2));
  box-shadow: inset 0 0 0 1px oklch(var(--bc) / 0.12);
}
.wt-load-fail__title {
  font-size: 1.15rem;
  font-weight: 700;
  line-height: 1.3;
}
.wt-load-fail__text {
  margin-top: 0.4rem;
  line-height: 1.5;
}
.wt-load-fail__ways {
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem;
  margin-top: 1.1rem;
}
.wt-load-fail-bar {
  position: fixed;
  z-index: 60;
  right: 1rem;
  bottom: calc(1rem + var(--nav-bottom-h, 0px) + var(--plus-bar-h, 0px) + env(safe-area-inset-bottom, 0px));
  left: calc(1rem + var(--nav-rail-w, 0px));
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 0.35rem 0.5rem;
  max-width: 34rem;
  margin-inline: auto;
  padding: 0.6rem 0.6rem 0.8rem 1rem;
  border-radius: 0.9rem;
  background: oklch(var(--b2));
  box-shadow:
    inset 0 0 0 1px oklch(var(--er) / 0.5),
    0 10px 30px oklch(0 0 0 / 0.35);
}
.wt-load-fail-bar__words {
  padding-top: 0.35rem;
  font-size: 0.9rem;
  line-height: 1.4;
}
.wt-load-fail-bar__again {
  justify-self: start;
}
</style>
