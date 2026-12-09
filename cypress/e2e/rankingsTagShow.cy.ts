// Wuthering Tools+ (batch 22): a filter tag the tier cannot run is settled to the tier's build (controller.ts
// `settleLevelsNow()`), and the "Show" his applyHash() put beside the rows for the old build goes with it. On Riley's
// 87afee7 a link naming Cartethyia at S2R1 opened at S0R1 read "m=CartethyiaR1" in the address and still listed every
// team twice, at S2R1 and at R1: the address and the table disagreed, and a copied link opened another table. Since his
// 1cf521c a chip is bare and his reader turns such a tag into the chip plus a cost chip at S2R1; plus reads an older
// link's level out of the tier's reach as the bare chip first (ownBuildLinks.ts), as production settled it.
describe("wuwa_calc rankings: a settled filter tag leaves no second build behind (Wuthering Tools+)", () => {
  it("a link at a level the tier does not run lists the tier's build once, as its address says", () => {
    cy.visit("/rankings#m=CartethyiaS2R1");
    cy.get(".skittle-root #loading", { timeout: 120000 }).should("have.attr", "hidden");
    cy.location("hash", { timeout: 30000 }).should("match", /(^#|&)m=Cartethyia(&|$)/).and("not.include", "c=");
    cy.get(".skittle-root #teamCount", { timeout: 60000 }).should(($h) => {
      const n = Number(/^(\d+) teams/.exec($h.text())?.[1]);
      const rows = [...$h[0].ownerDocument.querySelectorAll(".skittle-root .tgrid .trow:not(.thead):not(.tghost)")];
      expect(n, "teams in his heading").to.be.greaterThan(3);
      expect(rows.length, "rows drawn").to.equal(n);
      expect(rows.filter((r) => r.textContent!.includes("Cartethyia S2R1")).length, "rows at S2R1").to.equal(0);
      expect(rows.every((r) => r.textContent!.includes("Cartethyia R1")), "every row runs Cartethyia R1").to.equal(true);
    });
  });
});
