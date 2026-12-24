// Wuthering Tools+ — a resonator picked in the calculator whose file did not come (batch 36, last/guard2.md).
//
// Each resonator's kit is a file of its own, asked for at the pick. Without a signal it never came and nothing said so:
// by then half of the page had gone over to the new name. It read "Anna" beside Camellya's weapon, echoes and stats, a
// forte step taken there was saved in Camellya's record, and a second press on Camellya did nothing. Now the pick is
// taken back to the resonator whose kit is on the page, and the player hears why.
//
// A file gone since a deploy brings the guarded reload (perf/chunkReload.ts). It opens on the resonator picked; only when
// it is called off is the pick taken back.
import { useToast } from "../../composables/useToast";
import { characterShortName } from "../display/names";
import { ifCalledOff, reloadUnderWay } from "../perf/chunkReload";
import { isOnline } from "../perf/pageLoad";

/** What the player reads. `first`: no other resonator is on the page to go back to. */
export function kitMissingText(key: string, first: boolean, online = isOnline()): string {
  const name = characterShortName(key);
  if (!online) return `${name} needs a connection the first time, and you are offline.`;
  return `${name} could not load. Check your connection, then ${first ? "reload the page" : `pick ${name} again`}.`;
}

/** `shown`: the resonator the calculator has gone over to. `makeActive`: the store's own switch. */
export function pickedKit(shown: { value: string }, makeActive: (key: string) => void) { // eslint-disable-line no-unused-vars -- the parameter of a function type
  let onPage = "";
  return {
    /** the kit is here: this is the resonator to go back to from now on */
    came(key: string): void {
      onPage = key;
    },
    /** the kit did not come, and no other resonator has been picked since */
    missing(key: string): void {
      const takeBack = (): void => {
        if (shown.value !== key) return;
        if (onPage) {
          makeActive(onPage);
          shown.value = onPage;
        }
        useToast().showToast(kitMissingText(key, !onPage), "error", 8000);
      };
      if (reloadUnderWay()) {
        makeActive(key);
        ifCalledOff(takeBack);
      } else takeBack();
    },
  };
}
