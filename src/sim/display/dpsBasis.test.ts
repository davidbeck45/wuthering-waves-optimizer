import { describe, expect, it } from "vitest";
import { withDpsBasis } from "./dpsBasis";

describe("the Teams header's DPS basis", () => {
  it("adds one bracket, or joins the one that is there", () => {
    expect(withDpsBasis("284,548 DPS", "avg")).toBe("284,548 DPS (avg)");
    expect(withDpsBasis("86,309 DPS (frame data)", "avg")).toBe("86,309 DPS (frame data, avg)");
    expect(withDpsBasis("86.309 DPS (Frame-Daten)", "Ø")).toBe("86.309 DPS (Frame-Daten, Ø)");
    expect(withDpsBasis("86,309 DPS（フレームデータ）", "期待値")).toBe("86,309 DPS（フレームデータ、期待値）");
  });
});
