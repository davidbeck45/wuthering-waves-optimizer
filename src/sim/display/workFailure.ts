// Wuthering Tools+ — what a page says when its work could not be done (batch 31, states-10). Four pages printed the
// raw message of a worker ("The rankings engine worker failed: boom. Scores fall back to Energy Regen = 0 until it
// runs"). A player needs what failed, in the page's own words, and what to do; the raw message waits behind "Details"
// (ui/WorkFailed.vue draws all of it).

export interface WorkFailure {
  /** "The energy check could not run." */
  title: string;
  /** the one thing to do */
  text: string;
  /** the button: again in this page, or a reload when this page cannot run it any more */
  action: "again" | "reload";
  /** the raw message, "" when there is none */
  details: string;
}

const rawMessage = (error: unknown): string => {
  if (typeof error === "string") return error.trim();
  const m = (error as { message?: unknown } | null | undefined)?.message;
  return typeof m === "string" ? m.trim() : "";
};

/** A worker or a page file that never arrived: this tab is older than the site, or the network dropped it. */
const NOT_LOADED = /older than the site|dynamically imported module|importing a module script|unable to preload|failed to load|would not load/i;

/** `what` begins the sentence: "The energy check", "The plan", "Your teams". `plural` for "Your teams". */
export function workFailure(what: string, error: unknown, opts: { online?: boolean } = {}): WorkFailure {
  const online = opts.online ?? (typeof navigator === "undefined" || navigator.onLine !== false);
  const details = rawMessage(error);
  const title = `${what} could not run.`;
  if (!online) return { title, text: "You are offline. Connect, then try again.", action: "again", details };
  if (NOT_LOADED.test(details)) return { title, text: "Part of the site did not arrive, or this tab is older than the site. Reload the page.", action: "reload", details };
  return { title, text: "Try again. If it keeps failing, reload the page.", action: "again", details };
}
