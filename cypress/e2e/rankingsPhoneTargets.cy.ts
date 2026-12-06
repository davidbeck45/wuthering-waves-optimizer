// Wuthering Tools+ (batch 21, 2026-12-06, lane rankings, rankings-05): Riley's controls on a phone were 13 to 23 px tall.
// src/sim/skittle-theme.css gives a finger 44 px rows and 24 px boxes under 640 px.
import { configOptimizer } from "./calculator/data/Cartethyia/data";

const seed = {
  onBeforeLoad(win: Window) {
    win.localStorage.setItem("character", configOptimizer.data.character);
    win.localStorage.setItem("inventory", configOptimizer.data.inventory);
    const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
    settings.config = { ...settings.config, useClassicUi: false };
    win.localStorage.setItem("settings", JSON.stringify(settings));
  },
};
const box = ($el: JQuery<HTMLElement>) => $el[0]!.getBoundingClientRect();

describe("Riley's controls on a phone (rankings-05)", () => {
  beforeEach(() => cy.viewport(412, 915));

  it("Tier list: Matrix Buffs' box is 24 px, the Team Cost select 44 px tall", () => {
    cy.visit("/tier-list", seed);
    cy.get(".wt-riley-pages #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".wt-riley-pages #matrixToggle").should(($el) => expect(box($el).height).to.be.at.least(24));
    cy.get(".wt-riley-pages select.tcselect").should(($el) => expect(box($el).height).to.be.at.least(44));
  });

  it("a team's page: every tab is 44 px tall and the page does not scroll sideways", () => {
    cy.visit("/rankings#tc=r1m", seed);
    cy.get("[data-test-rankings-card]", { timeout: 180000 }).should("have.length.greaterThan", 3);
    cy.get("[data-test-rankings-card]").first().click();
    cy.get(".skittle-root .rtab", { timeout: 120000 }).should("have.length.greaterThan", 3);
    cy.get(".skittle-root .rtab:visible").each(($t) => expect(box($t).height, $t.text()).to.be.at.least(44));
    cy.document().should((doc) => expect(doc.documentElement.scrollWidth).to.be.at.most(412));
  });
});

describe("The phone list's head (rankings-06)", () => {
  it("at 360 px and 130 % text the count is whole, and the unit line says what the % chip is", () => {
    cy.viewport(360, 780);
    cy.visit("/rankings#tc=r1m", {
      ...seed,
      onLoad(win: Window) {
        const style = win.document.createElement("style");
        style.textContent = "html { font-size: 130% !important; }";
        win.document.head.appendChild(style);
      },
    });
    cy.get("[data-test-rankings-card]", { timeout: 180000 }).should("have.length.greaterThan", 3);
    cy.get("[data-test-rankings-cards-count]").should(($c) => {
      const p = $c[0]!.parentElement!;
      expect(p.scrollWidth, "the count's row is not cut").to.be.at.most(p.clientWidth);
      expect($c[0]!.getBoundingClientRect().right).to.be.at.most(p.getBoundingClientRect().right + 0.5);
    });
    cy.get("[data-test-rankings-cards-unit]").should("contain.text", "% of the top team");
  });
});
