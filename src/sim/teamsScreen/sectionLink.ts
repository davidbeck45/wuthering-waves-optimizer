// Wuthering Tools+ (batch 36, home-12): the tab of a page has its own address: `/inventory?tab=presets`,
// `/settings?section=backup-restore`.
//
// Ryan's Inventory.vue and SettingsView.vue keep the open tab in a local ref, so the address stayed the page's: a reload dropped
// Presets to Echoes and Backup & Restore to Preferences, and a phone's Back left the page. Each calls this once (one marked
// line). Opening a tab adds an entry, so Back goes to the tab before it; the first tab has the plain address. The page's other
// query keys (the inventory's filters, useInventoryQueryState.ts) are left as they are.
import { watch, type Ref } from "vue";
import { useRoute, useRouter } from "vue-router";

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
  watch(section, (open) => {
    if (route.path !== path || open === named()) return;
    const query = { ...route.query };
    if (open === first) delete query[key];
    else query[key] = open;
    void router.push({ path, query });
  });
}
