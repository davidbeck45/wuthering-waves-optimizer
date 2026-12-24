// Wuthering Tools+ (batch 36, home-12): the tab of a page has its own address: `/inventory?tab=presets`,
// `/settings?section=backup-restore`.
//
// Ryan's Inventory.vue and SettingsView.vue keep the open tab in a local ref, so the address stayed the page's: a reload dropped
// Presets to Echoes and Backup & Restore to Preferences, and a phone's Back left the page. Each calls this once (one marked
// line). Opening a tab adds an entry, so Back goes to the tab before it; the first tab has the plain address. The page's other
// query keys (the inventory's filters, useInventoryQueryState.ts) are left as they are.
import { watch, type Ref } from "vue";
import { NavigationFailureType, isNavigationFailure, useRoute, useRouter } from "vue-router";

export function useSectionLink<T extends string>(section: Ref<T>, key: string, sections: readonly T[]): void {
  const route = useRoute();
  const router = useRouter();
  if (!route || !router) return; // mounted without a router (a unit test of Ryan's component): nothing to read
  const path = route.path;
  const first = sections[0]!;
  const named = (): T => {
    const raw = route.query[key];
    const value = Array.isArray(raw) ? raw[0] : raw;
    return sections.find((s) => s === value) ?? first;
  };

  section.value = named();
  watch(
    () => route.query[key],
    () => {
      if (route.path === path) section.value = named();
    },
  );
  const write = async (open: T): Promise<void> => {
    if (route.path !== path || open === named()) return;
    const query = { ...route.query };
    if (open === first) delete query[key];
    else query[key] = open;
    const failure = await router.push({ path, query });
    if (!isNavigationFailure(failure, NavigationFailureType.cancelled)) return;
    // the inventory corrects its own keys as its list opens (a page past the end) and its replace(), made from the address before
    // ours, overtook it: the list was open under `tab=presets`. Written again once that one has landed
    const stop = router.afterEach((to) => {
      stop();
      if (to.path === path && section.value === open) void write(open);
    });
  };
  watch(section, (open) => void write(open));
}
