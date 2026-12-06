// Wuthering Tools+ (batch 21, shell-07): after a move to another page, focus is on that page's heading and the polite
// live region says its name (src/sim/shell/routeFocus.ts). Desktop, v3 UI; the move is made inside the app (the
// Tools+ rail menu), so it is a router move and not a first page.
function v3() {
  return {
    onBeforeLoad(win: Window) {
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false };
      win.localStorage.setItem("settings", JSON.stringify(settings));
    },
  };
}

describe("a move to another page", () => {
  it("focuses the new page's heading and says its name; the first page is left alone", () => {
    cy.viewport(1440, 900);
    cy.visit("/weapons", v3());
    cy.get("#wt-announce-polite", { timeout: 60000 }).should("exist");
    cy.wait(800); // the first page's own settle time: nothing may be said or focused for it
    cy.get("#wt-announce-polite").should("have.text", "");
    cy.get("[data-test-nav-rankings]:visible").click();
    cy.get('[data-test-nav-plus-page="/today"]:visible').click();
    cy.location("pathname").should("eq", "/today");
    cy.focused({ timeout: 10000 }).should("match", "h1").and("contain.text", "Today");
    cy.get("#wt-announce-polite").should("have.text", "Today");
  });
});
