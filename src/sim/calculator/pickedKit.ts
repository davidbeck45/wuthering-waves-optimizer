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
// - A page that goes during the wait opens on the resonator picked: a file gone since a deploy brings the guarded reload
//   (perf/chunkReload.ts), and a player who sees nothing happen reloads by hand. It is stored as the page goes and not
//   before: until then the page is still the old one's. The same when another page of the app is opened meanwhile.
// - The first resonator of a visit has no other to stay on. The same bar says that the file is on its way. When it does not
//   come the page says what is missing until it is there (perf/PageLoadError.vue); then the calculator is built afresh, for
//   its parts asked for the same file and gave up.
// - A dialog opened during the wait (the builds, a weapon, an echo, the phone's sheet with the level) is about the one
//   shown: the page goes over once it is closed. A build saved there went into the new one's record.
// - A wait that lasts is said in words, with whose page it still is: only the thin bar moved. A dialog opened on the page
//   carries the name in front of its title for that time, "Anna · Browse weapons" (ui/screens/dialogs.css): it did not say
//   whom it dresses, and on a phone it covers every name there is. The line keeps off it: it lay over the dialog's own ✕.
// - Optimize pressed during the wait is for the one picked, as it always was: the press waits, and is made on the page that
//   one is on (`afterwards`, optimizer/optimizerPress.ts). It ran the one shown, and the run was dropped as the page went over.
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

/** how often an open dialog is looked at while a pick waits for it */
const LOOK_MS = 150;
const dialogOpen = (): boolean => !!document.querySelector("dialog[open], [data-test-command-sheet]");

/** A wait of so many looks is said in words. A file takes 70 to 410 ms on a phone's 4G or 3G: a line for those would only flash. */
const LONG = 6;
export const SAY_MS = LONG * LOOK_MS;
export const onItsWayText = (picked: string, shown: string): string => `Loading ${characterShortName(picked)}. You are still on ${characterShortName(shown)}.`;

const WHOSE = "data-wt-whose";
/** The open dialogs of Ryan's (AppModal) carry the name of the one they are about. Not the substats' weights, whose title has the
 *  name (for a Rover written another way), and not the list of resonators, which is about none: known by its ✕, for a search that
 *  finds nothing leaves no card in it. */
function nameDialogs(name: string): void {
  for (const dialog of document.querySelectorAll("dialog.app-modal[open]:not(#modal-echo-rating-weights-editor)")) {
    if (!dialog.querySelector("[data-test-character-browser-close]")) dialog.querySelector("h3")?.setAttribute(WHOSE, name);
  }
}
const unnameDialogs = (): void => document.querySelectorAll(`[${WHOSE}]`).forEach((title) => title.removeAttribute(WHOSE));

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
  /** the one asked for last, and the number of that question: only the last one has an answer */
  let wanted = "";
  let question = 0;
  let waiting = false;
  /** its file has come, and a dialog on the one shown is still open */
  let here = false;
  /** what was pressed during the wait and is meant for the one picked */
  let later: (() => void) | null = null;
  let left = false;
  /** the reload has begun, and the store names the one it opens on */
  let going = false;
  /** the one that failed last, and how often in a row */
  let failed = { key: "", times: 0 };
  /** one more with every wait: the classic picker names the resonator pressed, and is built afresh on the one that stays */
  const waits = ref(0);

  /** the one message about a pick: a long wait, or a file that did not come */
  let line = { text: "", id: -1 };
  /** closed by the player: nothing puts it back before the next wait, and a dialog opened and closed did */
  let shut = false;
  let looks = 0;
  let looking: ReturnType<typeof setTimeout> | undefined;
  const say = (text: string, variant: "info" | "error" = "info"): void => {
    if (text === line.text) return;
    const { toasts, showToast, dismissToast } = useToast();
    dismissToast(line.id);
    if (text) showToast(text, variant, variant === "error" ? 8000 : 0);
    line = { text, id: text ? toasts.value[toasts.value.length - 1].id : -1 };
  };
  /** every LOOK_MS of a wait */
  const look = (): void => {
    looks++;
    nameDialogs(characterShortName(onPage));
    shut ||= line.id >= 0 && !useToast().toasts.value.some((toast) => toast.id === line.id);
    // not over a dialog or the phone's sheet, which say whose they are; and with the file here the page goes over now
    say(shut || looks < LONG || here || dialogOpen() ? "" : onItsWayText(wanted, onPage));
    looking = setTimeout(look, LOOK_MS);
  };

  const asked = (key: string): Promise<boolean> => load(key).then(Boolean, () => false);
  const wait = (on: boolean): void => {
    waiting = on;
    here = shut = false;
    looks = 0;
    clearTimeout(looking);
    say("");
    unnameDialogs();
    if (on && onPage) looking = setTimeout(look, LOOK_MS);
    later = null; // one taken back, a file that did not come
    waitsForFile(on);
    if (on) addEventListener("pagehide", opensOnIt);
    else removeEventListener("pagehide", opensOnIt);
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
  function opensOnIt(): void {
    going = true;
    name(wanted);
    store.$persist?.(); // now: the store's own write comes after the page has gone in some browsers
    const back = (): void => {
      going = false;
      stay();
    };
    addEventListener("pageshow", back, { once: true }); // the browser kept the page and shows it again
  }
  // A press on the one the store names already: its followers hear nothing of it. During a wait that is the one shown, and
  // the press takes the pick back; before the first one is here it asks for that one again.
  store.$onAction?.((call) => {
    if (call.name === "setActiveCharacter" && !mine && call.args[0] === store.activeCharacter) pick(store.activeCharacter);
  });
  /** Nothing is missing on the page (any more). */
  const nothingMissing = (): void => {
    failed = { key: "", times: 0 };
    if (failedPage.value?.again) failedPage.value = null;
  };
  // for the first one, until `came` or `firstMissing`; not for one that is here: building the page takes longer than the
  // bar's own wait, and it flashed at every return to the calculator
  if (!come.has(store.activeCharacter)) waitsForFile(true);
  onBeforeUnmount(() => {
    left = true;
    if (!onPage) waitsForFile(false);
    if (!waiting) return;
    wait(false);
    if (store.activeCharacter === onPage) name(wanted); // unless another was named since
  });

  /** The first resonator once more; its file is here when the calculator is built again. */
  async function again(key: string): Promise<void> {
    const mineIs = ++question;
    const came = await asked(key);
    if (left || onPage || question !== mineIs) return;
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
    later = null;
    say(""); // that another one did not come: one whose file is here goes over without a wait
    if (waiting) wait(false);
    if (!onPage && key === shown.value) {
      if (failed.key === key) void again(key); // else its file is still on its way
      return;
    }
    const mineIs = ++question;
    if (!onPage) {
      nothingMissing(); // another one in the place of the first: that one is not asked for any more
      waitsForFile(!come.has(key));
    }
    if (!onPage || key === onPage || come.has(key)) {
      shown.value = key;
      return;
    }
    stay();
    waits.value++;
    wait(true);
    void asked(key).then((came) => {
      if (came) come.add(key);
      if (left || question !== mineIs) return;
      if (!came) return missing(key);
      goOver(key, mineIs);
    });
  }

  /** The file is here: at once, or when the dialog that is open on the one shown is closed. */
  function goOver(key: string, mineIs: number): void {
    if (left || question !== mineIs) return;
    if (dialogOpen()) {
      here = true;
      waitsForFile(false);
      setTimeout(() => goOver(key, mineIs), LOOK_MS);
      return;
    }
    const act = later;
    wait(false);
    later = act; // `came` hands it over
    shown.value = key;
  }

  /** The file did not come. */
  function missing(key: string): void {
    wanted = key;
    const mineIs = question;
    failed = { key, times: failed.key === key ? failed.times + 1 : 1 };
    const { times } = failed;
    const tell = (): void => {
      if (left || question !== mineIs) return;
      wait(false);
      if (onPage) say(kitMissingText(key, isOnline(), times), "error"); // gone with the next pick: it stood beside the page of the one it named
      else firstMissing(key, times);
    };
    if (!reloadUnderWay()) return tell();
    if (!waiting) wait(true);
    ifCalledOff(tell);
  }

  /** Nothing to stay on: a line says so. It tries again by itself once there is a connection; closed, this does. */
  function firstMissing(key: string, times: number): void {
    waitsForFile(false);
    const offline = !isOnline();
    failedPage.value = { path: `${location.pathname}${location.search}`, title: characterShortName(key), first: false, offline, times, again: () => again(key) };
    if (!offline) return;
    const connected = (): void => {
      if (!left && !onPage && wanted === key && !failedPage.value?.again) void again(key);
    };
    addEventListener("online", connected, { once: true });
  }

  return {
    pick,
    missing,
    waits,
    /** For a press that means the one picked: `act` once the page goes over to it. False when nothing is on its way. */
    afterwards(act: () => void): boolean {
      if (waiting) later = act;
      return waiting;
    },
    /** the kit is here, and the page goes over to it now */
    came(key: string): void {
      come.add(key);
      onPage = wanted = key;
      waitsForFile(false);
      nothingMissing();
      const act = later;
      later = null;
      act?.();
    },
    /** the player has left this calculator */
    left: (): boolean => left,
  };
}
