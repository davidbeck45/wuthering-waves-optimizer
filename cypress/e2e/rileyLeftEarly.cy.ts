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
