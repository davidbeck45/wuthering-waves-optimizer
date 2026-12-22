// Wuthering Tools+ (batch 31, 2026-12-21): Team rankings, Tier list and Roster value, left right after they were opened.
type RouterHost = { __vue_app__: { config: { globalProperties: { $router: { push: (to: string) => Promise<unknown> } } } } };
/** In-app navigation, as a menu link or a RouterLink does it (no page load). */
function push(to: string): void {
  // the push ends when the page's own file has come, which a cold server takes longer over than Cypress's four seconds
  cy.window().then({ timeout: 60000 }, (win) => {
    const host = [...win.document.querySelectorAll("*")].find((el) => "__vue_app__" in el) as unknown as RouterHost;
    return host.__vue_app__.config.globalProperties.$router.push(to);
  });
}

// Riley's modules look their page's elements up once, when they first arrive. A page left before that (a second press
// right after the first) had left the document, the lookup found nothing, and the module stayed failed: Team rankings
// came back with an error box, Tier list and Roster value came back empty until a reload (rankings/pageImports.ts).
describe("a page left before its engine has arrived", () => {
  const pages: [string, string][] = [
    ["/rankings", ".skittle-root:not(.wt-riley-pages) .gotodetail"],
    ["/tier-list", ".wt-riley-tierlist .tcard"],
    ["/roster-value", ".wt-riley-value input[data-name]"],
  ];
  for (const [page, shows] of pages) {
    it(`${page} works when it is opened again, and the page in between keeps its own address`, () => {
      cy.visit("/backups");
      cy.get("h1", { timeout: 60000 }).should("be.visible");
      push(page);
      push("/today");
      cy.contains("h1", "Today", { timeout: 60000 }).should("be.visible");
      push(page);
      cy.get(shows, { timeout: 90000 }).should("exist");
      cy.get("#loading .loading-error:not([hidden])").should("not.exist");
      // his first pass over, on another page this time: it writes nothing into that page's address
      push("/today");
      cy.contains("h1", "Today").should("be.visible");
      cy.location("hash").should("eq", "");
    });
  }
});

// A start that failed leaves its message on the page's one box. The next start had the old card over its own first
// screen for as long as the files took, and over the whole list after that (two readers of batch 31).
describe("Team rankings after a start that failed", () => {
  it("opens the next time without the old error, while its files are on their way and after", { defaultCommandTimeout: 30000 }, () => {
    let fails = true;
    let arrive: () => void = () => undefined;
    const onTheWay = new Promise<void>((resolve) => (arrive = resolve));
    cy.intercept("**/wuwa_calc/src/page/table.ts*", (req) => (fails ? req.destroy() : onTheWay.then(() => req.continue())));
    cy.visit("/backups");
    cy.get("h1", { timeout: 60000 }).should("be.visible");
    push("/rankings");
    cy.get(".wt-error-hint", { timeout: 90000 }).should("be.visible");
    push("/today");
    cy.contains("h1", "Today").should("be.visible").then(() => (fails = false));
    push("/rankings");
    cy.get("[data-test-rankings-first]").should("be.visible");
    cy.get(".wt-error-hint").should("not.be.visible").then(() => arrive());
    cy.get(".skittle-root .gotodetail", { timeout: 90000 }).should("exist");
    cy.get("[data-test-rankings-first]").should("not.be.visible");
    cy.get(".wt-error-hint").should("not.be.visible");
  });
});
