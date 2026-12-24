// Wuthering Tools+ (batch 36): Team rankings left while it still works the teams out. The last draw came while the page was
// away, where every box measures 0 px: his scroll window drew the last forty teams alone, the best ones missing and
// nothing said, and the table was folded as on a tablet (rankings/controller.ts `route`, `runPasses`)
import { configOptimizer } from "./calculator/data/Cartethyia/data";

describe("Team rankings left early", () => {
  for (const [w, h] of [[1440, 900], [412, 915]] as const) {
    it(`comes back with the whole list from the top, at ${w} px`, () => {
      const phone = w < 768;
      cy.viewport(w, h);
      cy.visit("/rankings#tc=mine", {
        onBeforeLoad(win: Window) {
          win.localStorage.setItem("character", configOptimizer.data.character);
          win.localStorage.setItem("inventory", configOptimizer.data.inventory);
        },
      });
      // his table is up, still empty: the teams are being solved
      cy.get(".skittle-root .tgrid", { timeout: 120000 }).should("exist");
      cy.window().then((win) => {
        const app = [...win.document.querySelectorAll("*")].map((e) => (e as unknown as { __vue_app__?: { config: { globalProperties: { $router: { push(to: string): void } } } } }).__vue_app__).find(Boolean)!;
        app.config.globalProperties.$router.push("/legal");
      });
      cy.location("pathname").should("eq", "/legal");
      // the pass ends under the other page: his solves are written then
      cy.window({ timeout: 180000 }).should((win) => expect(win.localStorage.getItem("wuwa.solves.v1") ?? "", "solved").to.include("|mine."));
      cy.wait(1500); // and the last draw after it
      cy.go("back");
      cy.get(".skittle-root:not(.wt-sofar)", { timeout: 120000 }).should("exist");
      if (phone) {
        cy.get("[data-test-rankings-card]", { timeout: 180000 }).should("have.length.greaterThan", 10);
        cy.get("[data-test-rankings-card]").first().should("contain.text", "100");
        return;
      }
      cy.get(".skittle-root .tgrid .trow[data-team]", { timeout: 180000 }).should("have.length.greaterThan", 10);
      cy.get(".skittle-root .tgrid .trow[data-team] .baseline").first().should("have.text", "100.0%");
      cy.get(".skittle-root").should("not.have.class", "wt-short-way");
      cy.get("#teamCount").should(($c) => {
        const n = parseInt($c.text().replace(/,/g, ""));
        const $g = $c.closest("main").find(".tgrid");
        // every team listed is drawn, or stands in the room his scroll window keeps under the drawn ones
        const drawn = $g.find(".trow[data-team]").length, room = [...$g.find(".vspace")].reduce((a, v) => a + v.getBoundingClientRect().height, 0);
        expect(drawn + room / 20, `${drawn} drawn, ${room} px kept, of ${n}`).to.be.at.least(n * 0.98);
      });
    });
  }
});
