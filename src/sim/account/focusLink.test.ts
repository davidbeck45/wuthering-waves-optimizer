// A link to a resonator who is not in the account (states-13): it opened nothing and said nothing.
import { describe, expect, it } from "vitest";
import { focusTarget } from "./focusLink";

describe("/account?focus=", () => {
  it("opens a resonator of the account, and says so about one who is not in it", () => {
    expect(focusTarget("Chisa", ["Chisa", "Suisui"])).toEqual({ open: "Chisa", note: "" });
    expect(focusTarget("Cartethyia", ["Chisa"])).toEqual({ open: null, note: "Cartethyia is not in this browser's account." });
    expect(focusTarget("nobody-at-all", ["Chisa"]).open).toBeNull();
    expect(focusTarget("nobody-at-all", ["Chisa"]).note).toMatch(/is not in this browser's account\.$/);
  });
  it("takes the name in small letters, as /kit/aemeath spells it", () => {
    expect(focusTarget("aemeath", ["Chisa", "Aemeath"])).toEqual({ open: "Aemeath", note: "" });
  });
  it("takes a Rover's other form, as a bookmark or someone else's link may name it", () => {
    expect(focusTarget("RoverAeroFemale", ["Chisa", "RoverAeroMale"])).toEqual({ open: "RoverAeroMale", note: "" });
    expect(focusTarget("RoverAeroFemale", ["RoverHavocMale"])).toEqual({ open: null, note: "Aero Rover is not in this browser's account." });
  });
  it("does nothing without the link, or before the account is read", () => {
    expect(focusTarget(undefined, ["Chisa"])).toEqual({ open: null, note: "" });
    expect(focusTarget(["Chisa"], ["Chisa"])).toEqual({ open: null, note: "" });
    expect(focusTarget("Chisa", [])).toEqual({ open: null, note: "" });
  });
});
