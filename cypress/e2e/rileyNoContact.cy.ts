// Wuthering Tools+ (batch 22, 2026-12-06): Riley's contact line never shows on this site. Since his 87afee7 his four
// HTML pages put "Send a screenshot of this error to @… in discord.gg/…" into the error box (an `.error-help` line his
// loading.ts copies into every error box it builds), and his README box names his Discord and his handle. The app hosts
// none of his HTML and hides the README box; this holds it: an error on each of his three pages shows the error and
// plus's own line, and no text on screen sends a player to his Discord or his handle (solo phase: an error of this
// build is not his to receive).

const CONTACT = [/discord\.gg/i, /@rileyy/i, /send a screenshot of this error/i];

function noContactOnScreen() {
  // innerText: what is on screen (a display:none box, his README, is not)
  cy.document().should((doc) => {
    const text = doc.body.innerText;
    for (const re of CONTACT) expect(text, `${re} on screen`).not.to.match(re);
  });
}

function throwInHisPage() {
  cy.window().then((win) => (win as any).eval('import("/vendor/wuwa_calc/src/page/loading.ts")')
    .then((m: { showError: (e: unknown) => void }) => m.showError(new Error("probe: a solve that failed"))));
  cy.get("#loading .loading-error", { timeout: 30000 }).should(($b) => {
    expect($b.text()).to.contain("probe: a solve that failed");
    for (const re of CONTACT) expect($b.text()).not.to.match(re);
  });
  cy.get("#loading .wt-error-hint").should("have.css", "display", "block").and("contain", "Reload the page");
  noContactOnScreen();
}

describe("Riley's contact line is not on this site", () => {
  beforeEach(() => cy.viewport(1440, 900));

  it("Team rankings: the table, then an error", () => {
    cy.visit("/rankings#tc=s6r5");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root #app .c.teamdpr", { timeout: 60000 }).should("have.length.greaterThan", 3);
    noContactOnScreen();
    throwInHisPage();
  });

  it("Tier list (table view): the page, then an error", () => {
    cy.visit("/tier-list?view=table");
    cy.get(".skittle-root .tgrid .tcard", { timeout: 180000 }).should("have.length.greaterThan", 3);
    noContactOnScreen();
    throwInHisPage();
  });

  it("Roster value: the page, then an error", () => {
    cy.visit("/roster-value");
    cy.get(".skittle-root .tgrid .trow:not(.thead)", { timeout: 180000 }).should("have.length.greaterThan", 3);
    noContactOnScreen();
    throwInHisPage();
  });
});
