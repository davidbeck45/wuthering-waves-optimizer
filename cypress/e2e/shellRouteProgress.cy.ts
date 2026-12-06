// Wuthering Tools+ (batch 21, shell-08): a thin bar at the top while a page's code loads, gone once the page is there
// (src/sim/shell/routeProgress.ts). The /energy page's module is held back 2.5 s on its way from the dev server.
function v3() {
  return {
    onBeforeLoad(win: Window) {
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false };
      win.localStorage.setItem("settings", JSON.stringify(settings));
    },
  };
}

describe("the page-load bar", () => {
  it("shows while a slow page's code loads and goes when it arrives", () => {
    cy.intercept({ method: "GET", url: /\/src\/sim\/energy\/EnergyView\.vue/ }, (req) => {
      req.on("response", (res) => {
        res.setDelay(2500);
      });
    });
    cy.viewport(1440, 900);
    cy.visit("/today", v3());
    cy.get("[data-test-today]", { timeout: 60000 }).should("be.visible");
    cy.get("[data-test-route-progress]").should("not.exist");
    cy.get("[data-test-nav-rankings]:visible").click();
    cy.get('[data-test-nav-plus-page="/energy"]:visible').click();
    cy.get("[data-test-route-progress]").should("exist").and("have.attr", "role", "progressbar");
    cy.location("pathname", { timeout: 30000 }).should("eq", "/energy");
    cy.get("[data-test-route-progress]").should("not.exist");
  });
});
