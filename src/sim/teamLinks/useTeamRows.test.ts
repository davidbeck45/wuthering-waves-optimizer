import { expect, it } from "vitest";
import { orderRows } from "./useTeamRows";

it("the team last looked at first, then the strongest, those without a figure last", () => {
  const row = (id: string, dps: number | null, last = false) => ({ id, dps, last });
  expect(orderRows([row("none", null), row("weak", 100), row("strong", 300), row("mine", 50, true)]).map((r) => r.id)).toEqual(["mine", "strong", "weak", "none"]);
});
