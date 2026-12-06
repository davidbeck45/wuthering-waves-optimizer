// Wuthering Tools+ (batch 21, shell-11 / gear-more-13 / matrix-endgame-13): every plus page's name fits the phone
// header at 360 px with 130 % text. The header shows a page's `short` name when it has one (plusPages.ts). One visit:
// the header's label is given each page's name in turn and measured (scrollWidth against clientWidth), then put back.
import { PLUS_PAGES } from "../../src/sim/shell/plusPages";

describe("the phone header's page names", () => {
  it("none is cut at 360 px and 130 % text", () => {
    cy.viewport(360, 780);
    cy.visit("/today", {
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
    });
    cy.get("[data-test-nav-section-title]:visible", { timeout: 60000 }).should("contain.text", "Today");
    cy.get("[data-test-nav-section-title]:visible").then((el) => {
      const span = el[0] as HTMLElement;
      const was = span.textContent;
      const cut = PLUS_PAGES.map((p) => p.short ?? p.title).filter((name) => {
        span.textContent = name;
        return span.scrollWidth > span.clientWidth;
      });
      span.textContent = was;
      expect(cut, "names cut at 360 px / 130 %").to.deep.eq([]);
    });
  });
});
