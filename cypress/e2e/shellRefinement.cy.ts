// Wuthering Tools+ batch 31, the shell lane: the inventory's filters start folded and stay as the player leaves them, a
// confirm question opens on Cancel with a name, the search starts with the pages opened last and puts Ask last, and the
// inventory's search box takes a letter before the list follows. Public data only (upstream's Cartethyia fixture).
import { configOptimizer } from "./calculator/data/Cartethyia/data";

const seeded = {
  onBeforeLoad(win: Window) {
    win.localStorage.setItem("character", configOptimizer.data.character);
    win.localStorage.setItem("inventory", configOptimizer.data.inventory);
    win.localStorage.setItem("wtplus:palette:recent", JSON.stringify(["/energy", "/echo-lab"]));
    const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
    settings.config = { ...settings.config, useClassicUi: false };
    win.localStorage.setItem("settings", JSON.stringify(settings));
  },
};
/** the same visit again, with what the page itself has stored */
const again = {
  onBeforeLoad(win: Window) {
    const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
    settings.config = { ...settings.config, useClassicUi: false };
    win.localStorage.setItem("settings", JSON.stringify(settings));
  },
};
const toggle = "[data-test-filter-panel-toggle]";

describe("Shell refinements (batch 31)", () => {
  it("folds the inventory's filters until the player opens them, then remembers that", () => {
    cy.viewport(1440, 900);
    cy.visit("/inventory", seeded);
    cy.get(toggle).first().should("have.attr", "aria-expanded", "false").click();
    cy.get(toggle).first().should("have.attr", "aria-expanded", "true");
    cy.visit("/inventory", again);
    cy.get(toggle).first().should("have.attr", "aria-expanded", "true");
  });

  it("filters the inventory once the typing pauses, and shows the whole list again when the box is cleared", () => {
    cy.viewport(1440, 900);
    cy.visit("/inventory", seeded);
    cy.get("[data-test-echo-select]").its("length").as("all").should("be.greaterThan", 1);
    cy.get("[data-test-inventory-echoes-search]").type("zzzz").should("have.value", "zzzz");
    cy.get("[data-test-echo-select]").should("not.exist");
    cy.get("[data-test-filter-panel-active-count]").should("contain.text", "1");
    cy.get("[data-test-inventory-echoes-search]").clear();
    cy.get<number>("@all").then((n) => cy.get("[data-test-echo-select]").should("have.length", n));
  });

  it("opens a confirm question on Cancel, with a name", () => {
    cy.viewport(1440, 900);
    cy.visit("/settings?section=danger-zone", seeded);
    cy.contains("button", /^\s*Delete/).click();
    cy.focused().should("contain.text", "Cancel");
    cy.focused().closest("dialog").should("have.attr", "aria-labelledby").then((id) => cy.get(`[id="${id}"]`).invoke("text").should("not.be.empty"));
    cy.focused().click();
  });

  it("starts the search with the pages opened last, and Ask Claude comes after what was found", () => {
    cy.viewport(412, 915);
    cy.visit("/today", seeded);
    cy.get("[data-test-today]").should("be.visible");
    cy.window().then((win) => win.document.dispatchEvent(new KeyboardEvent("keydown", { key: "k", code: "KeyK", ctrlKey: true, bubbles: true })));
    cy.get("[data-test-palette-item]").first().should("contain.text", "Energy check");
    cy.get("[data-test-palette-input]").type("tower");
    cy.get("[data-test-palette-item]").first().should("contain.text", "Tower of Adversity");
    cy.get("[data-test-palette-item]").last().should("contain.text", "Ask");
  });
});
