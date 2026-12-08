// Wuthering Tools+ (batch 24): the Whimpering Wastes page kept open across the season's reset. The page is opened a
// minute before 2026-12-21 04:00 Asia server time with the clock pinned, and the clock is then moved past 04:00 with
// cy.tick (Date and the page's interval both faked): no reload, the page moves to the season that began on that server.
const API = "https://api-v2.encore.moe/api/en";
const LIST = "src/sim/wastes/__fixtures__/seasonList.json";
const S24 = "src/sim/wastes/__fixtures__/season24.json";
const S25 = "src/sim/wastes/__fixtures__/season25.json";
const ASIA_RESET = Date.UTC(2026, 11, 20, 20);
const MINUTE = 60_000;

function feedUp(asked: string[]) {
  cy.readFile(LIST).then((body) => {
    cy.intercept("GET", `${API}/whiwa`, (req) => {
      asked.push("list");
      req.reply({ body, headers: { "access-control-allow-origin": "*" } });
    });
  });
  for (const [n, file] of [
    [24, S24],
    [25, S25],
  ] as const) {
    cy.readFile(file).then((body) => {
      cy.intercept("GET", `${API}/whiwa/${n}`, (req) => {
        asked.push(String(n));
        req.reply({ body, headers: { "access-control-allow-origin": "*" } });
      });
    });
  }
}

function openAt(now: number, server: "asia" | "america") {
  cy.clock(now, ["Date", "setInterval", "clearInterval"]);
  cy.visit("/wastes", {
    onBeforeLoad(win) {
      win.localStorage.setItem("wtplus:convene:prefs", JSON.stringify({ v: 1, tab: "simulator", server }));
    },
  });
}

describe("Whimpering Wastes: the page stays open across the reset", () => {
  it("Asia: at 04:00 server time the open page moves to Season 25 and only then asks for it", () => {
    const asked: string[] = [];
    feedUp(asked);
    openAt(ASIA_RESET - MINUTE, "asia");
    cy.get("[data-test-wastes-season-badge]", { timeout: 30000 }).should("have.text", "Season 24");
    cy.get("[data-test-wastes-stage]").should("have.length", 6);
    cy.then(() => expect(asked).not.to.include("25"));
    cy.tick(2 * MINUTE);
    cy.get("[data-test-wastes-season-badge]", { timeout: 15000 }).should("have.text", "Season 25");
    cy.get("[data-test-wastes-dates]").should("contain.text", "21 Dec – 18 Jan");
    cy.get("[data-test-wastes-stage]").should("have.length", 6);
    cy.get("[data-test-wastes-down]").should("not.exist");
    cy.then(() => expect(asked).to.include("25"));
  });

  it("America: the same moment changes nothing", () => {
    const asked: string[] = [];
    feedUp(asked);
    openAt(ASIA_RESET - MINUTE, "america");
    cy.get("[data-test-wastes-season-badge]", { timeout: 30000 }).should("have.text", "Season 24");
    cy.get("[data-test-wastes-stage]").should("have.length", 6);
    cy.tick(2 * MINUTE);
    cy.get("[data-test-wastes-countdown]").should("have.text", "12 h 59 m");
    cy.get("[data-test-wastes-season-badge]").should("have.text", "Season 24");
    cy.get("[data-test-wastes-stage]").should("have.length", 6);
    cy.then(() => expect(asked).not.to.include("25"));
  });
});
