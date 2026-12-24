// Wuthering Tools+ — the calculator goes over to another resonator once that one's file is here (batch 36,
// last/guard2.md and last/guard3.md).
//
// Each resonator's kit is a file of its own, asked for at the pick. Half of the page used to go over at the press and the
// other half when the file came. On a weak signal it read "Anna" beside Mornye's weapon, echoes and stats, and a level or
// forte step taken there was saved in Mornye's record, counted from Anna's; without a signal it stayed that way. Now the
// page is one resonator's at every moment: it stays on the one it shows, with the thin bar at the top while the file is on
// its way (shell/routeProgress.ts), and goes over in one step. When the file does not come nothing has changed, and the
// player hears why.
//
// - A pick through the store (the search, the classic bar) has moved the store's resonator already. It is put back for the
//   wait: the calculator reads that one's buffs.
// - A file gone since a deploy brings the guarded reload (perf/chunkReload.ts). It opens on the resonator picked, which is
//   stored as the page goes and not before: until then the page is still the old one's.
// - The first resonator of a visit has no other to stay on. The page says what is missing until it is there
//   (perf/PageLoadError.vue); then the calculator is built afresh, for its parts asked for the same file and gave up.
// - A calculator the player has left moves nothing any more. It used to pull them off the resonator they opened since.
import { onBeforeUnmount, ref, type Ref } from "vue";
import { getCharByName } from "../../characters/characters";
import { useToast } from "../../composables/useToast";
import { characterShortName } from "../display/names";
import { ifCalledOff, reloadUnderWay } from "../perf/chunkReload";
import { failedPage, isOnline } from "../perf/pageLoad";
import { waitsForFile } from "../shell/routeProgress";

/** Part of the calculator's key on its page (pages/HomeView.vue): one more builds it afresh. */
export const calculatorRun = ref(0);

/** kits that came during this visit: the page goes over to these at the press, as ever */
const come = new Set<string>();

/** What the player reads when a pick did not come and the page stays as it is. `times`: the failures in a row; Firefox and
 *  Safari keep a file that failed as failed until the page is reloaded. */
export function kitMissingText(key: string, online = isOnline(), times = 1): string {
  const name = characterShortName(key);
  if (!online) return `${name} needs a connection the first time, and you are offline.`;
  return times > 1 ? `${name} could not load again. Reload the page, then pick ${name} once more.` : `${name} could not load. Check your connection, then pick ${name} again.`;
}

/** The character store, as far as a pick goes. */
export interface ActiveStore {
  activeCharacter: string;
  setActiveCharacter: (key: string) => void; // eslint-disable-line no-unused-vars -- the parameter of a function type
  /** pinia: every call of the store, for as long as the calculator is there */
  $onAction?: (seen: (call: { name: string; args: unknown[] }) => void) => unknown; // eslint-disable-line no-unused-vars -- the same
  /** pinia-plugin-persistedstate: writes the store now */
  $persist?: () => void;
}

/** `shown`: the resonator the calculator is on. Called in its setup. */
export function pickedKit(shown: Ref<string>, store: ActiveStore, load: (key: string) => Promise<unknown> = getCharByName) { // eslint-disable-line no-unused-vars -- the parameter of a function type
  /** the resonator whose kit is on the page; none until the first one is here */
  let onPage = "";
  /** the one asked for last */
  let wanted = "";
  let waiting = false;
  let left = false;
  /** the reload has begun, and the store names the one it opens on */
  let going = false;
  /** the one that failed last, and how often in a row */
  let failed = { key: "", times: 0 };
  /** one more with every wait: the classic picker names the resonator pressed, and is built afresh on the one that stays */
  const waits = ref(0);

  const asked = (key: string): Promise<boolean> => load(key).then(Boolean, () => false);
  const wait = (on: boolean): void => {
    waiting = on;
    waitsForFile(on);
  };
  /** a call of the store that is no pick */
  let mine = false;
  const name = (key: string): void => {
    mine = true;
    store.setActiveCharacter(key);
    mine = false;
  };
  const stay = (): void => {
    if (onPage && store.activeCharacter !== onPage) name(onPage);
  };
  // the search pressed on the one that is shown takes the pick back; the store names that one already, so nobody else hears of it
  store.$onAction?.((call) => {
    if (call.name === "setActiveCharacter" && !mine && waiting && call.args[0] === onPage && store.activeCharacter === onPage) pick(onPage);
  });
  /** Nothing is missing on the page (any more). */
  const nothingMissing = (): void => {
    failed = { key: "", times: 0 };
    if (failedPage.value?.again) failedPage.value = null;
  };
  onBeforeUnmount(() => {
    left = true;
    if (waiting) wait(false);
  });

  /** The first resonator once more; its file is here when the calculator is built again. */
  async function again(key: string): Promise<void> {
    const came = await asked(key);
    if (left || onPage || wanted !== key) return;
    if (!came) return missing(key);
    nothingMissing();
    name(key);
    calculatorRun.value++;
  }

  /** Every way to another resonator comes through here. */
  function pick(key: string): void {
    if (going) return;
    if (waiting && key === wanted) return stay();
    wanted = key;
    if (waiting) wait(false);
    if (!onPage && key === shown.value) {
      if (failed.key === key) void again(key); // else its file is still on its way
      return;
    }
    if (!onPage) nothingMissing(); // another one in the place of the first: that one is not asked for any more
    if (!onPage || key === onPage || come.has(key)) {
      shown.value = key;
      return;
    }
    stay();
    waits.value++;
    wait(true);
    void asked(key).then((came) => {
      if (left || wanted !== key) return;
      if (!came) return missing(key);
      wait(false);
      come.add(key);
      shown.value = key;
    });
  }

  /** The file did not come. */
  function missing(key: string): void {
    wanted = key;
    failed = { key, times: failed.key === key ? failed.times + 1 : 1 };
    const { times } = failed;
    const say = (): void => {
      if (left || wanted !== key) return;
      if (waiting) wait(false);
      if (onPage) useToast().showToast(kitMissingText(key, isOnline(), times), "error", 8000);
      else failedPage.value = { path: `${location.pathname}${location.search}`, title: characterShortName(key), first: false, offline: !isOnline(), times, again: () => again(key) };
    };
    if (!reloadUnderWay()) return say();
    if (!waiting) wait(true);
    const opensOnIt = (): void => {
      if (left || wanted !== key) return;
      going = true;
      name(key);
      store.$persist?.(); // now: the store's own write comes after the page has gone in some browsers
    };
    addEventListener("pagehide", opensOnIt, { once: true });
    ifCalledOff(() => {
      removeEventListener("pagehide", opensOnIt);
      say();
    });
  }

  return {
    pick,
    missing,
    waits,
    /** the kit is here, and the page goes over to it now */
    came(key: string): void {
      come.add(key);
      onPage = wanted = key;
      nothingMissing();
    },
    /** the player has left this calculator */
    left: (): boolean => left,
  };
}
