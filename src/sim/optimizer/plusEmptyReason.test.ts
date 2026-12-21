import { describe, expect, it } from "vitest";
import { OPTIMIZER_EMPTY_REASON_MESSAGES, type OptimizerEmptyReason } from "../../calculator/optimizer";
import messages from "../../i18n/ui/en/optimizer.json";
import { plusEmptyReason } from "./plusEmptyReason";

describe("why a run ended without rows", () => {
  it("every reason has a sentence: Ryan's from his language files, plus's own from plus", () => {
    const his = (messages as { empty: Record<string, string> }).empty;
    for (const reason of Object.keys(OPTIMIZER_EMPTY_REASON_MESSAGES) as OptimizerEmptyReason[]) {
      expect(plusEmptyReason(reason) ?? his[reason], reason).toMatch(/ \w+ /);
    }
  });
});
