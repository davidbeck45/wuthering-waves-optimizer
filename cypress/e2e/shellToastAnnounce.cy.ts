// Wuthering Tools+ (batch 21, shell-04): a toast is read out. Its words reach the shell's polite live region
// (src/sim/shell/toastAnnouncer.ts → a11y/announcer.ts). The toast here is the palette's team-aware buffs switch,
// pressed twice so the setting ends where it began.
const openPalette = (): void => {
  cy.window().then((win) => win.dispatchEvent(new win.KeyboardEvent("keydown", { key: "k", ctrlKey: true, bubbles: true })));
};

describe("toasts reach the screen reader", () => {
  it("puts a toast's words in the polite live region", () => {
    cy.viewport(1440, 900);
    cy.visit("/today");
    cy.get("#wt-announce-polite", { timeout: 60000 }).should("have.attr", "role", "status");
    openPalette();
    cy.get("[data-test-palette]", { timeout: 30000 }).should("have.attr", "open");
    cy.get("[data-test-palette-input]").type("team-aware buffs");
    cy.get('[data-test-palette-item="command:team-buffs"]').click();
    cy.get(".toast").should("contain.text", "Team-aware buffs are");
    cy.get("#wt-announce-polite").should("contain.text", "Team-aware buffs are");
    // and back
    openPalette();
    cy.get("[data-test-palette-input]").type("team-aware buffs");
    cy.get('[data-test-palette-item="command:team-buffs"]').click();
  });
});
