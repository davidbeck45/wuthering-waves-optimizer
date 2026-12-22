// Wuthering Tools+ — what /matrix and /endgame say (batch 31 audit, states-09 and states-10): a failure through the one
// kit piece, never the worker's raw message; and that resonators everyone gets are counted, set up or not. Read from
// the templates: both pages need a worker and a season to mount.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const template = (path: string): string => readFileSync(new URL(path, import.meta.url), "utf8").split("<script setup")[0]!;

describe.each([
  ["/matrix", "../matrix/MatrixView.vue"],
  ["/endgame", "./ToaView.vue"],
])("%s", (_, path) => {
  const page = template(path);
  it("says a failure through WorkFailed, with no raw message in the sentence", () => {
    expect(page).toMatch(/<WorkFailed v-if="error"/);
    expect(page).not.toMatch(/\{\{ error \}\}/);
  });
  it("says that resonators everyone gets are counted", () => {
    expect(page).toMatch(/[Rr]esonators everyone gets/);
  });
  it("tells the player they can leave while it works", () => {
    expect(readFileSync(new URL(path, import.meta.url), "utf8")).toMatch(/You can leave this page/);
  });
});
