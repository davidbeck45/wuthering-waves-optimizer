// Wuthering Tools+ — a game-data resource in a component: what the cache holds paints at once, and the feed is asked
// when that is older than the resource's TTL (cache.ts `loadGameResource`). A request still running when the
// component goes is left to finish — it is a few KB, two parts of a page share it, and its answer lands in the cache
// for the next visit — but it no longer touches this component's state. The resource may be a getter: null means
// "nothing to ask for yet" (a season that has not begun, a page still finding out which one it wants).
//
// The first network read waits for the mount, so server-side or test code that only sets a component up never
// reaches the network; a unit test never does anyway (client.ts).
import { computed, onBeforeUnmount, onMounted, shallowRef, toValue, watch, type ComputedRef, type MaybeRefOrGetter, type ShallowRef } from "vue";
import { loadGameResource, readHeld, type GameDataStorage, type GameResource, type Held } from "./cache";

export interface UseGameResourceOptions {
  fetchImpl?: typeof fetch;
  storage?: GameDataStorage | null;
  /** false: the cache only (a page that must not start a request of its own) */
  revalidate?: boolean;
}

export interface GameResourceState<T> {
  held: ShallowRef<Held<T>>;
  data: ComputedRef<T | null>;
  /** a request is running */
  loading: ShallowRef<boolean>;
  /** ask the feed now (`force`: even when the held copy is fresh); resolves when the answer is in `held` */
  refresh(force?: boolean): Promise<void>;
}

const NOTHING: Held<never> = { data: null, source: "none", fetchedAt: 0, stale: true, error: null };

export function useGameResource<T>(resource: MaybeRefOrGetter<GameResource<T> | null>, opts: UseGameResourceOptions = {}): GameResourceState<T> {
  const first = toValue(resource);
  const held = shallowRef<Held<T>>(first ? readHeld(first, { storage: opts.storage }) : NOTHING) as ShallowRef<Held<T>>;
  const loading = shallowRef(false);
  /** the request whose answer may still write this component's state */
  let owner: object | null = null;
  let mounted = false;

  async function refresh(force = false): Promise<void> {
    const res = toValue(resource);
    owner = null;
    if (!res) {
      held.value = NOTHING;
      loading.value = false;
      return;
    }
    const mine = {};
    owner = mine;
    const { held: now, refreshed } = loadGameResource(res, { fetchImpl: opts.fetchImpl, storage: opts.storage, force, revalidate: opts.revalidate });
    held.value = now;
    if (!refreshed) {
      loading.value = false;
      owner = null;
      return;
    }
    loading.value = true;
    const next = await refreshed;
    // a newer request (another resource, a forced refresh) or the unmount owns the state now
    if (owner !== mine) return;
    owner = null;
    loading.value = false;
    held.value = next;
  }

  watch(
    () => toValue(resource)?.name ?? null,
    () => {
      const res = toValue(resource);
      held.value = res ? readHeld(res, { storage: opts.storage }) : NOTHING;
      if (mounted) void refresh();
    },
  );
  onMounted(() => {
    mounted = true;
    void refresh();
  });
  onBeforeUnmount(() => {
    mounted = false;
    owner = null;
  });

  return { held, data: computed(() => held.value.data), loading, refresh };
}
