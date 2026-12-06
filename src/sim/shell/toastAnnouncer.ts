// Wuthering Tools+ — toasts are read out (batch 21, shell-04 / a11y-03). Ryan's ToastContainer renders a toast as a
// plain div: a screen reader never heard "Saved", "Copied" or an error. Every new toast's words go through the shell's
// two live regions (a11y/announcer.ts): an error interrupts, the rest wait their turn. Toasts that arrive together are
// said as one line (the region holds one line: the second would replace the first before it was read). No edit to
// Ryan's toast files.
import { watch, type Ref } from "vue";
import type { ToastItem } from "../../composables/useToast";
import { announce } from "../a11y/announcer";

type Say = (text: string, urgent?: boolean) => void;

/** One line from the toasts that arrived together: each ends in its own full stop. */
export function joinToasts(messages: string[]): string {
  return messages
    .map((m) => m.trim())
    .filter(Boolean)
    .map((m) => (/[.!?…]$/.test(m) ? m : `${m}.`))
    .join(" ");
}

/** Watch the toast list and say each toast once, when it appears. Returns the stop. */
export function installToastAnnouncer(toasts: Ref<ToastItem[]>, say: Say = announce): () => void {
  // ids only grow (useToast's nextId): anything at or below the highest seen was already said, also after a dismiss
  let seen = toasts.value.reduce((max, t) => Math.max(max, t.id), -1);
  return watch(
    () => toasts.value.map((t) => t.id),
    () => {
      const fresh = toasts.value.filter((t) => t.id > seen);
      if (!fresh.length) return;
      seen = Math.max(seen, ...fresh.map((t) => t.id));
      const errors = fresh.filter((t) => t.variant === "error").map((t) => t.message);
      const rest = fresh.filter((t) => t.variant !== "error").map((t) => t.message);
      if (errors.length) say(joinToasts(errors), true);
      if (rest.length) say(joinToasts(rest));
    },
  );
}
