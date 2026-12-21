<template>
  <div class="build-card__watermark" data-test-build-card-watermark>{{ PLUS_HOST }}</div>
</template>

<script setup lang="ts">
import { SITE } from "../../sim/linkPreview/preview"; // Wuthering Tools+: the card names the site it was made on

const PLUS_HOST = SITE.replace("https://", "").toUpperCase();
</script>

<style scoped>
.build-card__watermark {
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.14em;
  color: var(--card-faint);
  white-space: nowrap;
}
</style>
