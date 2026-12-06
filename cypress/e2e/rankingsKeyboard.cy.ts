// Wuthering Tools+ (batch 21, 2026-12-06, lane rankings, rankings-01): Riley's team table works from the keyboard.
// His slot headings, "view rotation", the share and the pin were divs a keyboard never reached and a screen reader
// could not name; src/sim/rankings/controller.ts `keyboardPass` makes them buttons and links, Enter and Space click.
import { configOptimizer } from "./calculator/data/Cartethyia/data";

const seed = {
  onBeforeLoad(win: Window) {
    win.localStorage.setItem("character", configOptimizer.data.character);
    win.localStorage.setItem("inventory", configOptimizer.data.inventory);
  },
};
const rows = ".skittle-root #app .tgrid .trow:not(.thead):not(.tghost)";

describe("Riley's team table from the keyboard (rankings-01)", () => {
  beforeEach(() => cy.viewport(1440, 900));

  it("every control in a row is focusable with a name, and the search box is named", () => {
    cy.visit("/rankings#tc=r1m", seed);
    cy.get(`${rows} .gotodetail[data-team]`, { timeout: 180000 }).should("have.length.greaterThan", 5);
    cy.get(`${rows} .gotodetail`).first().should("have.attr", "role", "link").and("have.attr", "tabindex", "0").and("have.attr", "aria-label", "View rotation");
    cy.get(`${rows} .c.pin`).first().should("have.attr", "role", "button").and("have.attr", "aria-label", "Pin this team");
    cy.get(`${rows} .c.baseline[data-team]`).first().should("have.attr", "role", "button").and("have.attr", "aria-label").and("match", /of the top/);
    cy.get(".skittle-root .tgrid .thead .slothead").first().should("have.attr", "role", "button").and("have.attr", "tabindex", "0");
    cy.get(".skittle-root #optionSearch").should("have.attr", "aria-label", "Add resonator or comparison");
  });

  it("Enter on a row's view rotation opens that team's page", () => {
    cy.visit("/rankings#tc=r1m", seed);
    cy.get(`${rows} .gotodetail[data-team]`, { timeout: 180000 }).should("have.length.greaterThan", 5);
    cy.get(`${rows} .gotodetail[data-team]`).first().focus();
    cy.focused().should("have.class", "gotodetail");
    cy.focused().trigger("keydown", { key: "Enter", bubbles: true });
    cy.get(".skittle-root .rtable", { timeout: 120000 }).should("exist");
  });

  it("Space on a slot heading shows that slot's Personal DPR, as a click does", () => {
    cy.visit("/rankings#tc=r1m", seed);
    cy.get(`${rows} .gotodetail[data-team]`, { timeout: 180000 }).should("have.length.greaterThan", 5);
    cy.get(".skittle-root .tgrid .thead .c").then(($before) => {
      const n = $before.length;
      cy.get(".skittle-root .tgrid .thead .slothead").first().focus();
      cy.focused().trigger("keydown", { key: " ", bubbles: true });
      cy.get(".skittle-root .tgrid .thead .c").should("have.length.greaterThan", n);
    });
  });
});
