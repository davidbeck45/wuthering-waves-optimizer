<!-- Wuthering Tools+ — the loading frame stays until the first page is on screen (batch 21).

     index.html's skeleton (appShell.ts) sits inside #wt-app, so Vue's mount() removes it. But a page's code is its own
     chunk (every route is lazy, the calculator too), and each page draws the nav itself: between the mount and that
     chunk's arrival the screen was the bare page colour with only the Ask button on it. Measured on the production
     build, slow 4G and a 4x slower CPU: frame at 1.3 s, gone at 2.3 s, page at 6.3 s. This draws the same skeleton
     again, fixed over the empty layout (.wt-boot-hold, in appShell.ts's inline CSS: over the page column, under
     what the shell has ready: the palette, dialogs, toasts, and in the classic screens the Ask button), until the
     router's first navigation has ended: resolved, redirected or failed (a failed one must not leave a frame over
     the error).
     In the v3 screens the floating Ask button is not drawn while this frame is up (shell/PlusShell.vue, firstPageIn:
     one tick after the same promise). v3's nav brings its own Ask, and the floating one stood over this frame and,
     wherever the nav has an Ask, left again when the nav arrived.
     The page and this frame's removal land in the same flush, so no frame shows both or neither.
     Its "taking longer" line counts on from the page's start (--wtb-slow-at), not again from this copy's. -->
<template>
  <div v-if="holding" class="wt-boot-hold" data-test-boot-hold :style="{ '--wtb-slow-at': slowAt }" v-html="SKELETON"></div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";
import { SKELETON, slowDelay } from "./appShell";

const slowAt = slowDelay(performance.now());

const holding = ref(true);
const release = () => {
  holding.value = false;
};
useRouter().isReady().then(release, release);
</script>
