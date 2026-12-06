import { describe, expect, it } from "vitest";
import { conflictSignature, isHidden } from "./hidden";

describe("buff-conflict notice: hide until it changes", () => {
  it("gives the same signature for the same conflicts in any order", () => {
    expect(conflictSignature(["b", "a", "b"])).toBe(conflictSignature(["a", "b"]));
  });
  it("stays hidden only while the same conflicts are on screen", () => {
    const sig = conflictSignature(["Sigrika:x", "Brant:y"]);
    expect(isHidden(sig, sig)).toBe(true);
    expect(isHidden(conflictSignature(["Sigrika:x"]), sig)).toBe(false); // one fixed: the notice comes back
    expect(isHidden(conflictSignature(["Sigrika:x", "Brant:y", "Lynae:z"]), sig)).toBe(false); // a new pair
    expect(isHidden(sig, null)).toBe(false);
    expect(isHidden("", "")).toBe(false);
  });
});
