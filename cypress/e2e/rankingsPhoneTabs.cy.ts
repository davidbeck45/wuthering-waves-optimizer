// Wuthering Tools+ (batch 22, 2026-12-06): a team page's tabs on a phone. Since Riley's 87afee7 his tabs are a 25 px pill
// with a sliding knob laid over it (`.rtabs > .knob`), and plus's phone rule gives each tab 44 px for a finger
// (skittle-theme.css): the tabs hung out of the pill, the knob sat above and left of the chosen tab, and the four tabs
// ("Contribution" the widest then, "Substat Value" since his d8369cf) ran past a 412 px screen. The knob covers the chosen tab and the row fits the screen.
for (const width of [412, 360]) {
  describe(`Team rankings: a team page's tabs at ${width} px`, () => {
    it("the knob covers the chosen tab and every tab is on the screen", () => {
      cy.viewport(width, 915);
      cy.visit("/rankings#tc=s6r5");
      cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
      cy.get("[data-test-rankings-card]", { timeout: 60000 }).first().click();
      cy.get(".skittle-root.wt-detail", { timeout: 30000 }).should("exist");
      cy.get(".skittle-root .rtabs:visible", { timeout: 30000 }).first().should(($tabs) => {
        const win = $tabs[0]!.ownerDocument.defaultView!;
        const strip = $tabs[0]!.getBoundingClientRect();
        const on = $tabs[0]!.querySelector("button.on")!.getBoundingClientRect();
        const knob = $tabs[0]!.querySelector(".knob")!.getBoundingClientRect();
        expect(on.height, "a finger's tab").to.be.at.least(44);
        expect(Math.abs(knob.top - on.top), "knob top on the chosen tab").to.be.below(2);
        expect(Math.abs(knob.height - on.height), "knob as tall as the tab").to.be.below(2);
        expect(Math.abs(knob.left - on.left), "knob left on the chosen tab").to.be.below(2);
        expect(on.bottom, "the tab inside its pill").to.be.at.most(strip.bottom);
        expect(strip.right, "the row on the screen").to.be.at.most(win.document.documentElement.clientWidth);
        for (const b of $tabs[0]!.querySelectorAll("button")) expect(b.scrollWidth, `${b.textContent} fits its tab`).to.be.at.most(b.clientWidth);
      });
    });
  });
}
