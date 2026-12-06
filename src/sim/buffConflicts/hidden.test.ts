import { describe, expect, it } from "vitest";
import { conflictSignature, hiddenSoFar, isHidden } from "./hidden";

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
  it("holds while the builds are still being measured: every pair so far is one that was hidden", () => {
    const sig = conflictSignature(["Sigrika:x", "Sigrika:y"]);
    expect(hiddenSoFar(["Sigrika:x"], sig)).toBe(true); // the second build is not measured yet: no flash on reload
    expect(hiddenSoFar(["Sigrika:x", "Sigrika:y"], sig)).toBe(true);
    expect(hiddenSoFar(["Sigrika:x", "Brant:y"], sig)).toBe(false); // a new pair shows at once
    expect(hiddenSoFar([], sig)).toBe(false);
    expect(hiddenSoFar(["Sigrika:x"], null)).toBe(false);
  });
});
