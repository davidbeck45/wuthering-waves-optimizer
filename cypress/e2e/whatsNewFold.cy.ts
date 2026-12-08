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
/** Every id on the page but the first thing of the newest day with more than 11 things: the page keeps that day open, as
 *  one holding a thing new on this visit (whatsNew.ts foldByMonth). The two newest days alone hold no such day once two
 *  short releases follow a long one (2026-12-08: 1 and 11 things after 2026-12-06's 23). */
const seenButNewestLongDay = (): Cypress.Chainable<string[]> =>
  cy.get("[data-test-whats-new-group]").then(($days) => {
    const long = [...$days].find((day) => day.querySelectorAll("[data-test-whats-new-entry]").length > 11);
    expect(long, "a day with more than 11 things on the list").to.exist;
    const left = long!.querySelector("[data-test-whats-new-entry]")!.getAttribute("data-test-whats-new-entry");
    return [...$days.find("[data-test-whats-new-entry]")].map((li) => li.getAttribute("data-test-whats-new-entry") as string).filter((id) => id !== left);
  });

describe("what's new on Tools+: the fold and the filter", () => {
  it("keeps the newest two days open, folds the rest by month, and finds an entry by words and by kind, in the address", () => {
    cy.viewport(412, 915);
    cy.visit("/whats-new", seed({ account: true }));
    cy.get("[data-test-whats-new-entry]").should("have.length.at.least", 20);
    // nothing pinned: the two newest days of whatever the list holds
    cy.get("[data-test-whats-new] > [data-test-whats-new-group]").should("have.length.at.least", 2);
    cy.get("[data-test-whats-new-month]").should("have.length.at.least", 1).first().should("not.have.attr", "open");
    cy.get("[data-test-whats-new-month]").first().children("summary").invoke("text").should("match", /^\s*[A-Z][a-z]+ 20\d\d\s*\d+ things?\s*$/);
    cy.document().then((doc) => expect(doc.documentElement.scrollHeight, "the page folded: a few screens, not dozens").to.be.lessThan(915 * 8));
    // a day with a great many things (more than 11) shows its first 8 and keeps the rest under one line (2026-12-06, 23
    // things: the night whose 22 entries made this page nine screens long). The newest such day, kept open by a thing on
    // it new on this visit
    seenButNewestLongDay().then((seen) => cy.visit("/whats-new", seed({ account: true, seen })));
    let longDays = 0;
    cy.get("[data-test-whats-new] > [data-test-whats-new-group]")
      .each(($day) => {
        const all = $day.find("[data-test-whats-new-entry]").length;
        const more = $day.find("details[data-test-whats-new-more]");
        if (all <= 11) return void expect(more.length, `${$day.attr("data-date")}: a day of a few things is whole`).to.eq(0);
        longDays++;
        expect(more.length, "one fold").to.eq(1);
        expect(more.prop("open"), "shut").to.eq(false);
        expect(more.find("[data-test-whats-new-entry]").length, "all but the first eight").to.eq(all - 8);
        expect(more.find("summary").text().replace(/\s+/g, " ").trim()).to.match(new RegExp(`^${all - 8} more from this day`));
        // phone.css gives every fold line on a plus page 40 px at least
        expect(more.find("summary")[0]!.getBoundingClientRect().height, "a finger's height").to.be.at.least(40);
      })
      .then(() => expect(longDays, "an open day with more than 11 things").to.be.at.least(1));
    cy.get("[data-test-whats-new] > [data-test-whats-new-group] [data-test-whats-new-more] > summary").first().click();
    cy.get("[data-test-whats-new] > [data-test-whats-new-group] [data-test-whats-new-more]").first().should("have.attr", "open");
    cy.get("[data-test-whats-new] > [data-test-whats-new-group] [data-test-whats-new-more] [data-test-whats-new-entry]").first().should("be.visible");
    cy.get("[data-test-whats-new-month]").first().children("summary").click();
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

  it("a link to a thing in the folded part of a long day opens every fold around it and lands on the thing", () => {
    cy.viewport(412, 915);
    cy.visit("/whats-new", seed({ account: true }));
    // the newest long day kept open (see the first test)
    let seen: string[] = [];
    seenButNewestLongDay().then((ids) => { seen = ids; });
    cy.then(() => cy.visit("/whats-new", seed({ account: true, seen })));
    // the first thing in an open day's fold, and the first in a long day that sits in a folded month (two folds)
    const picks = [
      "[data-test-whats-new] > [data-test-whats-new-group] [data-test-whats-new-more] [data-test-whats-new-entry]",
      "[data-test-whats-new-month] [data-test-whats-new-more] [data-test-whats-new-entry]",
    ];
    // the list has a long day among the open days and one in a folded month (see the first test)
    picks.forEach((sel) => cy.get(sel).should("exist"));
    cy.document().then((doc) => {
      const ids = picks.map((sel) => doc.querySelector(sel)?.getAttribute("data-test-whats-new-entry"));
      ids.forEach((id, i) => {
        cy.visit(`/whats-new#${id}`, seed({ account: true, seen }));
        cy.get(`[data-test-whats-new-entry="${id}"]`).should(($li) => {
          const folds = $li.parents("details");
          expect(folds.length, "folds around it").to.eq(i + 1);
          folds.each((_, fold) => expect((fold as HTMLDetailsElement).open, "open").to.eq(true));
          const nav = parseFloat(getComputedStyle($li[0].ownerDocument.documentElement).getPropertyValue("--nav-h")) || 0;
          const top = $li[0].getBoundingClientRect().top;
          expect(top, "below the header").to.be.at.least(nav - 1);
          expect(top, "on the first screen").to.be.lessThan(915 / 2);
        });
      });
    });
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
