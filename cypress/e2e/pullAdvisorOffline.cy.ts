// Wuthering Tools+ batch 21 (second check of f-pull, journeys J6): with Kuro's news feed unreachable, the Pull advisor
// only has the banners saved with the app. When none of those is running it must not say that no banner is running: the
// feed that would list today's banners never answered.
const NEWS = "https://hw-media-cdn-mingchao.kurogame.com/akiwebsite/website2.0/json/G152/en";

const asiaV3 = {
  onBeforeLoad(win: Window) {
    const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
    settings.config = { ...settings.config, useClassicUi: false };
    win.localStorage.setItem("settings", JSON.stringify(settings));
    win.localStorage.setItem("wtplus:convene:prefs", JSON.stringify({ v: 1, tab: "advisor", server: "asia", budgetAstrite: null, manualPity: {} }));
  },
};

describe("the Pull advisor with the news feed down", () => {
  it("says the running banners aren't known yet, not that no banner is running", () => {
    cy.clock(Date.UTC(2026, 10, 11, 12, 0), ["Date"]); // 3.7 Phase II has ended in the copy saved with the app
    cy.intercept("GET", `${NEWS}/ArticleMenu.json`, { statusCode: 500, body: "down" }).as("menu");
    cy.visit("/convene?tab=advisor", asiaV3);
    cy.get("[data-test-convene-advisor-none]", { timeout: 30000 }).should("contain.text", "The running banners are not known yet").and("contain.text", "Kuro's news did not answer");
    cy.get("[data-test-convene-advisor-none]").should("not.contain.text", "no running banner");
  });

  it("still says no banner is running when the feed answered with none", () => {
    cy.clock(Date.UTC(2026, 10, 11, 12, 0), ["Date"]);
    cy.intercept("GET", `${NEWS}/ArticleMenu.json`, { body: [] }).as("menu");
    cy.visit("/convene?tab=advisor", asiaV3);
    cy.get("[data-test-convene-advisor-none]", { timeout: 30000 }).should("contain.text", "Kuro's news lists no running banner").and("not.contain.text", "did not answer");
  });
});
