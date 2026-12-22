<template>
  <label class="mr-switch">
    <input :checked="modelValue" type="checkbox" class="toggle toggle-xs toggle-primary" :disabled="running" @change="$emit('update:modelValue', ($event.target as HTMLInputElement).checked)" />
    <span>{{ label }}</span>
  </label>
</template>

<script setup lang="ts">
// Wuthering Tools+ — one of /my-rankings' two options, beside the table it acts on (a phone has them in Options).
defineProps<{ modelValue: boolean; label: string; running: boolean }>();
defineEmits<{ "update:modelValue": [value: boolean] }>();
</script>

<style scoped>
.mr-switch {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  min-height: 1.75rem;
  font-size: var(--plus-fs-small);
  color: oklch(var(--bc) / 0.75);
  cursor: pointer;
  white-space: nowrap;
}
/* DaisyUI draws a disabled toggle grey and empty, so while a ranking ran both switches read as off though they were on
   (2026-11-02 desktop audit, D16): a checked one keeps its colour, faded */
.mr-switch .toggle-primary:checked:disabled {
  border-color: oklch(var(--p) / 0.1);
  background-color: oklch(var(--p));
  color: oklch(var(--pc));
  --togglehandleborder: 0 0;
  opacity: 0.55;
}
@media (max-width: 767px) {
  .mr-switch {
    display: none;
  }
}
</style>
