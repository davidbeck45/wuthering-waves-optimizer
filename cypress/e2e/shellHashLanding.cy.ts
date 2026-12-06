// Wuthering Tools+ (batch 21, check-shell): a link with a #hash lands its target under the phone header, not behind it
// (src/sim/shell/hashLanding.ts). The router's own jump puts the target's top at the window's top; the header covers it.
// /backups#restore-file is where the welcome card's and every empty page's "Restore your backup" goes.

function phone130() {
  return {
    onBeforeLoad(win: Window) {
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false };
      win.localStorage.setItem("settings", JSON.stringify(settings));
      win.localStorage.setItem("wtplus:welcome:e2e", "1");
    },
    onLoad(win: Window) {
      const style = win.document.createElement("style");
      style.textContent = "html { font-size: 130% !important; }";
      win.document.head.appendChild(style);
    },
  };
}

/** the target's top sits just under the fixed header's bottom (or the page is at its end), never behind it */
function expectUnderHeader(sel: string) {
  // after the router's jump and the shell's look (120 ms) — retried
  cy.get(sel, { timeout: 30000 }).should(($el) => {
    const win = $el[0].ownerDocument.defaultView as Window;
    const header = Cypress.$("[data-test-nav-section-title]:visible").closest("nav, header")[0] as HTMLElement | undefined;
    const navH = parseFloat(win.getComputedStyle(win.document.documentElement).getPropertyValue("--nav-h")) || 0;
    const headerBottom = Math.max(navH, header ? header.getBoundingClientRect().bottom : 0);
    const top = $el[0].getBoundingClientRect().top;
    expect(headerBottom, "a phone header is drawn").to.be.greaterThan(30);
    expect(win.scrollY, "the page scrolled to the target").to.be.greaterThan(0);
    expect(top, "target top under the header").to.be.gte(headerBottom - 1);
    const atEnd = win.scrollY >= win.document.documentElement.scrollHeight - win.innerHeight - 1;
    expect(top <= headerBottom + 30 || atEnd, `target top ${Math.round(top)} just under the header (${Math.round(headerBottom)}) or the page at its end`).to.eq(true);
    expect(top, "target top inside the window").to.be.lt(win.innerHeight - 100);
  });
}

describe("shell: a #hash link lands under the phone header", () => {
  // 412 × 640: a phone with its browser bars shown; the page is tall enough there for the router to jump
  beforeEach(() => cy.viewport(412, 640));

  it("from the welcome card's Restore your backup", () => {
    cy.visit("/", phone130());
    cy.get("[data-test-welcome-restore]", { timeout: 30000 }).click();
    cy.location("pathname").should("eq", "/backups");
    cy.location("hash").should("eq", "#restore-file");
    expectUnderHeader("[data-test-backups-file]");
  });

  it("on a cold load of /backups#restore-file", () => {
    cy.visit("/backups#restore-file", phone130());
    cy.get("[data-test-backups]", { timeout: 30000 }).should("exist");
    expectUnderHeader("[data-test-backups-file]");
  });
});
