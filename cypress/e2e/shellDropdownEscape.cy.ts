// Wuthering Tools+ (batch 21, a11y-04): Escape closes the bottom bar's More (one of Ryan's focus dropdowns) and leaves
// focus on its trigger; Enter opens it again (src/sim/shell/dropdownEscape.ts). 412 px phone, v3 UI.
function v3() {
  return {
    onBeforeLoad(win: Window) {
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false };
      win.localStorage.setItem("settings", JSON.stringify(settings));
    },
  };
}

describe("Escape on Ryan's dropdowns", () => {
  it("closes More and keeps focus on its trigger; Enter opens it again", () => {
    cy.viewport(412, 915);
    cy.visit("/today", v3());
    cy.get("[data-test-nav-bottom-more]:visible", { timeout: 60000 }).focus();
    cy.get("[data-test-nav-bottom-bar] .dropdown-content").should("be.visible");
    cy.focused().trigger("keydown", { key: "Escape" });
    cy.get("[data-test-nav-bottom-bar] .dropdown-content").should("not.be.visible");
    cy.focused().should("have.attr", "data-test-nav-bottom-more");
    cy.focused().trigger("keydown", { key: "Enter" });
    cy.get("[data-test-nav-bottom-bar] .dropdown-content").should("be.visible");
  });
});
