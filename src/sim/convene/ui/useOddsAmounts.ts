// Wuthering Tools+ — Convene's Odds fields from outside: ConveneView hands its own refs to ConvenePlus (v-model, in the
// hook line that was there), and this keeps each inside its limit and in this browser (../odds.ts).
import { computed, onBeforeUnmount, onMounted, ref, watch, type Ref } from "vue";
import { LUNITE_TOPUP_TIERS } from "../../../convene/luniteTopUps";
import { EVENT_ASTRITE_LIMIT, ODDS_FIELDS, ODDS_LIMITS, TOP_UP_LIMIT, emptyOdds, hasOdds, limitText, readOdds, withinLimit, writeOdds, type OddsAmounts, type OddsEvent, type OddsField, type OddsTopUp } from "../odds";

export type OddsRefs = Record<OddsField, Ref<number>> & { subscription: Ref<boolean>; events: Ref<OddsEvent[]>; topUps: Ref<OddsTopUp[]> };

export function useOddsAmounts(refs: OddsRefs) {
  /** the field last held at its limit, and the sentence for it; gone with the next amount that fits */
  const limited = ref<{ field: OddsField | "event" | "topUp"; index: number; text: string } | null>(null);

  // before the page's own timer starts the odds (280 ms after the last key), so no count past the limit is ever walked
  for (const field of ODDS_FIELDS) {
    watch(
      refs[field],
      (value) => {
        const max = ODDS_LIMITS[field];
        const fits = withinLimit(value, max);
        if (fits !== value) {
          limited.value = { field, index: 0, text: limitText(max) };
          refs[field].value = fits;
        } else if (limited.value?.field === field && value !== max && value !== 0) limited.value = null;
      },
      { flush: "sync" },
    );
  }
  const rows = <T extends object, K extends keyof T>(list: Ref<T[]>, key: K, max: number, field: "event" | "topUp"): void => {
    watch(
      () => list.value.map((r) => r[key]),
      (values) => {
        values.forEach((value, index) => {
          const fits = withinLimit(value, max);
          if (fits !== value) {
            limited.value = { field, index, text: limitText(max) };
            list.value[index]![key] = fits as T[K];
          }
        });
        // the row it names holds another amount now, or is gone
        const at = limited.value;
        const amount = at?.field === field ? list.value[at.index]?.[key] : max;
        if (amount !== max && amount !== 0) limited.value = null;
      },
      { flush: "sync" },
    );
  };
  rows(refs.events, "astrite", EVENT_ASTRITE_LIMIT, "event");
  rows(refs.topUps, "quantity", TOP_UP_LIMIT, "topUp");

  const now = computed<OddsAmounts>(() => ({
    ...(Object.fromEntries(ODDS_FIELDS.map((f) => [f, refs[f].value])) as Record<OddsField, number>),
    subscription: refs.subscription.value,
    events: refs.events.value.map((e) => ({ ...e })),
    topUps: refs.topUps.value.map((t) => ({ ...t })),
  }));
  const typed = computed(() => hasOdds(now.value));

  function fill(o: OddsAmounts): void {
    for (const f of ODDS_FIELDS) refs[f].value = o[f];
    refs.subscription.value = o.subscription;
    refs.events.value = o.events;
    refs.topUps.value = o.topUps;
  }
  function clear(): void {
    limited.value = null;
    fill(emptyOdds());
  }

  /** what the player had typed here before the pull advisor's amounts took their place */
  const setAside = ref<OddsAmounts | null>(null);
  const taken = ref("");
  /** the pull advisor's amounts stand here as they came. They are its answer and not what the player typed, so this browser
   *  keeps the player's own under them: a reload or a page left on them lost those for good */
  const borrowed = computed(() => JSON.stringify(now.value) === taken.value);
  /** the advisor's Astrite and Tides stand here alone: days, runs or top-ups left from before would count twice */
  function take(over: Pick<OddsAmounts, "astrite" | "wishes">): void {
    // pressed twice, the second press finds the first one's amounts: those are not the player's
    if (!borrowed.value) setAside.value = typed.value ? now.value : null;
    limited.value = null;
    const amounts = { ...emptyOdds(), astrite: withinLimit(over.astrite, ODDS_LIMITS.astrite), wishes: withinLimit(over.wishes, ODDS_LIMITS.wishes) };
    fill(amounts);
    // not read back from the fields: the page hands a changed one back only after it has drawn again
    taken.value = JSON.stringify(amounts);
  }
  function putBack(): void {
    if (setAside.value) fill(setAside.value);
    setAside.value = null;
  }

  let timer: ReturnType<typeof setTimeout> | null = null;
  const keep = (): void => {
    if (timer) clearTimeout(timer);
    timer = null;
    if (!borrowed.value) writeOdds(now.value);
  };
  onMounted(() => {
    const kept = readOdds(LUNITE_TOPUP_TIERS.length);
    if (kept) fill(kept);
    watch(now, () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(keep, 250);
    });
    window.addEventListener("pagehide", flush);
  });
  // a reload or a page left inside that quarter second still keeps the last amount
  const flush = (): void => {
    if (timer) keep();
  };
  onBeforeUnmount(() => {
    flush();
    window.removeEventListener("pagehide", flush);
  });

  return { limited, typed, borrowed, clear, take, setAside, putBack };
}
