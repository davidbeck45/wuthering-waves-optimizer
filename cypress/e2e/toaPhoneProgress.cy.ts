// Wuthering Tools+ — /endgame's progress card on a 360 px phone at 130 % text (David's S26): while the check runs, the
// step's label ("Solving the teams you can field at your account") keeps a readable width. It shared one row with the
// spinner, the count and Cancel, and was squeezed to one word a line.
import { configOptimizer } from "./calculator/data/Cartethyia/data";

describe("ToA clear check on a phone (/endgame)", () => {
  it("gives the running step's label a line of its own width at 360 px, 130 % text", () => {
    cy.viewport(360, 800);
    cy.clock(Date.UTC(2026, 10, 20, 12), ["Date"]);
    cy.visit("/endgame", {
      onBeforeLoad(win: Window) {
        for (const k of ["wtplus:endgame:check", "wtplus:endgame:clears", "wtplus:endgame:prefs"]) win.localStorage.removeItem(k);
        win.localStorage.setItem("character", configOptimizer.data.character);
        win.localStorage.setItem("inventory", configOptimizer.data.inventory as string);
        win.localStorage.setItem("wtplus:endgame:prefs", JSON.stringify({ v: 1, region: "asia", usePace: false }));
        const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
        settings.config = { ...settings.config, useClassicUi: false, theme: "light" };
        win.localStorage.setItem("settings", JSON.stringify(settings));
        win.document.documentElement.style.fontSize = "130%";
      },
    });
    cy.get("[data-test-toa-progress]", { timeout: 60000 }).within(() => {
      cy.get("[data-test-toa-progress-label]").then(($label) => {
        const card = $label.closest("[data-test-toa-progress]")[0]!.getBoundingClientRect().width;
        // at least 60 % of the card: two lines at most for the longest step, not one word a line
        expect($label[0]!.getBoundingClientRect().width).to.be.greaterThan(card * 0.6);
      });
    });
    // Stop stands in the page's header, in reach whatever the card under the plan says
    cy.get("[data-test-toa-cancel]").should("be.visible");
    // Cancel: the status line a screen reader reads says the check stopped, not "plan finished"
    cy.get("[data-test-toa-cancel]").click();
    cy.get("[data-test-toa-progress]").should("not.exist");
    cy.get("[data-test-work-status]").should("have.text", "Tower of Adversity check stopped");
  });

  it("keeps the season badge and the countdown each on one line, inside the shared page gutter, at 360 px, 130 % text", () => {
    cy.viewport(360, 800);
    // a countdown in hours and minutes ("23 h 49 m"), the longest it reads: season 42 ends 2026-12-06 20:00 UTC
    cy.clock(Date.UTC(2026, 11, 5, 20, 11), ["Date"]);
    cy.visit("/endgame", {
      onBeforeLoad(win: Window) {
        win.localStorage.setItem("wtplus:endgame:prefs", JSON.stringify({ v: 1, region: "asia", usePace: false }));
        const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
        settings.config = { ...settings.config, useClassicUi: false, theme: "light" };
        win.localStorage.setItem("settings", JSON.stringify(settings));
        win.document.documentElement.style.fontSize = "130%";
      },
    });
    cy.get("[data-test-toa-season-badge]", { timeout: 30000 }).should("be.visible");
    cy.get("[data-test-toa-season-badge]").then(($b) => {
      const b = $b[0]!;
      // one line: the text fits the pill's box (it broke to "Season / 42" with "42" hanging under the pill)
      expect(b.scrollHeight, "the badge's text height against its box").to.be.at.most(b.clientHeight + 1);
      expect(b.scrollWidth, "the badge's text width against its box").to.be.at.most(b.clientWidth + 1);
    });
    cy.get("[data-test-toa]").then(($p) => {
      // the shared page gutter (1rem), so the page's left edge sits where every other page's does on a phone
      const rem = parseFloat(getComputedStyle($p[0]!.ownerDocument.documentElement).fontSize);
      expect(parseFloat(getComputedStyle($p[0]!).paddingLeft), "the Tower page's gutter").to.be.closeTo(rem, 0.5);
    });
    cy.get("[data-test-toa-countdown]").then(($c) => {
      // "23 h 49 m" on one line: one client rect for the countdown's text
      expect($c[0]!.getClientRects().length, "the countdown's lines").to.eq(1);
    });
  });
});
