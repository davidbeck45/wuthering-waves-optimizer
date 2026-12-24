// What an undo of the teams that keep up by themselves came to, in one sentence each.
import { plural } from "../syncNotice/syncState";
import type { UndoAnswer } from "./follow";

const WHY: Record<Exclude<UndoAnswer, "undone">, string> = {
  gone: "is not in this browser any more",
  edited: "was changed since, so it stays as it is",
  full: "stays as it is: this browser's storage is full",
};

/** `title`: the team as teamTitle.ts names it. */
export function undoText(done: ReadonlyArray<{ title: string; answer: UndoAnswer }>): string {
  const back = done.filter((d) => d.answer === "undone").length;
  const left = done.filter((d) => d.answer !== "undone").map((d) => `${d.title} ${WHY[d.answer as Exclude<UndoAnswer, "undone">]}.`);
  return [back ? `${plural(back, "team")} put back. ${back === 1 ? "It stays" : "They stay"} so until you sync by hand.` : "", ...left].filter(Boolean).join(" ");
}
