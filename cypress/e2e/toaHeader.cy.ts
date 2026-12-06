// Wuthering Tools+ — /endgame's page header at 1440 px: the title sits where /energy's does. The Tower puts its tall
// season card in the header's actions, and the title, centred against it, sat about 25 px lower than on every other
// plus page, so it jumped moving between pages.
describe("Tower of Adversity header (/endgame) at 1440 px", () => {
  const settings = (win: Window) => {
    const s = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
    s.config = { ...s.config, useClassicUi: false, theme: "light" };
    win.localStorage.setItem("settings", JSON.stringify(s));
  };
  const h1Top = (path: string) => {
    cy.visit(path, { onBeforeLoad: settings });
    return cy.get("[data-test-plus-head] h1", { timeout: 30000 }).should("be.visible").then(($h) => $h[0]!.getBoundingClientRect().top);
  };

  it("puts the title at the same height as /energy's", () => {
    cy.viewport(1440, 900);
    h1Top("/energy").then((energyTop) => {
      cy.visit("/endgame", { onBeforeLoad: settings });
      cy.get("[data-test-toa-season]", { timeout: 30000 }).should("be.visible");
      cy.get("[data-test-plus-head] h1").then(($h) => {
        expect($h[0]!.getBoundingClientRect().top, "the Tower title's top against /energy's").to.be.closeTo(energyTop as unknown as number, 2);
      });
    });
  });
});
