// @vitest-environment node
// Since Riley's 87afee7 his fight is 4 rotations (the opener and loops 1 to 3, ending on the last one's handoff), not 2
// minutes: nothing a player or the assistant reads about the Tower's extrapolation may still say "2 minute run".
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const SAID = [
  "./ToaView.vue",
  "./ToaFloorCard.vue",
  "./toaCli.ts",
  "../ai/tools/endgame.ts",
  "../ai/explain/explainPayloads.ts",
];

describe("the Tower's words for where Riley's run ends", () => {
  it("say the opener and 3 loops, never a 2 minute run", () => {
    for (const f of SAID) {
      const src = readFileSync(new URL(f, import.meta.url), "utf8");
      expect(src, f).not.toMatch(/2[ -]minute run|run's 2 minutes/);
      expect(src, f).toMatch(/opener (and|\+) 3 loops/);
    }
  });
});
