import { describe, expect, it } from "vitest";
import { ownRotations } from "./ownRotations";

describe("ownRotations", () => {
  const saved = [{ id: "team" }, { id: "solo" }];

  it("waits while the list is still the character's before, or empty", () => {
    expect(ownRotations([], saved)).toBe(false);
    expect(ownRotations([{ id: "another character's" }], saved)).toBe(false);
  });

  it("goes on once their own have come, also after one was added or removed", () => {
    expect(ownRotations(saved, saved)).toBe(true);
    expect(ownRotations([...saved, { id: "just deleted" }], saved)).toBe(true);
    expect(ownRotations([{ id: "solo" }], [{ id: "solo" }, { id: "just added" }])).toBe(true);
  });

  it("does not wait for a character without a saved rotation", () => {
    expect(ownRotations([], [])).toBe(true);
    expect(ownRotations([{ id: "team" }], undefined)).toBe(true);
  });
});
