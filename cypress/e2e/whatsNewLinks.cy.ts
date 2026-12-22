// Wuthering Tools+: every Open link of "What's new on Tools+" (src/sim/whatsNew/) lands on a real page, and one Back
// returns to the list, as a reader would go through it. A file of its own, and one page load for all of them: until
// 2026-12-21 the list was loaded anew after each link, every load stayed in the browser's memory until the file was over
// (2.6 GB with 51 links), and the renderer was lost in the test after it (GitHub on 2026-11-28, here on 2026-12-21).
describe("the Open links of What's new on Tools+", () => {
  it("open a real page each, and one Back returns to the list", () => {
    cy.visit("/whats-new", {
      onBeforeLoad(win) {
        win.localStorage.setItem("character", JSON.stringify({ activeCharacter: "Chisa", characters: { Chisa: { weapon: "Kumokiri", weapons: { Kumokiri: { refinement: "1" } } } } }));
        const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
        settings.config = { ...settings.config, useClassicUi: false };
        win.localStorage.setItem("settings", JSON.stringify(settings));
      },
    });
    cy.get('[data-test-whats-new-entry="optimize-team-keeps-result"]').find("[data-test-whats-new-open]").should("not.exist");
    cy.get("[data-test-whats-new-open]").then(($links) => {
      const hrefs = [...new Set([...$links].map((a) => a.getAttribute("href") as string))];
      expect(hrefs.length, "distinct targets").to.be.greaterThan(8);
      // {character} was filled in from the account
      expect(hrefs.some((h) => h.includes("focus=Chisa")), "a link that names a character of the account").to.eq(true);
      expect(hrefs.filter((h) => h.includes("{")), "no placeholder left in a link").to.have.length(0);
      for (const href of hrefs) {
        // an older month is folded, and so is the rest of a long day: open what is around the link, as a reader would
        cy.get(`[data-test-whats-new-open][href="${href}"]`).first().then(($a) => {
          $a.parents("details").each((_, fold) => {
            (fold as HTMLDetailsElement).open = true;
          });
        });
        cy.get(`[data-test-whats-new-open][href="${href}"]`).first().click();
        // a page's chunk loads on its first visit, and the dev server builds it on demand: Teams alone can take seconds
        // the hash too: a link may open a page at a state (Team rankings at one Team Cost, `/rankings#tc=…`)
        cy.location({ timeout: 30000 }).should((loc) => expect(loc.pathname + loc.search + loc.hash, `Open → ${href}`).to.contain(href.split("?")[0]));
        // an entry about this page itself (or its Your numbers tab) stays on it; every other link leaves it, and Back returns
        if (href.split("?")[0] === "/whats-new") {
          if (href.includes("?")) cy.go("back");
        } else {
          cy.get("[data-test-whats-new]", { timeout: 30000 }).should("not.exist");
          // asked once the list is gone, or the list itself would answer: a page with words of its own (the hidden heading the
          // shell puts on Ryan's pages stands on an empty one too), neither the page for an unknown address nor
          // a word that its files did not come
          cy.get("[data-wt-main]", { timeout: 30000 }).should(($main) => {
            const own = [...$main[0]!.children].filter((el) => !el.matches("[data-wt-route-h1]")).map((el) => el.textContent ?? "");
            expect(own.join(" ").replace(/\s+/g, " ").trim().length, `${href}: words on the page`).to.be.greaterThan(40);
          });
          cy.get("[data-test-not-found], [data-test-page-load-error]").should("not.exist");
          cy.go("back");
        }
        cy.location("pathname").should("eq", "/whats-new");
        cy.get("[data-test-whats-new-open]").should("have.length.at.least", 8);
      }
    });
  });
});
