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

  it("a team's page: every tab is 44 px tall and the page does not scroll sideways", () => {
    cy.visit("/rankings#tc=r1m", seed);
    cy.get("[data-test-rankings-card]", { timeout: 180000 }).should("have.length.greaterThan", 3);
    cy.get("[data-test-rankings-card]").first().click();
    cy.get(".skittle-root .rtab", { timeout: 120000 }).should("have.length.greaterThan", 3);
    cy.get(".skittle-root .rtab:visible").each(($t) => expect(box($t).height, $t.text()).to.be.at.least(44));
    cy.document().should((doc) => expect(doc.documentElement.scrollWidth).to.be.at.most(412));
    // batch 36: the bar every team page has, under Back's line; Import shares that line. The way to Build my team was a
    // wrench without a word, on a line of its own at 360 px
    for (const width of [412, 360]) {
      cy.viewport(width, 780);
      cy.document().then((doc) => (doc.documentElement.style.fontSize = "130%"));
      cy.get("#topbar [data-test-team-place='gear']").should("be.visible").and("have.text", "Gear");
      cy.get("#topbar [data-test-team-tools]").should(($bar) => {
        const back = $bar[0]!.ownerDocument.querySelector("#backLink")!.getBoundingClientRect();
        const add = $bar[0]!.ownerDocument.querySelector("[data-test-rankings-import-team]")!.getBoundingClientRect();
        for (const place of [...$bar[0]!.querySelectorAll<HTMLElement>(".plus-seg__item")]) expect(place.getBoundingClientRect().height, `${place.textContent}: a finger's height`).to.be.at.least(44);
        expect(Math.abs(add.top + add.height / 2 - (back.top + back.height / 2)), `${width}: Import on Back's line`).to.be.lessThan(6);
        expect(box($bar).top, `${width}: the bar under that line`).to.be.at.least(add.bottom - 1);
      });
      cy.document().should((doc) => expect(doc.documentElement.scrollWidth).to.be.at.most(width));
    }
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
