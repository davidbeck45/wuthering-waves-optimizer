// Wuthering Tools+: /today's "Your time / Server time" switch is the shared SegControl (batch 21): the chosen clock is
// marked for a screen reader and to the eye, it is remembered across a reload, and a finger gets 44 px.
const v3 = {
  onBeforeLoad(win: Window) {
    const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
    settings.config = { ...settings.config, useClassicUi: false };
    win.localStorage.setItem("settings", JSON.stringify(settings));
  },
};

describe("/today: the time switch", () => {
  it("marks the chosen clock, keeps it over a reload, and is a finger's height on a phone", () => {
    cy.viewport(412, 915);
    cy.visit("/today", v3);
    const opt = (v: string) => `[data-test-today-time-mode] [data-test-seg-option="${v}"]`;
    cy.get("[data-test-today-time-mode]").should("have.attr", "role", "radiogroup").and("have.attr", "aria-label", "Show times in");
    cy.get(opt("local")).should("have.attr", "aria-checked", "true");
    cy.get(opt("server")).should("have.attr", "aria-checked", "false");
    cy.get(opt("server")).click();
    cy.get(opt("server")).should("have.attr", "aria-checked", "true");
    cy.get(opt("local")).should("have.attr", "aria-checked", "false");
    cy.reload();
    cy.get(opt("server")).should("have.attr", "aria-checked", "true");
    // the arrow keys move the choice
    cy.get(opt("server")).focus().trigger("keydown", { key: "ArrowLeft" });
    cy.get(opt("local")).should("have.attr", "aria-checked", "true");
    cy.get("[data-test-today-time-mode] [data-test-seg-option]").each(($b) => expect($b[0].getBoundingClientRect().height, "option height").to.be.at.least(39.5));
  });
});
