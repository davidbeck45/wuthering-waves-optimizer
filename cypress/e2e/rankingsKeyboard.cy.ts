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

  // batch 21 second check: his click re-draws the table and his render puts the caret in the search box, so the
  // keyboard lost its place (the next Tab started over from his aside); and a pinned row's pin was still named "Pin"
  it("Space on a pin keeps focus on that row's pin, now named Unpin; Enter on a slot heading keeps focus on it", () => {
    cy.visit("/rankings#tc=r1m", seed);
    cy.get(`${rows} .gotodetail[data-team]`, { timeout: 180000 }).should("have.length.greaterThan", 5);
    cy.get(`${rows}[data-team]`).eq(1).invoke("attr", "data-team").then((team) => {
      cy.get(`.skittle-root .tgrid .trow[data-team="${team}"] .c.pin`).focus();
      // a real key press goes to the focused element; cy.trigger would aim at the pin's icon under its centre
      cy.focused().then(($el) => {
        $el[0]!.dispatchEvent(new ($el[0]!.ownerDocument.defaultView as Window & typeof globalThis).KeyboardEvent("keydown", { key: " ", bubbles: true }));
      });
      cy.get(`.skittle-root .tgrid .trow[data-team="${team}"] .c.pin.on`).should("exist");
      cy.focused().should("have.class", "pin").and("have.attr", "aria-label", "Unpin this team");
      cy.focused().closest(".trow").should("have.attr", "data-team", team);
    });
    cy.get(".skittle-root .tgrid .thead .slothead[data-slot=1]").then(($h) => {
      const wasOpen = $h.hasClass("open");
      cy.get(".skittle-root .tgrid .thead .slothead[data-slot=1]").focus();
      cy.focused().trigger("keydown", { key: "Enter", bubbles: true });
      cy.get(".skittle-root .tgrid .thead .slothead[data-slot=1]").should(wasOpen ? "not.have.class" : "have.class", "open");
      cy.focused().should("have.class", "slothead").and("have.attr", "data-slot", "1");
    });
  });
});
