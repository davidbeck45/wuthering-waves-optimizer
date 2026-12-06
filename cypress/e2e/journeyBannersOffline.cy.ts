// Wuthering Tools+ batch 21 (lane journeys): with Kuro's news feed unreachable, /convene's Banners tab lists the banners
// saved with the app. When none of those is running, the tab must not say "No Convene banner is running right now": that
// reads as Kuro saying nothing is on, while the feed that would list today's banners never answered.
const NEWS = "https://hw-media-cdn-mingchao.kurogame.com/akiwebsite/website2.0/json/G152/en";

const asiaV3 = {
  onBeforeLoad(win: Window) {
    const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
    settings.config = { ...settings.config, useClassicUi: false };
    win.localStorage.setItem("settings", JSON.stringify(settings));
    win.localStorage.setItem("wtplus:convene:prefs", JSON.stringify({ v: 1, tab: "banners", server: "asia", budgetAstrite: null, manualPity: {} }));
  },
};

describe("Convene banners with the news feed down", () => {
  it("says the saved banners are not running, not that no banner is running", () => {
    cy.clock(Date.UTC(2026, 10, 11, 12, 0), ["Date"]); // 3.7 Phase II has ended in the copy saved with the app
    cy.intercept("GET", `${NEWS}/ArticleMenu.json`, { statusCode: 500, body: "down" }).as("menu");
    cy.visit("/convene?tab=banners", asiaV3);
    cy.get("[data-test-convene-feed-error]", { timeout: 30000 }).should("contain.text", "Couldn't reach Kuro's news feed");
    cy.get("[data-test-convene-none-live]").should("be.visible").and("contain.text", "once Kuro's news feed answers");
    cy.get("[data-test-convene-none-live]").should("not.contain.text", "No Convene banner is running right now");
  });

  it("still says no banner is running when the feed answered with none", () => {
    cy.clock(Date.UTC(2026, 10, 11, 12, 0), ["Date"]);
    cy.intercept("GET", `${NEWS}/ArticleMenu.json`, { body: [] }).as("menu");
    cy.visit("/convene?tab=banners", asiaV3);
    cy.get("[data-test-convene-none-live]", { timeout: 30000 }).should("contain.text", "No Convene banner is running right now");
    cy.get("[data-test-convene-feed-error]").should("not.exist");
  });
});
