// Wuthering Tools+ — one place a page says something to a screen reader (src/sim/README.md, "The shared page
// pieces"). Two regions that are on the page from the start (a screen reader only reads a change to a region it
// already knows): a polite one for "saved", "copied", a page's name after a move, a result that arrived late, and an
// assertive one for a failure. Nothing here is visible. A long compute keeps using display/WorkStatus.vue, which
// says its start and its end; this is for the one-off line.
//
//   announce("Backup saved");
//   announce("The file could not be read", true);

const POLITE_ID = "wt-announce-polite";
const URGENT_ID = "wt-announce-urgent";
const HIDDEN = "position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0";

function region(doc: Document, id: string, role: "status" | "alert"): HTMLElement {
  let el = doc.getElementById(id);
  if (!el) {
    el = doc.createElement("div");
    el.id = id;
    el.setAttribute("role", role);
    el.setAttribute("aria-live", role === "alert" ? "assertive" : "polite");
    el.setAttribute("aria-atomic", "true");
    el.setAttribute("style", HIDDEN);
    doc.body.appendChild(el);
  }
  return el;
}

/** Put the two regions on the page. PlusShell calls it once when the app mounts; calling it again changes nothing. */
export function installAnnouncer(doc: Document | undefined = typeof document === "undefined" ? undefined : document): void {
  if (!doc?.body) return;
  region(doc, POLITE_ID, "status");
  region(doc, URGENT_ID, "alert");
}

const pending = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();

/** Say `text` once. `urgent` interrupts (a failure); the default waits for the reader to finish. The same words twice
 *  in a row are read twice: the region is emptied first, and the words arrive a moment later. */
export function announce(text: string, urgent = false, doc: Document | undefined = typeof document === "undefined" ? undefined : document): void {
  const words = text.trim();
  if (!doc?.body || !words) return;
  const el = region(doc, urgent ? URGENT_ID : POLITE_ID, urgent ? "alert" : "status");
  const waiting = pending.get(el);
  if (waiting) clearTimeout(waiting);
  el.textContent = "";
  pending.set(
    el,
    setTimeout(() => {
      pending.delete(el);
      el.textContent = words;
    }, 50),
  );
}
