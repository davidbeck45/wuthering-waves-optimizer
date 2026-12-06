import { describe, expect, it } from "vitest";
import { inventoryBackLink } from "./lastImport";

describe("inventoryBackLink: Echo Lab's ‹ Inventory returns to the list as the player left it", () => {
  it("came from a filtered, paged inventory: that address", () => {
    expect(inventoryBackLink("/inventory?q=crit&set=FreezingFrost&page=3")).toBe("/inventory?q=crit&set=FreezingFrost&page=3");
    expect(inventoryBackLink("/inventory?cost=4#top")).toBe("/inventory?cost=4");
  });
  it("came from a bare inventory, another page or nowhere: the plain /inventory", () => {
    expect(inventoryBackLink("/inventory")).toBe("/inventory");
    expect(inventoryBackLink("/inventory?")).toBe("/inventory");
    expect(inventoryBackLink("/account?focus=Aemeath")).toBe("/inventory");
    expect(inventoryBackLink("/inventory-extra?q=x")).toBe("/inventory");
    expect(inventoryBackLink("https://example.com/inventory?q=x")).toBe("/inventory");
    expect(inventoryBackLink(null)).toBe("/inventory");
    expect(inventoryBackLink(undefined)).toBe("/inventory");
    expect(inventoryBackLink(42)).toBe("/inventory");
  });
});
