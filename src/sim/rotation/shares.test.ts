import { describe, expect, it } from "vitest";
import fixture from "../engine/__fixtures__/runLite.json";
import type { RunLite } from "../engine/rileyRun";
import { shareRest } from "./shares";

const run = fixture as unknown as RunLite;

describe("the cue card's share of team DPS", () => {
  it("lists the Tune Break slot beside the members, so the shares add up to the team's DPS", () => {
    const rest = shareRest(run);
    expect(rest.map((r) => r.name)).toEqual(["Tune Break"]);
    const sum = run.members.reduce((a, m) => a + m.share, 0) + rest.reduce((a, r) => a + r.share, 0);
    expect(sum).toBeCloseTo(1, 3);
    // the members alone fall short by exactly the Tune Break's part (2.88 % on the fixture since Riley's 87afee7, 3.58 %
    // on his f63d70a: the breaks of the rotation the 2:00 cut stopped are gone with it)
    const members = run.members.reduce((a, m) => a + m.share, 0);
    expect(rest[0]!.share).toBeGreaterThan(0.02);
    expect(members).toBeCloseTo(1 - rest[0]!.share, 3);
  });

  it("is empty for a run whose members dealt all of it", () => {
    expect(shareRest({ members: [{ name: "A" }, { name: "B" }] as RunLite["members"], bySlot: { A: 60, B: 40 }, total: 100 })).toEqual([]);
  });
});
