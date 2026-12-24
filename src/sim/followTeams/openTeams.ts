// Wuthering Tools+: which saved teams are open right now, in any tab: a team someone looks at is never rewritten under
// them (batch 36, beta "followTeams"). Each open team holds a browser lock of its own name; the lock goes with the tab.
import { getCurrentScope, onScopeDispose, ref, watch, type Ref } from "vue";
import { teamIdOf } from "../teamsScreen/teamIdOf";

const PREFIX = "wt-team-open:";

/** Holds the open team's lock while it is open (teamsScreen/teamLink.ts), and lets go of it when the page is left: a page
 *  the browser keeps for Back would hold it on. */
export function holdOpenTeam(open: Ref<string | null>): void {
  const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
  if (!locks) return;
  const shown = ref(true);
  const leave = (): void => void (shown.value = false);
  const back = (): void => void (shown.value = true);
  window.addEventListener("pagehide", leave);
  window.addEventListener("pageshow", back);
  if (getCurrentScope())
    onScopeDispose(() => {
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("pageshow", back);
    });
  watch(
    () => (shown.value ? open.value : null),
    (id, _before, onCleanup) => {
      if (!id) return;
      let release = (): void => {};
      const closed = new Promise<void>((resolve) => (release = resolve));
      // shared: the same team may be open in two tabs
      void locks.request(PREFIX + id, { mode: "shared" }, () => closed).catch(() => {});
      onCleanup(release);
    },
    { immediate: true, flush: "sync" }, // nothing runs after `pagehide`
  );
}

/** The teams open in any tab, and by the address the one in this tab. */
export async function openTeamIds(): Promise<Set<string>> {
  const here = typeof location === "undefined" ? null : teamIdOf(new URLSearchParams(location.search).get("team"));
  const out = new Set<string>(here ? [here] : []);
  try {
    for (const lock of (await navigator.locks.query()).held ?? []) if (lock.name?.startsWith(PREFIX)) out.add(lock.name.slice(PREFIX.length));
  } catch {
    /* no locks in this browser: the address is all there is */
  }
  return out;
}
