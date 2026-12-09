// Wuthering Tools+: a /rankings saved view written before Riley's level-suffixed resonator filters (2026-11-23,
// src/sim/rankings/savedViews.ts). Production saved `r=Cartethyia`; his page now reads that as her at S0 and the
// controller settles it to the tier's level (`r=CartethyiaS6` at S6R5).
describe("wuwa_calc rankings: a view saved before level filters", () => {
  it("opens its teams and still names itself in the Views menu, so it can be forgotten", () => {
    cy.visit("/rankings", {
      onBeforeLoad(win) {
        win.localStorage.setItem("wtplus:rankings:views", JSON.stringify([{ name: "Carte before", hash: "#tc=s6r5&r=Cartethyia" }]));
      },
    });
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get("[data-test-rankings-views]").click();
    cy.get('[data-test-rankings-view="Carte before"]').click();
    // since Riley's 87afee7 roles the view is rewritten once in storage (roleLinks.ts): their main DPS role, m=
    cy.window().then((win) => expect(JSON.parse(win.localStorage.getItem("wtplus:rankings:views") ?? "[]")[0].hash).to.eq("#m=Cartethyia&tc=s6r5"));
    // the chip is bare since Riley's 1cf521c; her S6 is the table's, below
    cy.location("hash", { timeout: 60000 }).should("include", "tc=s6r5").and("match", /(^#|&)m=Cartethyia(&|$)/);
    // her S6 teams on his S6R5 tier (read as S0 the view would list none): rows, each with her at S6, not a pinned count
    cy.get(".skittle-root .tgrid .trow:not(.thead):not(.tghost)", { timeout: 180000 }).should(($rows) => {
      expect($rows.length, "her teams at S6R5").to.be.greaterThan(0);
      for (const r of [...$rows]) expect(r.textContent ?? "").to.contain("Cartethyia S6");
    });
    cy.get("[data-test-rankings-views-current]").should("have.text", "Carte before");
    cy.get("[data-test-rankings-views]").click();
    cy.get("[data-test-rankings-view-forget]").click();
    cy.get("[data-test-rankings-view]").should("not.exist");
  });

  // production's page rewrote every address to builds at load (`#tc=s6r5&r=Cartethyia` → `#r=CartethyiaS6R5&tc=s6r5`), and a
  // view saved there stores that address: read as his 87afee7 sub filter, a build no team fields as a sub was dropped and
  // the view listed every team
  it("opens a view production saved with a build at its main DPS teams", () => {
    cy.visit("/rankings", {
      onBeforeLoad(win) {
        win.localStorage.setItem("wtplus:rankings:views", JSON.stringify([{ name: "Carte built", hash: "#r=CartethyiaS6R5&tc=s6r5" }]));
      },
    });
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.window().its("localStorage").invoke("getItem", "wtplus:rankings:views").should("include", "#m=CartethyiaS6R5&tc=s6r5");
    // the list as production saved it is kept once, so a wrong rewrite can be undone
    cy.window().its("localStorage").invoke("getItem", "wtplus:rankings:views:beforeRoles").should("include", "#r=CartethyiaS6R5&tc=s6r5");
    cy.get("[data-test-rankings-views]").click();
    cy.get('[data-test-rankings-view="Carte built"]').click();
    // the tier's own build, read as the bare chip (ownBuildLinks.ts), and the menu still names the view (savedViews.ts)
    cy.location("hash", { timeout: 60000 }).should("match", /(^#|&)m=Cartethyia(&|$)/).and("not.match", /(^#|&)c=/);
    cy.get("[data-test-rankings-views-current]").should("have.text", "Carte built");
    cy.get(".skittle-root .tgrid .trow:not(.thead):not(.tghost)", { timeout: 180000 }).should(($rows) => {
      expect($rows.length, "Cartethyia's teams at S6R5").to.be.greaterThan(0);
      for (const r of [...$rows]) expect(r.textContent ?? "").to.contain("Cartethyia S6R5");
    });
  });
});
