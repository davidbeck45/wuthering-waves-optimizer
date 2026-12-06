// Wuthering Tools+: "What's new on Tools+" (src/sim/whatsNew/), the fold, the search and the kind filter (batch 21,
// gear-more-04). The rest of the page is whatsNew.cy.ts; this is a file of its own for a renderer of its own.
// Was: "What's new on Tools+" (src/sim/whatsNew/): the plus features by the day they reached the site, each
// with where it is and an Open link that lands on a real page; the unseen marker (a dot on the plus pages menu, a line
// in the menu, a card on /account) that opening the page clears; and a phone at 130 % text.
// The page's second part, "Your numbers", is whatsNewNumbers.cy.ts: one spec held both until 2026-11-28, when GitHub's
// 2-core runner lost its renderer in the 14th of the 15 tests (run 46123042574, second attempt), after the test here
// that opens a real page from every Open link. A spec file gets a renderer of its own.
const SEEN_KEY = "wtplus:whatsNew:seen";
const LOG_KEY = "wtplus:numbers:log:v1";

interface SeedOptions {
  /** a character with a weapon: "an account" */
  account?: boolean;
  /** the stored marker, as the page writes it */
  seen?: string[] | null;
  /** the numbers log, as recordRanking.ts stores it */
  log?: string;
  fontScale?: number;
}

function seed(options: SeedOptions = {}) {
  return {
    onBeforeLoad(win: Window) {
      if (options.account) {
        win.localStorage.setItem("character", JSON.stringify({ activeCharacter: "Chisa", characters: { Chisa: { weapon: "Kumokiri", weapons: { Kumokiri: { refinement: "1" } } } } }));
      }
      if (options.seen) win.localStorage.setItem(SEEN_KEY, JSON.stringify({ v: 1, ids: options.seen }));
      if (options.log) win.localStorage.setItem(LOG_KEY, options.log);
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false };
      win.localStorage.setItem("settings", JSON.stringify(settings));
    },
    onLoad(win: Window) {
      if (!options.fontScale) return;
      const style = win.document.createElement("style");
      style.textContent = `html { font-size: ${options.fontScale * 100}%; }`;
      win.document.head.appendChild(style);
    },
  };
}

const allIds = (): Cypress.Chainable<string[]> =>
  cy.get("[data-test-whats-new-entry]").then(($li) => [...$li].map((li) => li.getAttribute("data-test-whats-new-entry") as string));

describe("what's new on Tools+: the fold and the filter", () => {
  it("keeps the newest two days open, folds the rest by month, and finds an entry by words and by kind, in the address", () => {
    cy.viewport(412, 915);
    cy.visit("/whats-new", seed({ account: true }));
    cy.get("[data-test-whats-new-entry]").should("have.length.at.least", 20);
    // nothing pinned: the two newest days of whatever the list holds
    cy.get("[data-test-whats-new] > [data-test-whats-new-group]").should("have.length.at.least", 2);
    cy.get("[data-test-whats-new-month]").should("have.length.at.least", 1).first().should("not.have.attr", "open");
    cy.get("[data-test-whats-new-month]").first().find("summary").invoke("text").should("match", /^\s*[A-Z][a-z]+ 20\d\d\s*\d+ things?\s*$/);
    cy.document().then((doc) => expect(doc.documentElement.scrollHeight, "the page folded: a few screens, not dozens").to.be.lessThan(915 * 8));
    cy.get("[data-test-whats-new-month]").first().find("summary").click();
    cy.get("[data-test-whats-new-month]").first().should("have.attr", "open");
    cy.get("[data-test-whats-new-month]").first().find("[data-test-whats-new-entry]").first().should("be.visible");

    // a search shows every match, open, and says how many
    cy.get("[data-test-whats-new-search]").type("rover");
    cy.location("search").should("contain", "q=rover");
    cy.get("[data-test-whats-new-month]").should("not.exist");
    cy.get("[data-test-whats-new-entry]").should("have.length.at.least", 1).each(($li) => expect($li.text().toLowerCase()).to.contain("rover"));
    cy.get("[data-test-whats-new-count]").invoke("text").should("match", /^\d+ of \d+ things$/);
    // a kind narrows it further, and lives in the address too
    cy.get('[data-test-whats-new-kinds] [data-test-seg-option="fix"]').click();
    cy.location("search").should("contain", "tag=fix");
    cy.get("[data-test-whats-new-entry]").each(($li) => expect($li.find("[data-test-whats-new-tag]").text()).to.eq("Fix"));
    // a reload keeps both
    cy.reload();
    cy.get("[data-test-whats-new-search]").should("have.value", "rover");
    cy.get('[data-test-whats-new-kinds] [data-test-seg-option="fix"]').should("have.attr", "aria-checked", "true");
    // nothing found: says so, and one press shows everything again
    cy.get("[data-test-whats-new-search]").clear().type("zzqx nothing like this");
    cy.get("[data-test-whats-new-entry]").should("not.exist");
    cy.get("[data-test-whats-new-none]").should("be.visible").and("contain.text", "zzqx");
    cy.get("[data-test-whats-new-clear]").click();
    cy.get("[data-test-whats-new-search]").should("have.value", "");
    cy.location("search").should("not.contain", "q=").and("not.contain", "tag=");
    cy.get("[data-test-whats-new-month]").should("have.length.at.least", 1);
    cy.document().then((doc) => expect(doc.documentElement.scrollWidth, "no sideways scroll").to.be.at.most(doc.documentElement.clientWidth));
  });

  it("a link to a day in a folded month opens that month and lands the day under the phone header", () => {
    cy.viewport(412, 915);
    // the oldest day on the list is always in a folded month
    cy.visit("/whats-new", seed({ account: true }));
    cy.get("[data-test-whats-new-month]").last().find("[data-test-whats-new-group]").last().invoke("attr", "data-date").then((date) => {
      cy.visit(`/whats-new#wn-day-${date}`, seed({ account: true }));
      cy.get(`#wn-day-${date}`).closest("[data-test-whats-new-month]").should("have.attr", "open");
      // in view, and not under the header (--nav-h) — retried while a smooth scroll runs
      cy.get(`#wn-day-${date}`).should(($h) => {
        const doc = $h[0].ownerDocument;
        const nav = parseFloat(getComputedStyle(doc.documentElement).getPropertyValue("--nav-h")) || 0;
        const top = $h[0].getBoundingClientRect().top;
        expect(top, "below the header").to.be.at.least(nav - 1);
        expect(top, "on the first screen").to.be.lessThan(915 / 2);
      });
    });
  });
});
