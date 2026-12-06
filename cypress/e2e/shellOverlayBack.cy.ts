// Wuthering Tools+ (batch 21, shell-01): Back closes the command palette, the Tools+ menu and Ryan's More dropdown in
// the bottom bar, and stays on the page (src/sim/shell/overlayBack.ts). Before, Back left the page and the overlay
// stayed open over the previous one. v3 UI at the S26's 412 px and 130 % text. The second page is reached in the app
// (a router push), so Back is a router move the guard can stop.

function v3() {
  return {
    onBeforeLoad(win: Window) {
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false };
      win.localStorage.setItem("settings", JSON.stringify(settings));
    },
    onLoad(win: Window) {
      const style = win.document.createElement("style");
      style.textContent = "html { font-size: 130% !important; }";
      win.document.head.appendChild(style);
    },
  };
}

/** /today, then /account through the Tools+ menu: Back from /account is a move inside the app */
function toAccount(): void {
  cy.visit("/today", v3());
  cy.get("[data-test-nav-rankings]:visible", { timeout: 60000 }).click();
  cy.get('[data-test-nav-plus-page="/account"]:visible').click();
  cy.location("pathname").should("eq", "/account");
  cy.get("details.plus-nav[open]").should("not.exist");
}

describe("Back closes the chrome's overlays on a phone", () => {
  beforeEach(() => cy.viewport(412, 915));

  it("closes the Tools+ menu and stays on the page", () => {
    toAccount();
    cy.get("[data-test-nav-rankings]:visible").click();
    cy.get("details.plus-nav[open]").should("exist");
    cy.go("back");
    cy.get("details.plus-nav[open]").should("not.exist");
    cy.location("pathname").should("eq", "/account");
    // a second Back is the page's own
    cy.go("back");
    cy.location("pathname", { timeout: 30000 }).should("eq", "/today");
  });

  it("closes the search palette and stays on the page", () => {
    toAccount();
    cy.get("[data-test-nav-rankings]:visible").click();
    cy.get("[data-test-nav-plus-search]:visible").click();
    cy.get("[data-test-palette]", { timeout: 30000 }).should("have.attr", "open");
    cy.go("back");
    cy.get("[data-test-palette]").should("not.exist");
    cy.location("pathname").should("eq", "/account");
  });

  it("closes the bottom bar's More and stays on the page", () => {
    toAccount();
    cy.get("[data-test-nav-bottom-more]:visible").focus();
    cy.get("[data-test-nav-bottom-bar] .dropdown-content").should("be.visible");
    cy.go("back");
    // the dropdown first: the address reads /account until the router has moved, so asserting it first proves nothing
    cy.get("[data-test-nav-bottom-bar] .dropdown-content").should("not.be.visible");
    cy.get("[data-test-account]", { timeout: 30000 }).should("exist");
    cy.location("pathname").should("eq", "/account");
  });
});

describe("the palette's keyboard cycle", () => {
  it("leaves the backdrop out of Tab (a11y-17)", () => {
    cy.viewport(1440, 900);
    cy.visit("/today", v3());
    cy.get("#wt-announce-polite", { timeout: 60000 }).should("exist");
    cy.window().then((win) => win.dispatchEvent(new win.KeyboardEvent("keydown", { key: "k", ctrlKey: true, bubbles: true })));
    cy.get("[data-test-palette]", { timeout: 30000 }).should("have.attr", "open");
    cy.get("[data-test-palette-backdrop]").should("have.attr", "tabindex", "-1").and("have.attr", "aria-hidden", "true");
  });
});
