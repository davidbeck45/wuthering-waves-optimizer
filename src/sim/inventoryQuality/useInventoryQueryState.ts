// Wuthering Tools+ (batch 21, inventory-02): the echo inventory's search, filters and page live in the address bar, so
// they survive Back (an echo's chip opens Echo Lab, "‹ Inventory" comes back) and a reload, and a link with a filter
// opens on that filter. Ryan's filters are plain refs in InventoryEchoesBrowser.vue's setup; the one marked call line
// there hands them to useInventoryQueryState(). The plus sort is not here: it already persists (INVENTORY_SORT_KEY).
//
// A link may name a filter the inventory no longer has (a set, a main stat, a page past the end, or a search with no
// echo left): each value is checked before it is applied, and when what is left still shows no echo of an inventory
// that has echoes, every restored filter is dropped again, so the link opens the plain inventory, never an empty one.
import { nextTick, watch, type Ref } from "vue";
import { useRoute, useRouter, type LocationQuery, type LocationQueryRaw } from "vue-router";

export type InventoryFlag = "locked" | "trash" | "temp" | "ignored" | "fav" | "dupes" | "incomplete" | "unfinished";
export const INVENTORY_FLAGS: readonly InventoryFlag[] = ["locked", "trash", "temp", "ignored", "fav", "dupes", "incomplete", "unfinished"];

/** The inventory's filters as plain values. */
export type InventoryQueryValues = {
  q: string;
  set: string | null;
  cost: number | null;
  main: string | null;
  sub: string[];
  flags: Record<InventoryFlag, boolean>;
  cvMin: number;
  cvMax: number;
  rvMin: number;
  rvMax: number;
  page: number;
  /** "New since the last import" (beta) */
  fresh: boolean;
  /** "Feed candidates" */
  feed: boolean;
};

/** What a link may name: anything else is dropped. */
export type InventoryQueryLimits = {
  sets: readonly string[];
  mainStats: readonly string[];
  substats: readonly string[];
  costs: readonly number[];
  cvMax: number;
  rvMax: number;
};

/** The query keys this module owns (everything else in the address bar is left alone). */
export const INVENTORY_QUERY_KEYS = ["q", "set", "cost", "main", "sub", "only", "cv", "rv", "page", "new", "feed"] as const;

const one = (v: LocationQuery[string] | undefined): string | null => {
  const s = Array.isArray(v) ? v[0] : v;
  return typeof s === "string" && s !== "" ? s : null;
};

function range(raw: string | null, max: number): [number, number] | null {
  if (!raw) return null;
  const m = /^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/.exec(raw);
  if (!m) return null;
  const lo = Number(m[1]);
  const hi = Number(m[2]);
  if (!(lo >= 0 && hi <= max && lo <= hi)) return null;
  if (lo === 0 && hi === max) return null;
  return [lo, hi];
}

/** The values a query names, each checked against the limits; `null` for a key the query does not set or sets to
 *  something the inventory does not have. */
export function parseInventoryQuery(query: LocationQuery, limits: InventoryQueryLimits): Partial<InventoryQueryValues> {
  const out: Partial<InventoryQueryValues> = {};
  const q = one(query.q);
  if (q) out.q = q.slice(0, 100);
  const set = one(query.set);
  if (set && limits.sets.includes(set)) out.set = set;
  const cost = Number(one(query.cost));
  if (limits.costs.includes(cost)) out.cost = cost;
  const main = one(query.main);
  if (main && limits.mainStats.includes(main)) out.main = main;
  const sub = (one(query.sub) ?? "").split(",").filter((s) => limits.substats.includes(s));
  if (sub.length) out.sub = [...new Set(sub)];
  const only = (one(query.only) ?? "").split(",").filter((s): s is InventoryFlag => (INVENTORY_FLAGS as readonly string[]).includes(s));
  if (only.length) out.flags = Object.fromEntries(INVENTORY_FLAGS.map((f) => [f, only.includes(f)])) as Record<InventoryFlag, boolean>;
  const cv = range(one(query.cv), limits.cvMax);
  if (cv) [out.cvMin, out.cvMax] = cv;
  const rv = range(one(query.rv), limits.rvMax);
  if (rv) [out.rvMin, out.rvMax] = rv;
  if (one(query.new) === "1") out.fresh = true;
  if (one(query.feed) === "1") out.feed = true;
  const page = Number(one(query.page));
  if (Number.isInteger(page) && page > 1) out.page = page;
  return out;
}

/** The query for these values: a key at its default is left out, so the plain inventory has a plain address. */
export function inventoryQueryFor(v: InventoryQueryValues, limits: Pick<InventoryQueryLimits, "cvMax" | "rvMax">): Record<string, string> {
  const out: Record<string, string> = {};
  if (v.q.trim()) out.q = v.q.trim();
  if (v.set) out.set = v.set;
  if (v.cost) out.cost = String(v.cost);
  if (v.main) out.main = v.main;
  if (v.sub.length) out.sub = v.sub.join(",");
  const only = INVENTORY_FLAGS.filter((f) => v.flags[f]);
  if (only.length) out.only = only.join(",");
  if (v.cvMin > 0 || v.cvMax < limits.cvMax) out.cv = `${v.cvMin}-${v.cvMax}`;
  if (v.rvMin > 0 || v.rvMax < limits.rvMax) out.rv = `${v.rvMin}-${v.rvMax}`;
  if (v.fresh) out.new = "1";
  if (v.feed) out.feed = "1";
  if (v.page > 1) out.page = String(v.page);
  return out;
}

export type InventoryQueryRefs = {
  q: Ref<string>;
  set: Ref<string | null>;
  cost: Ref<number | null>;
  main: Ref<string | null>;
  sub: Ref<string[]>;
  cvMin: Ref<number>;
  cvMax: Ref<number>;
  rvMin: Ref<number>;
  rvMax: Ref<number>;
  page: Ref<number>;
  fresh: Ref<boolean>;
  feed: Ref<boolean>;
} & Record<InventoryFlag, Ref<boolean>>;

export type InventoryQueryOptions = {
  sets: Readonly<Ref<readonly string[]>>;
  mainStats: Readonly<Ref<readonly string[]>>;
  substats: readonly string[];
  cvMax: number;
  rvMax: number;
  /** the list the filters leave, and the whole inventory: to tell "this link's filters match nothing" */
  shown: Readonly<Ref<readonly unknown[]>>;
  all: Readonly<Ref<readonly unknown[] | null | undefined>>;
  totalPages: Readonly<Ref<number>>;
};

function read(r: InventoryQueryRefs): InventoryQueryValues {
  return {
    q: r.q.value,
    set: r.set.value,
    cost: r.cost.value,
    main: r.main.value,
    sub: r.sub.value,
    flags: Object.fromEntries(INVENTORY_FLAGS.map((f) => [f, r[f].value])) as Record<InventoryFlag, boolean>,
    cvMin: r.cvMin.value,
    cvMax: r.cvMax.value,
    rvMin: r.rvMin.value,
    rvMax: r.rvMax.value,
    page: r.page.value,
    fresh: r.fresh.value,
    feed: r.feed.value,
  };
}

function apply(r: InventoryQueryRefs, v: Partial<InventoryQueryValues>): void {
  if (v.q !== undefined) r.q.value = v.q;
  if (v.set !== undefined) r.set.value = v.set;
  if (v.cost !== undefined) r.cost.value = v.cost;
  if (v.main !== undefined) r.main.value = v.main;
  if (v.sub !== undefined) r.sub.value = v.sub;
  if (v.flags) for (const f of INVENTORY_FLAGS) r[f].value = v.flags[f];
  if (v.cvMin !== undefined) r.cvMin.value = v.cvMin;
  if (v.cvMax !== undefined) r.cvMax.value = v.cvMax;
  if (v.rvMin !== undefined) r.rvMin.value = v.rvMin;
  if (v.rvMax !== undefined) r.rvMax.value = v.rvMax;
  if (v.fresh !== undefined) r.fresh.value = v.fresh;
  if (v.feed !== undefined) r.feed.value = v.feed;
}

function clearRestored(r: InventoryQueryRefs, v: Partial<InventoryQueryValues>, o: InventoryQueryOptions): void {
  if (v.q !== undefined) r.q.value = "";
  if (v.set !== undefined) r.set.value = null;
  if (v.cost !== undefined) r.cost.value = null;
  if (v.main !== undefined) r.main.value = null;
  if (v.sub !== undefined) r.sub.value = [];
  if (v.flags) for (const f of INVENTORY_FLAGS) r[f].value = false;
  if (v.cvMin !== undefined) r.cvMin.value = 0;
  if (v.cvMax !== undefined) r.cvMax.value = o.cvMax;
  if (v.rvMin !== undefined) r.rvMin.value = 0;
  if (v.rvMax !== undefined) r.rvMax.value = o.rvMax;
  if (v.fresh !== undefined) r.fresh.value = false;
  if (v.feed !== undefined) r.feed.value = false;
}

/** Call once in the inventory's setup, after its filter refs exist. */
export function useInventoryQueryState(refs: InventoryQueryRefs, o: InventoryQueryOptions): void {
  const route = useRoute();
  const router = useRouter();
  if (!route || !router) return;
  const limits = (): InventoryQueryLimits => ({
    sets: o.sets.value,
    mainStats: o.mainStats.value,
    substats: o.substats,
    costs: [1, 3, 4],
    cvMax: o.cvMax,
    rvMax: o.rvMax,
  });
  const restored = parseInventoryQuery(route.query, limits());
  const path = route.path;
  // the other filters start at their defaults with the page; "New" and "Feed candidates" outlive it, so the address
  // decides them here too: left on, a link to one set opened on the new echoes of that set, often none
  refs.fresh.value = false;
  refs.feed.value = false;
  apply(refs, restored);

  // the filters' own watcher (Ryan's) sends the page back to 1 when they change; the page is set after it has run,
  // and only once the echoes are in (before that there is one page)
  let ready = false;
  const settle = (): void => {
    const hasEchoes = (o.all.value?.length ?? 0) > 0;
    const filtered = Object.keys(restored).some((k) => k !== "page");
    if (hasEchoes && filtered && o.shown.value.length === 0) {
      clearRestored(refs, restored, o);
      delete restored.page;
    }
    void nextTick(() => {
      if (restored.page) refs.page.value = Math.min(restored.page, Math.max(1, o.totalPages.value));
      ready = true;
      write();
    });
  };
  if ((o.all.value?.length ?? 0) > 0) void nextTick(settle);
  else {
    const stop = watch(
      () => o.all.value?.length ?? 0,
      (n) => {
        if (n > 0) {
          stop();
          void nextTick(settle);
        }
      },
    );
    // an empty inventory: nothing to wait for; the filters still go back into the address bar
    void nextTick(() => {
      if (!ready && (o.all.value?.length ?? 0) === 0) {
        ready = true;
        write();
      }
    });
  }

  // the list can get shorter after the page was set ("New" narrows it once the backup is read): never a page past its end
  watch(o.totalPages, (total) => {
    if (ready && total > 0 && refs.page.value > total) refs.page.value = total;
  });

  /** our keys as each replace() still on its way wrote them: their arrival is not a navigation to follow, even when
   *  a keystroke has moved the search on since */
  const pending: string[] = [];
  function write(): void {
    if (!ready || route.path !== path) return;
    const ours = inventoryQueryFor(read(refs), limits());
    const next: LocationQueryRaw = {};
    for (const [k, v] of Object.entries(route.query)) if (!(INVENTORY_QUERY_KEYS as readonly string[]).includes(k)) next[k] = v;
    Object.assign(next, ours);
    const same =
      INVENTORY_QUERY_KEYS.every((k) => (one(route.query[k]) ?? undefined) === ours[k]);
    if (same) return;
    pending.push(JSON.stringify(ours));
    void router.replace({ query: next });
  }
  watch(
    () => [read(refs), o.totalPages.value],
    () => write(),
    { deep: true, flush: "post" },
  );

  // A navigation to this same page that changes the query (the nav's Inventory link while a filter is on, Back or
  // Forward between two such entries, a link pasted into the address bar of the open page) keeps the component, so
  // without this the list stayed filtered under a plain address, and a reload then lost the filters. The filters now
  // follow the address: a key it leaves out goes back to its default. Our own replace() matches the refs and is skipped.
  watch(
    () => route.query,
    (query) => {
      if (!ready || route.path !== path) return;
      const incoming = Object.fromEntries(
        INVENTORY_QUERY_KEYS.flatMap((k) => (one(query[k]) === null ? [] : [[k, one(query[k])]])),
      );
      const mine = pending.indexOf(JSON.stringify(incoming));
      if (mine >= 0) {
        pending.splice(0, mine + 1);
        return;
      }
      const ours = inventoryQueryFor(read(refs), limits());
      if (INVENTORY_QUERY_KEYS.every((k) => (one(query[k]) ?? undefined) === ours[k])) return;
      const v = parseInventoryQuery(query, limits());
      apply(refs, { ...defaults(o), ...v, flags: v.flags ?? defaults(o).flags });
      // Ryan's filter watcher sends the page to 1 first; the address's page is set after it
      void nextTick(() => {
        refs.page.value = Math.min(v.page ?? 1, Math.max(1, o.totalPages.value));
      });
    },
  );
}

function defaults(o: Pick<InventoryQueryOptions, "cvMax" | "rvMax">): Omit<InventoryQueryValues, "page"> {
  return {
    q: "",
    set: null,
    cost: null,
    main: null,
    sub: [],
    flags: Object.fromEntries(INVENTORY_FLAGS.map((f) => [f, false])) as Record<InventoryFlag, boolean>,
    cvMin: 0,
    cvMax: o.cvMax,
    rvMin: 0,
    rvMax: o.rvMax,
    fresh: false,
    feed: false,
  };
}
