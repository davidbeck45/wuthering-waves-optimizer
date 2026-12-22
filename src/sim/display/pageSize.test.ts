import { describe, expect, it } from "vitest";
import { firstRows } from "./pageSize";

const screen = (matches: boolean) => ({ matchMedia: (() => ({ matches })) as unknown as Window["matchMedia"] });

describe("firstRows", () => {
  it("shows fewer rows first on a phone, and the desktop's count where the browser cannot say", () => {
    expect(firstRows(60, 24, screen(true))).toBe(24);
    expect(firstRows(60, 24, screen(false))).toBe(60);
    expect(firstRows(60, 24, {})).toBe(60);
  });
});
