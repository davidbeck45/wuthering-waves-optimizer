<template>
  <!-- the range on screen, measured: its damage, its DPS and who dealt it (span.ts). Says in text what the bar shows. -->
  <div class="rounded-box border border-base-300 bg-base-100 px-3 py-2" data-test-rotation-span :data-span-kind="kind">
    <div class="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
      <span class="text-xs uppercase tracking-wider rv-span-dim whitespace-nowrap">{{ title }}</span>
      <span class="text-xs tabular-nums rv-span-dim whitespace-nowrap" data-test-rotation-span-time>{{ clockOf(span.from) }} to {{ clockOf(span.to) }} · {{ span.seconds.toFixed(1) }} s</span>
      <span class="text-sm tabular-nums ml-auto max-sm:ml-0 max-sm:basis-full" data-test-rotation-span-figures>
        <b data-test-rotation-span-damage>{{ compact(span.damage) }}</b> damage ·
        <b data-test-rotation-span-dps>{{ int(span.dps) }}</b> DPS<span v-if="versus && kind !== 'fight'" class="rv-span-dim" data-test-rotation-span-versus>{{ " " }}({{ versus }})</span>
      </span>
    </div>
    <template v-if="span.damage > 0">
      <div class="mt-1.5 flex h-2 w-full overflow-hidden rounded-full bg-base-300" aria-hidden="true">
        <div v-for="p in span.parts" :key="p.name" class="h-full" :class="p.member >= 0 ? 'rv-hue-dot' : 'rv-span-other'" :style="{ width: `${p.share * 100}%`, '--hue': hueOf(p) }"></div>
      </div>
      <ul class="mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5 text-xs" data-test-rotation-span-parts>
        <li v-for="p in span.parts" :key="p.name" class="inline-flex items-baseline gap-1.5 whitespace-nowrap">
          <span class="inline-block size-2 rounded-full self-center" :class="p.member >= 0 ? 'rv-hue-dot' : 'rv-span-other'" :style="{ '--hue': hueOf(p) }" aria-hidden="true"></span>
          <!-- the dot carries the member's colour; the name stays the text colour (a hue as ink fell to 4.39 : 1 in Gruvbox dark) -->
          <span class="font-semibold">{{ p.name }}</span>
          <span class="tabular-nums">{{ shareText(p.share) }}</span>
          <span class="tabular-nums rv-span-dim">{{ compact(p.damage) }}</span>
        </li>
      </ul>
    </template>
    <p v-else class="mt-1 text-xs rv-span-dim">No hit lands in this span.</p>
    <p v-if="kind === 'zoom'" class="mt-1 text-[11px] rv-span-dim">A hit counts where it lands, so a cast just before the span can add to it.</p>
    <p v-else-if="kind === 'fight' && tail" class="mt-1 text-[11px] rv-span-dim" data-test-rotation-span-tail>
      The lanes end at {{ clockOf(model.frames) }}, with the last full loop. The rotation after it is cut short by the fight's end; the {{ compact(tail.damage) }} it still lands is counted here.
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { fmtCompact } from "../display/format";
import { clockOf, type RotationModel } from "./extract";
import { fightFramesOf, spanOf, vsFightText, type SpanPart } from "./span";

const props = defineProps<{ model: RotationModel; range: { from: number; to: number }; hues: Map<string, string>; kind: "fight" | "opener" | "loop" | "zoom"; label: string }>();

/** the fight's real end: the lanes' end since Riley's 87afee7 (past it on an engine whose 2-minute end cut a rotation short) */
const fightEnd = computed(() => fightFramesOf(props.model));
// "Whole fight" is the whole fight, the cut rotation's hits included, so its DPS is the header's
const span = computed(() => (props.kind === "fight" ? spanOf(props.model, 0, fightEnd.value) : spanOf(props.model, props.range.from, props.range.to)));
/** what lands after the lanes end, when anything does */
const tail = computed(() => {
  if (props.model.frames >= fightEnd.value) return null;
  const t = spanOf(props.model, props.model.frames, fightEnd.value);
  return t.damage > 0 ? t : null;
});
const versus = computed(() => vsFightText(span.value));
const title = computed(() => (props.kind === "zoom" ? "Your span" : props.label));
const hueOf = (p: SpanPart): string => (p.member >= 0 ? props.hues.get(p.name) ?? "" : "");
const int = (n: number): string => Math.round(n).toLocaleString("en-US");
// one formatter for every figure (display/format.ts): "19.5K", "378K", "7.41M"
const compact = fmtCompact;
/** a share under half a percent still dealt damage: "<1 %", never "0 %" */
const shareText = (s: number): string => (s > 0 && s < 0.005 ? "<1%" : `${Math.round(s * 100)}%`);
</script>

<style scoped>
.rv-span-dim {
  color: oklch(var(--bc) / 0.78);
}
.rv-span-other {
  background: oklch(var(--bc) / 0.45);
}
</style>
