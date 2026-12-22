<template>
  <Teleport :to="host">
    <section v-if="view" ref="rootEl" class="wt-rot" :class="{ 'wt-rot--table': face === 'table' }" aria-label="Rotation" data-test-rotlist :data-face="face">
      <header class="wt-rot__head">
        <h2 class="wt-rot__title">Rotation</h2>
        <a v-if="view.href && face === 'list'" :href="view.href" class="btn btn-ghost btn-sm wt-rot__cue" title="This rotation as cue cards with a play-along timer" data-test-rotlist-cue @click="openCue">Play along</a>
        <div class="join shrink-0" role="group" aria-label="Show the rotation as">
          <button
            v-for="f in FACES"
            :key="f.id"
            type="button"
            class="btn join-item btn-sm wt-rot__face"
            :class="face === f.id ? 'btn-primary' : 'btn-ghost border-base-300'"
            :aria-pressed="face === f.id"
            :title="f.title"
            :data-test-rotlist-face="f.id"
            @click="setRankingsRotFace(f.id)">
            {{ f.label }}
          </button>
        </div>
      </header>

      <template v-if="face === 'list'">
        <p class="wt-rot__lede" data-test-rotlist-lede>One line per press, in order. Each bar is that line's damage against the fight's biggest line. Open a line to see its hits.</p>

        <!-- where the damage is: the looped rotation's three biggest lines, each a jump to its place in the list -->
        <div v-if="top.length" class="wt-rot__top" data-test-rotlist-top>
          <h3 class="wt-rot__toptitle">Biggest damage in {{ loopLabel }}</h3>
          <button v-for="t in top" :key="t.press.id" type="button" class="wt-rot__tophit" :style="{ '--hue': t.press.hue }" :title="`Show ${t.press.full} in ${loopLabel}`" data-test-rotlist-tophit :data-id="t.press.id" @click="jumpToPress(t.press.id)">
            <span class="wt-rot__topdot rv-hue-dot" aria-hidden="true"></span>
            <span class="wt-rot__topname">{{ t.name }}</span>
            <span class="wt-rot__topshare tabular-nums">{{ t.share }}</span>
            <span class="wt-rot__topdmg tabular-nums">{{ fmtCompact(t.press.dmg) }}</span>
          </button>
        </div>

        <!-- the fight's rotations: stays in reach down the list, and says which one is on screen -->
        <nav ref="barEl" class="wt-rot__bar" aria-label="Rotations of the fight" data-test-rotlist-bar>
          <button
            v-for="s in view.list.sections"
            :key="s.index"
            type="button"
            class="wt-rot__jump"
            :class="{ 'wt-rot__jump--on': s.index === current }"
            :aria-current="s.index === current ? 'true' : undefined"
            :data-test-rotlist-jump="s.index"
            @click="jumpToSection(s.index)">
            <span class="wt-rot__jumplabel">{{ s.label }}</span>
            <span class="wt-rot__jumpdmg tabular-nums">{{ fmtCompact(s.dmg ?? s.rowDmg) }}</span>
          </button>
        </nav>

        <section v-for="s in view.list.sections" :key="s.index" :ref="(el) => setSection(s.index, el)" class="wt-rot__sec" data-test-rotlist-section :data-section="s.index" :data-open="isOpen(s) ? '1' : '0'">
          <h3 class="wt-rot__sechead">
            <button type="button" class="wt-rot__sectoggle" :aria-expanded="isOpen(s)" :data-test-rotlist-toggle="s.index" @click="toggleSection(s)">
              <svg viewBox="0 0 24 24" class="wt-rot__chev" :class="{ 'wt-rot__chev--open': isOpen(s) }" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M9 6l6 6-6 6" stroke-linecap="round" stroke-linejoin="round" /></svg>
              <span class="wt-rot__secname">{{ s.label }}</span>
              <span class="wt-rot__secmeta tabular-nums" data-test-rotlist-secmeta
                ><b data-test-rotlist-secdmg :data-figure="s.dmg ?? s.rowDmg">{{ fmtCompact(s.dmg ?? s.rowDmg) }}</b
                ><template v-if="s.seconds !== null"> in {{ fmtSeconds(s.seconds) }}</template> · {{ s.pressCount }} presses</span
              >
            </button>
          </h3>
          <p v-if="s.sameAs !== null" class="wt-rot__same" data-test-rotlist-same>
            The same presses as {{ labelOf(s.sameAs) }}, in the same order.<template v-if="!s.sameExact"> What plays by itself (a Tune Break, a response) lands at other moments.</template
            ><template v-if="!isOpen(s)"> Open {{ s.label }} to list them.</template>
          </p>

          <!-- his figure counts a hit in the rotation it lands in; a line lists every hit of its press, the ones that
               land after the swap too (rotationList.ts `rowsDiffer`) -->
          <p v-if="isOpen(s) && rowsDiffer(s)" class="wt-rot__same" data-test-rotlist-differ :data-figure="s.rowDmg">
            These lines add up to {{ fmtCompact(s.rowDmg) }}: a late hit is listed with its press, and counted in the rotation it lands in.
          </p>

          <template v-if="isOpen(s)">
            <div v-for="v in s.visits" :key="v.id" class="wt-rot__visit" role="group" :aria-label="`${v.member} on field`" :style="{ '--hue': v.hue }" data-test-rotlist-visit :data-member="v.member">
              <h4 class="wt-rot__visithead">
                <RankingsPortrait :app-key="appKeyOf(v.member)" :name="v.member" :color="v.hue" size="1.75rem" />
                <span class="wt-rot__visitname rv-hue-text">{{ v.member }}</span>
                <span v-if="v.start !== null" class="wt-rot__visittime tabular-nums">{{ clockOf(v.start) }}</span>
                <span class="wt-rot__visitdmg tabular-nums" data-test-rotlist-visitdmg :data-figure="ownDmg(v)">{{ ownDmg(v) > 0 ? fmtCompact(ownDmg(v)) : "" }}</span>
              </h4>
              <RotationPress
                v-for="p in v.presses"
                :key="p.id"
                :press="p"
                :max-dmg="view.list.maxDmg"
                :section-dmg="s.dmg ?? s.rowDmg"
                :section-label="s.label"
                :open="opened.has(p.id)"
                :flash="flashed === p.id"
                @toggle="togglePress" />
            </div>
          </template>
        </section>

        <p class="wt-rot__foot" data-test-rotlist-foot :data-figure="view.list.fight ?? view.list.total">
          {{ view.list.sections.length }} rotations, {{ fmtInt(view.list.fight ?? view.list.total) }} damage in all. Figures are wuwa_calc's own: a line as its table lists it, a rotation and the fight as its Damage Chart tab counts them.
        </p>
      </template>
    </section>
  </Teleport>
</template>

<script setup lang="ts">
// Wuthering Tools+: a team's rotation on a phone (2026-12-07). Riley's team page lists the fight as a grid of eight
// columns and more, 1,270 px wide at a phone's text size; a phone reads the same rows as a list (rotationList.ts):
// the fight's rotations as sections, each stay on field a block under its resonator, one line a press with its damage
// (RotationPress.vue). A bar under the heading jumps between the rotations and stays in reach; the Table face is his
// own grid. The controller (controller.ts `rotationPass`) keeps the host in front of his log and publishes the list.
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch, type ComponentPublicInstance } from "vue";
import { useRouter } from "vue-router";
import { fmtCompact, fmtInt, fmtPct, fmtSeconds } from "../display/format";
import { claimRotation, rankingsRotation, rankingsRotFace, rotationHost, setRankingsRotFace, type RotFace } from "./controller";
import { clockOf, nameOf, rowsDiffer, shareOf, type RotSection, type RotVisit } from "./rotationList";
import RankingsPortrait from "./RankingsPortrait.vue";
import RotationPress from "./RotationPress.vue";
import "../rotation/rotation.css";

const host = rotationHost();
const view = rankingsRotation;
const face = rankingsRotFace;
const router = useRouter();

const FACES: Array<{ id: RotFace; label: string; title: string }> = [
  { id: "list", label: "List", title: "One line per press, with its damage" },
  { id: "table", label: "Table", title: "wuwa_calc's own table: every column, scrolling sideways" },
];

const appKeys = computed(() => new Map((view.value?.members ?? []).map((m) => [m.name, m.appKey])));
const appKeyOf = (name: string): string => appKeys.value.get(name) ?? name;
const labelOf = (index: number): string => view.value?.list.sections.find((s) => s.index === index)?.label ?? `Loop ${index}`;

// ---- which lines are open, which rotations are folded: this list's own, started over with each team
const opened = reactive(new Set<string>());
/** a rotation the reader opened or folded by hand; one they never touched follows `sameAs` (a repeat starts folded) */
const folded = reactive(new Map<number, boolean>());
const isOpen = (s: RotSection): boolean => !(folded.get(s.index) ?? s.sameAs !== null);
function toggleSection(s: RotSection): void {
  folded.set(s.index, isOpen(s));
}
function togglePress(id: string): void {
  if (!opened.delete(id)) opened.add(id);
}
watch(
  () => view.value?.list,
  () => {
    opened.clear();
    folded.clear();
    asked = null;
  },
);

// ---- where the damage is
const loop = computed(() => view.value?.list.sections.find((s) => s.index === view.value!.list.loop) ?? null);
const loopLabel = computed(() => loop.value?.label ?? "");
const top = computed(() =>
  (view.value?.list.top ?? []).map((press) => {
    // a share of the figure the rotation's heading prints (his), as an opened line's is
    const share = shareOf(press.dmg, loop.value ? (loop.value.dmg ?? loop.value.rowDmg) : 0);
    return { press, name: nameOf(press), share: share === null ? "" : fmtPct(share, 0) };
  }),
);

/** a stay's figure is its resonator's own: a teammate's line in it (a response, an Outro's lingering hits) names its
 *  dealer and shows its own figure (a reviewer read Phrolova's Hecate Cadenza lines as Lucilla's damage). The team's
 *  Tune Break is never a guest: his rows name whoever was on field, and it counts in that stay */
const ownDmg = (v: RotVisit): number => v.presses.reduce((sum, p) => sum + (p.guest ? 0 : (p.dmg ?? 0)), 0);

// ---- the bar: which rotation is on screen, and a jump to each
const rootEl = ref<HTMLElement | null>(null);
const barEl = ref<HTMLElement | null>(null);
const sectionEls = new Map<number, HTMLElement>();
function setSection(index: number, el: Element | ComponentPublicInstance | null): void {
  if (el instanceof HTMLElement) sectionEls.set(index, el);
  else sectionEls.delete(index);
}
const current = shallowRef(0);
/** the rotation a tap on the bar asked for: it stays the one marked while its heading is on screen, until the reader
 *  scrolls by hand (a short rotation near the list's end cannot reach the bar) */
let asked: number | null = null;
/** the page's scroller on a phone: his root (skittle-theme.css) */
const scroller = (): HTMLElement | null => host.closest<HTMLElement>(".skittle-root");
const calm = (): boolean => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

let frame = 0;
function readCurrent(): void {
  frame = 0;
  const bar = barEl.value;
  if (!bar || !view.value) return;
  // the rotation whose heading has passed a third of the way down the screen below the bar, the one most of the screen
  // shows (a reviewer saw Loop 1's heading and nine of its lines under a bar that still marked the Opener when the
  // line was the bar's own edge); before the first one, the first
  const barBottom = bar.getBoundingClientRect().bottom;
  const box = scroller()?.getBoundingClientRect();
  const line = barBottom + Math.max(8, ((box?.bottom ?? window.innerHeight) - barBottom) / 3);
  let at = view.value.list.sections[0]?.index ?? 0;
  for (const s of view.value.list.sections) {
    const el = sectionEls.get(s.index);
    if (el && el.getBoundingClientRect().top <= line) at = s.index;
  }
  if (asked !== null) {
    const top = sectionEls.get(asked)?.getBoundingClientRect().top;
    // held while its heading rests under the bar or lower on the screen: a short rotation tapped in the bar keeps its
    // mark though the next one's heading is within the line
    if (top !== undefined && box && top >= barBottom - 16 && top < box.bottom) at = asked;
  }
  current.value = at;
}
/** a finger or a wheel on the page: the reader is scrolling by hand again */
const onHand = (): void => {
  asked = null;
};
const onScroll = (): void => {
  frame ||= requestAnimationFrame(readCurrent);
};
/** the bar's height, for what stops under it (a rotation's heading, a stay's sticky heading) */
function measureBar(): void {
  const bar = barEl.value;
  if (bar) rootEl.value?.style.setProperty("--wt-rot-bar", `${Math.round(bar.getBoundingClientRect().height)}px`);
}

async function jumpToSection(index: number): Promise<void> {
  const s = view.value?.list.sections.find((x) => x.index === index);
  if (!s) return;
  // a tap on a folded rotation's name asks to see it
  if (!isOpen(s)) folded.set(index, false);
  await nextTick();
  const el = sectionEls.get(index);
  if (!el) return;
  asked = index;
  current.value = index;
  el.scrollIntoView({ block: "start", behavior: calm() ? "auto" : "smooth" });
  // a keyboard or a screen reader goes on from there, not from the bar
  el.querySelector<HTMLElement>(".wt-rot__sectoggle")?.focus({ preventScroll: true });
}

const flashed = shallowRef<string | null>(null);
let flashTimer = 0;
async function jumpToPress(id: string): Promise<void> {
  const s = loop.value;
  if (!s) return;
  if (!isOpen(s)) folded.set(s.index, false);
  await nextTick();
  const row = sectionEls.get(s.index)?.querySelector<HTMLElement>(`[data-test-rotlist-row][data-id="${CSS.escape(id)}"]`);
  if (!row) return;
  row.scrollIntoView({ block: "center", behavior: calm() ? "auto" : "smooth" });
  row.querySelector<HTMLElement>(".wt-press__line")?.focus({ preventScroll: true });
  flashed.value = id;
  window.clearTimeout(flashTimer);
  flashTimer = window.setTimeout(() => {
    flashed.value = null;
  }, 1600);
}

function openCue(e: MouseEvent): void {
  // a plain tap stays in the app; a middle or modified click opens a tab as a link does
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !view.value?.href) return;
  e.preventDefault();
  void router.push(view.value.href);
}

let listening: HTMLElement | null = null;
let sized: ResizeObserver | null = null;
const HAND: Array<[string, () => void]> = [["scroll", onScroll], ["touchstart", onHand], ["wheel", onHand], ["keydown", onHand]];
function listen(): void {
  const el = scroller();
  if (el === listening) return;
  for (const [type, fn] of HAND) listening?.removeEventListener(type, fn);
  listening = el;
  for (const [type, fn] of HAND) el?.addEventListener(type, fn, { passive: true });
}
// the list comes and goes with the team page and the face: follow it once it is drawn
watch(
  [() => view.value?.list, face],
  async () => {
    await nextTick();
    listen();
    sized?.disconnect();
    if (barEl.value) {
      sized ??= new ResizeObserver(measureBar);
      sized.observe(barEl.value);
      measureBar();
    }
    readCurrent();
  },
  { flush: "post" },
);

onMounted(() => {
  claimRotation(true);
});
onBeforeUnmount(() => {
  claimRotation(false);
  for (const [type, fn] of HAND) listening?.removeEventListener(type, fn);
  listening = null;
  sized?.disconnect();
  if (frame) cancelAnimationFrame(frame);
  window.clearTimeout(flashTimer);
});
</script>

<style scoped>
.wt-rot {
  --wt-rot-bar: 3rem;
  min-width: 0;
  color: oklch(var(--bc));
  font-family: var(--sans, inherit);
}
.wt-rot__head {
  display: flex;
  min-width: 0;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  padding: 1rem 0 0.5rem;
}
.wt-rot--table .wt-rot__head {
  padding-bottom: 0;
}
.wt-rot__title {
  flex: 1 1 auto;
  font-size: 1.125rem;
  font-weight: 700;
  line-height: 1.2;
}
.wt-rot__face,
.wt-rot__cue {
  min-height: 44px;
}
.wt-rot__lede {
  max-width: 34rem;
  color: oklch(var(--bc) / 0.78);
  font-size: 0.75rem;
  line-height: 1.4;
  text-wrap: pretty;
}

.wt-rot__top {
  display: grid;
  margin-top: 0.75rem;
}
.wt-rot__toptitle {
  padding-bottom: 0.15rem;
  font-size: 0.8125rem;
  font-weight: 700;
}
.wt-rot__tophit {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto 4.25rem;
  align-items: center;
  column-gap: 0.5rem;
  min-height: 44px;
  padding: 0.2rem 0.25rem;
  border-bottom: 1px solid oklch(var(--bc) / 0.09);
  text-align: left;
  -webkit-tap-highlight-color: transparent;
}
.wt-rot__tophit:focus-visible,
.wt-rot__jump:focus-visible,
.wt-rot__sectoggle:focus-visible {
  outline: 2px solid oklch(var(--p));
  outline-offset: -2px;
  border-radius: 0.375rem;
}
.wt-rot__topdot {
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 9999px;
}
/* a pale kit colour (Lynae's yellow) as a mark on a light page: the cue cards' dot is 2.3 : 1 there, this one 3 : 1 */
html[data-theme-style="light"] .wt-rot__topdot {
  background: color-mix(in oklab, var(--hue, oklch(var(--bc) / 0.4)) 60%, black);
}
.wt-rot__topname {
  min-width: 0;
  font-size: 0.8125rem;
  font-weight: 500;
  line-height: 1.25;
  overflow-wrap: anywhere;
}
.wt-rot__topshare {
  color: oklch(var(--bc) / 0.78);
  font-size: 0.75rem;
}
.wt-rot__topdmg {
  font-size: 0.875rem;
  font-weight: 650;
  text-align: right;
}

/* the rotations: pinned to the top of the page's scroller once the list is under the thumb */
.wt-rot__bar {
  position: sticky;
  top: 0;
  z-index: 6;
  display: grid;
  /* his fight is four rotations: all four on a 360 px screen at 130 % text, a longer fight scrolls sideways */
  grid-auto-columns: minmax(3.25rem, 1fr);
  grid-auto-flow: column;
  gap: 0.25rem;
  margin-top: 0.75rem;
  padding: 0.35rem 0;
  overflow-x: auto;
  background: oklch(var(--b1));
  box-shadow: 0 1px 0 oklch(var(--bc) / 0.12);
  scrollbar-width: none;
}
.wt-rot__jump {
  display: grid;
  min-width: 0;
  min-height: 44px;
  align-content: center;
  justify-items: center;
  padding: 0.15rem 0.25rem;
  border: 1px solid oklch(var(--bc) / 0.16);
  border-radius: 0.6rem;
  background: oklch(var(--b1));
  color: oklch(var(--bc));
  line-height: 1.15;
  -webkit-tap-highlight-color: transparent;
}
.wt-rot__jump--on {
  border-color: oklch(var(--p));
  background: oklch(var(--p));
  color: oklch(var(--pc));
}
.wt-rot__jumplabel {
  font-size: 0.75rem;
  font-weight: 700;
  white-space: nowrap;
}
/* the figure in the chip's own colour, whole: dimmed it fell to 4.1 : 1 on the chosen chip (light, black, nord) */
.wt-rot__jumpdmg {
  font-size: 0.6875rem;
  font-weight: 500;
  white-space: nowrap;
}

.wt-rot__sec {
  /* a jump stops with the heading under the bar, not behind it */
  scroll-margin-top: var(--wt-rot-bar);
  padding-top: 1rem;
}
.wt-rot__sechead {
  margin: 0;
}
.wt-rot__sectoggle {
  display: flex;
  width: 100%;
  min-height: 44px;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.1rem 0.5rem;
  padding: 0.25rem 0;
  color: oklch(var(--bc));
  text-align: left;
  -webkit-tap-highlight-color: transparent;
}
.wt-rot__chev {
  width: 1rem;
  height: 1rem;
  flex: none;
  transition: transform 0.16s cubic-bezier(0.16, 1, 0.3, 1);
}
.wt-rot__chev--open {
  transform: rotate(90deg);
}
@media (prefers-reduced-motion: reduce) {
  .wt-rot__chev {
    transition: none;
  }
}
.wt-rot__secname {
  flex: 1 1 auto;
  font-size: 1rem;
  font-weight: 700;
  line-height: 1.2;
}
.wt-rot__secmeta {
  color: oklch(var(--bc) / 0.78);
  font-size: 0.75rem;
  white-space: nowrap;
}
.wt-rot__secmeta b {
  color: oklch(var(--bc));
  font-size: 0.875rem;
  font-weight: 700;
}
.wt-rot__same {
  padding: 0 0 0.25rem 1.5rem;
  color: oklch(var(--bc) / 0.78);
  font-size: 0.75rem;
  line-height: 1.4;
}

/* a stay on field: its resonator heads it, and stays in sight under the bar while its presses scroll by */
.wt-rot__visit {
  margin-top: 0.5rem;
}
.wt-rot__visithead {
  position: sticky;
  top: var(--wt-rot-bar);
  z-index: 4;
  display: flex;
  min-height: 2.5rem;
  align-items: center;
  gap: 0.5rem;
  margin: 0;
  padding: 0.3rem 0.5rem;
  border-radius: 0.75rem;
  background: color-mix(in oklab, var(--hue, oklch(var(--bc))) 16%, oklch(var(--b1)));
}
.wt-rot__visitname {
  min-width: 0;
  flex: 1 1 auto;
  font-size: 0.875rem;
  font-weight: 700;
  line-height: 1.2;
  overflow-wrap: anywhere;
}
/* on the stay's tinted heading the page's dimmed text fell to 3.7 : 1 (dark): the clock is set whole, and light */
.wt-rot__visittime {
  color: oklch(var(--bc));
  font-size: 0.75rem;
  font-weight: 400;
}
.wt-rot__visitdmg {
  min-width: 3.5rem;
  font-size: 0.875rem;
  font-weight: 700;
  text-align: right;
}
.wt-rot__foot {
  padding: 1rem 0 0;
  color: oklch(var(--bc) / 0.78);
  font-size: 0.75rem;
  line-height: 1.4;
}
</style>
