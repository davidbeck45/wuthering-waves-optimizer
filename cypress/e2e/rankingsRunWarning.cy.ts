/// <reference types="cypress" />
// Wuthering Tools+ (batch 26 check-page): Riley's team page shows a run's `warning` (an Energy Regen floor the build
// misses, page/detail.ts) in the same <pre class="loading-error pageerror"> his page errors use. Plus's red error box
// drew that note on every Shorekeeper team under My builds (David's account: 48 teams), so a team that runs fine read
// as a failed page. The note is a note; a real page error (his syncPageError, with an `.error-text` span) stays red.
// No shipped solve carries a warning on the synthetic account, so the spec puts his exact markup into a drawn page.
const RED = "rgb(229, 72, 77)";

describe("wuwa_calc team page: a run's warning reads as a note, not an error (Wuthering Tools+)", () => {
  it("draws his warning <pre> without the red error border, and keeps a real page error red", () => {
    cy.visit("/rankings");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root #app .gotodetail[data-team]", { timeout: 60000 }).first().click();
    cy.get(".skittle-root .rtables", { timeout: 60000 }).should("exist");
    cy.get(".skittle-root .rtables").then(($t) => {
      $t.append('<pre class="loading-error pageerror" data-probe="warning">Shorekeeper on 43311 HP ER ER hp hp does not reach their Energy Regen need on their own substats.</pre>');
      $t.append('<pre class="loading-error pageerror" data-probe="error"><span class="error-help">help</span><span class="error-text">probe: a run that failed</span></pre>');
    });
    cy.get('[data-probe="warning"]').should(($p) => {
      const s = getComputedStyle($p[0]);
      expect(s.borderTopColor, "the note's border").not.to.eq(RED);
      expect(s.borderLeftWidth, "the note's left rule").to.eq("3px");
    });
    cy.get('[data-probe="error"]').should(($p) => {
      expect(getComputedStyle($p[0]).borderTopColor, "a page error's border").to.eq(RED);
    });
  });
});
