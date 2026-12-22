// Wuthering Tools+ — a page's own localStorage entry, kept in step with the other tabs (batch 31, states-02).
//
// Echo plan's ticks, the Tower's clears, the saved views of Team rankings and the Matrix plan's pins are each read
// once when their page opens and written whole on every change. With two tabs open, the second one to write put back
// everything the first had added since: measured on all four, and nothing was said. A page that calls this hears of
// every write from another tab and takes the stored value before it writes again:
//
//   followStorage(KEY, (raw) => { ticks.value = parseTicks(raw); });
//
// - Another tab's write arrives as a `storage` event (the tab that wrote never gets its own).
// - A phone freezes a tab in the background and may drop its events: what was stored when the tab was hidden is
//   compared with what is stored when it comes back.
// - Taking a value runs the page's own watcher, and that must NOT write it again: with two changes on their way at once
//   the older one, written back, overtakes the newer one, and two tabs then answer each other for ever (Convene's
//   preferences, measured: some 1,500 writes a second, and the figure just typed fell back). Keep the text last written
//   or taken and write only what differs from it (useMatrix.ts, useToa.ts, useConvene.ts), or merge (echoPlan).
//
// Inside a component or an effect scope the listeners go with it; elsewhere call what it returns.
import { getCurrentScope, onScopeDispose } from "vue";

interface FollowHost {
  localStorage: Pick<Storage, "getItem">;
  document: Pick<Document, "visibilityState" | "addEventListener" | "removeEventListener">;
  addEventListener: Window["addEventListener"];
  removeEventListener: Window["removeEventListener"];
}

const readRaw = (host: FollowHost, key: string): string | null => {
  try {
    return host.localStorage.getItem(key);
  } catch {
    return null;
  }
};

/** Calls `onChange` with the entry's new text (null: it was removed) after another tab changed it. Returns the stop. */
export function followStorage(key: string, onChange: (raw: string | null) => void, host: FollowHost = window): () => void {
  let whenHidden: string | null | undefined;
  const onStorage = (event: StorageEvent): void => {
    // a null key is another tab's clear()
    if (event.key !== null && event.key !== key) return;
    if (event.key === key && event.newValue === event.oldValue) return;
    const raw = event.key === null ? null : event.newValue;
    if (whenHidden !== undefined) whenHidden = raw;
    onChange(raw);
  };
  const onVisibility = (): void => {
    if (host.document.visibilityState === "hidden") {
      whenHidden = readRaw(host, key);
      return;
    }
    if (whenHidden === undefined) return;
    const raw = readRaw(host, key);
    const before = whenHidden;
    whenHidden = undefined;
    if (raw !== before) onChange(raw);
  };
  host.addEventListener("storage", onStorage);
  host.document.addEventListener("visibilitychange", onVisibility);
  const stop = (): void => {
    host.removeEventListener("storage", onStorage);
    host.document.removeEventListener("visibilitychange", onVisibility);
  };
  if (getCurrentScope()) onScopeDispose(stop);
  return stop;
}
