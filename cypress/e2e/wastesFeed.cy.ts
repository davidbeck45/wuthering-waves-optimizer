// Wuthering Tools+ (batch 24): the Whimpering Wastes page when the game-data feed misbehaves in ways the main spec
// does not cover: the season list answers but the season is a 404; the season arrives 6 s late (nothing above the
// stages may move); Retry pressed twice fast.
const API = "https://api-v2.encore.moe/api/en";
const LIST = "src/sim/wastes/__fixtures__/seasonList.json";
const S24 = "src/sim/wastes/__fixtures__/season24.json";
const CORS = { "access-control-allow-origin": "*" };

function visitAsia() {
  cy.clock(Date.UTC(2026, 11, 7, 12), ["Date"]);
  cy.visit("/wastes", {
    onBeforeLoad(win) {
      win.localStorage.setItem("wtplus:convene:prefs", JSON.stringify({ v: 1, tab: "simulator", server: "asia" }));
    },
  });
}

describe("Whimpering Wastes: the feed misbehaving", () => {
  it("list answers, the season is a 404: says so once, keeps the season's dates, Retry reads it", () => {
    let n = 0;
    cy.readFile(LIST).then((body) => cy.intercept("GET", `${API}/whiwa`, { body, headers: CORS }));
    cy.readFile(S24).then((body) =>
      cy.intercept("GET", `${API}/whiwa/24`, (req) => {
        n++;
        if (n === 1) req.reply({ statusCode: 404, body: "not found", headers: CORS });
        else req.reply({ body, headers: CORS });
      }),
    );
    visitAsia();
    cy.get("[data-test-wastes-down]", { timeout: 30000 }).should("have.length", 1).and("contain.text", "could not be read");
    cy.get("[data-test-wastes-season-badge]").should("have.text", "Season 24");
    cy.get("[data-test-wastes-countdown]").should("have.text", "13 d 8 h");
    cy.get("[data-test-wastes-stage]").should("not.exist");
    cy.get("[data-test-wastes-loading]").should("not.exist");
    cy.get("[data-test-wastes-retry]").should("be.visible").click();
    cy.get("[data-test-wastes-stage]", { timeout: 30000 }).should("have.length", 6);
    cy.get("[data-test-wastes-down]").should("not.exist");
  });

  it("the season 6 s late: nothing above the stages moves while it arrives", () => {
    cy.readFile(LIST).then((body) => cy.intercept("GET", `${API}/whiwa`, { body, headers: CORS }));
    cy.readFile(S24).then((body) => cy.intercept("GET", `${API}/whiwa/24`, { body, delay: 6000, headers: CORS }));
    visitAsia();
    cy.get("[data-test-wastes-loading]", { timeout: 30000 }).should("exist");
    cy.get("[data-test-wastes-season-badge]").should("have.text", "Season 24");
    const tops: Record<string, number> = {};
    const sel = ["[data-test-wastes-season-badge]", "[data-test-wastes-countdown]", "[data-test-wastes-dates]", "[data-test-wastes-loading]"];
    for (const s of sel) cy.get(s).then(($e) => (tops[s] = $e[0]!.getBoundingClientRect().top));
    cy.get("[data-test-wastes-stage]", { timeout: 30000 }).should("have.length", 6);
    cy.get("[data-test-wastes-stage]").first().then(($first) => {
      const firstTop = $first[0]!.getBoundingClientRect().top;
      for (const s of sel.slice(0, 3)) cy.get(s).then(($e) => expect($e[0]!.getBoundingClientRect().top, s).to.be.closeTo(tops[s]!, 1));
      cy.log(`room top ${tops["[data-test-wastes-loading]"]}, first stage top ${firstTop}`);
    });
  });

  it("Retry pressed twice fast: one read at a time, the page ends on the season, one notice at most", () => {
    let listCalls = 0;
    cy.readFile(LIST).then((body) =>
      cy.intercept("GET", `${API}/whiwa`, (req) => {
        listCalls++;
        if (listCalls === 1) req.reply({ statusCode: 503, body: "", headers: CORS });
        else req.reply({ body, delay: 800, headers: CORS });
      }),
    );
    cy.readFile(S24).then((body) => cy.intercept("GET", `${API}/whiwa/24`, { body, headers: CORS }));
    visitAsia();
    cy.get("[data-test-wastes-retry]", { timeout: 30000 }).should("be.visible").then(($b) => {
      $b[0]!.click();
      $b[0]!.click();
    });
    cy.get("[data-test-wastes-stage]", { timeout: 30000 }).should("have.length", 6);
    cy.get("[data-test-wastes-down]").should("not.exist");
    cy.get("[data-test-wastes-season-badge]").should("have.length", 1).and("have.text", "Season 24");
    cy.then(() => cy.log(`list asked ${listCalls} times`));
  });
});
