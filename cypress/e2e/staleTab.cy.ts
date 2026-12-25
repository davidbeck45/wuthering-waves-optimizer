// Wuthering Tools+: a tab from before a deploy (src/sim/perf/chunkReload.ts, batch 36). What it opens next asks for files
// that are no longer there. It reloads once and opens it then, and it stays where it is when a reload would take something
// from the player. On the built site: the files are the build's own, /assets/<name>-<hash>.js.

const KEY = "sk-ant-api03-cypress-000000000000000000AbCd";
const QUESTION = "Which of my echoes should Cartethyia wear in the Tower this week, and which ones can go?";

/** One of the site's files is gone. `back`: until the guard asks for it past the browser's cache (its question is a fetch,
 *  the page's own are scripts), as after a deploy, where the reload finds the new build. */
function gone(file: string, { back = true } = {}): void {
  let there = false;
  cy.intercept("GET", `**/assets/${file}-*.js`, (req) => {
    if (back && req.headers["sec-fetch-dest"] === "empty") there = true;
    if (there) req.continue();
    else req.reply({ statusCode: 404, headers: { "cache-control": "no-store" }, body: "not found" });
  });
}

/** The page as it is now carries a mark that a reload takes away. */
const mark = (): void => void cy.window().then((win) => void Object.assign(win, { __before: true }));
const reloaded = (yes: boolean): void => void cy.window().should(yes ? "not.have.property" : "have.property", "__before");

function visit(path: string, options: { key?: boolean; justReloaded?: boolean; active?: string } = {}): void {
  cy.visit(path, {
    onBeforeLoad(win) {
      win.sessionStorage.clear();
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      win.localStorage.setItem("settings", JSON.stringify({ ...settings, config: { ...settings.config, useClassicUi: false } }));
      if (options.active) win.localStorage.setItem("character", JSON.stringify({ activeCharacter: options.active, characters: {} }));
      if (options.key) win.sessionStorage.setItem("wtplus:ai:key", KEY);
      if (options.justReloaded) win.sessionStorage.setItem("wtplus:chunkReloadAt", String(Date.now()));
    },
  });
  mark();
}
const press = (href: string): void => void cy.get(`a[href="${href}"]:visible`).first().click();

/** Another resonator, by the calculator's own picker. */
function pick(key: string): void {
  cy.get("[data-test-workspace-avatar]").first().click();
  cy.get("dialog[open]").find(`[data-test-character-browse-select="${key}"]`, { timeout: 20000 }).click();
}
const shows = (name: string): void => void cy.get("[data-test-live-result-bar-name]", { timeout: 20000 }).should("have.text", name);
/** The first one is in, its figures too: the name stands there before its file has come, and a pick then replaces it at once. */
const isIn = (name: string): void => {
  shows(name);
  cy.get("[data-test-live-result-bar-stat]", { timeout: 20000 }).first().should("not.contain.text", "–");
};
/** What the messages on the page say; the region a screen reader hears keeps the last one. */
const line = (text: string): Cypress.Chainable => cy.get(".toast-layer").contains(text);
const levels = (win: Window): Record<string, unknown> => {
  const saved = JSON.parse(win.localStorage.getItem("character") ?? "{}").characters ?? {};
  return Object.fromEntries(["Chisa", "Lupa"].map((key) => [key, String(saved[key]?.characterLevel ?? "90")]));
};

function askNothingOutside(): void {
  cy.intercept({ hostname: "api.anthropic.com" }, cy.stub().as("asked").callsFake((req) => req.destroy()));
}
function ask(): void {
  cy.get("[data-test-ai-open]:visible").first().click();
  cy.get("[data-test-ai-input]").should("be.visible").type(QUESTION, { delay: 0 });
  cy.get("[data-test-ai-input]").type("{enter}");
}
const wholeQuestionInTheBox = (): void =>
  void cy.get("[data-test-ai-input]", { timeout: 20000 }).should(($box) => {
    const box = $box[0] as HTMLTextAreaElement;
    expect(box.value).to.eq(QUESTION);
    expect(box.scrollHeight, "every line of it shows").to.be.at.most(box.clientHeight + 1);
  });

describe("a tab from before a deploy", () => {
  it("reloads once and opens the page that was pressed", () => {
    visit("/privacy");
    gone("TeamRotationsView");
    press("/teams");
    cy.location("pathname", { timeout: 20000 }).should("eq", "/teams");
    cy.contains("h1", "Team Rotations", { timeout: 20000 }).should("exist");
    reloaded(true);
  });

  it("stays, and says so, when there is no network, whatever the browser says about it", () => {
    visit("/privacy");
    cy.intercept("GET", "**/assets/**", { forceNetworkError: true });
    press("/teams");
    cy.get("[data-test-page-load-error]", { timeout: 20000 }).should("be.visible").and("contain.text", "Teams could not load");
    cy.location("pathname").should("eq", "/privacy");
    reloaded(false);
    cy.intercept("GET", "**/assets/**", (req) => req.continue()); // it is back
    press("/teams");
    cy.location("pathname", { timeout: 20000 }).should("eq", "/teams");
    cy.contains("h1", "Team Rotations", { timeout: 20000 }).should("exist");
  });

  it("brings a question to Ask back into the box, and sends nothing by itself", () => {
    askNothingOutside();
    visit("/account", { key: true });
    gone("assistantRuntime");
    ask();
    wholeQuestionInTheBox();
    reloaded(true);
    cy.get("[data-test-ai-panel]").should("be.visible");
    cy.get("@asked").should("not.have.been.called");
  });

  it("on a phone, when the tab has just had its reload: the question is in the box and the error in view", () => {
    cy.viewport(412, 915);
    askNothingOutside();
    visit("/account", { key: true, justReloaded: true });
    gone("assistantRuntime", { back: false });
    ask();
    cy.get("[data-test-ai-notice]", { timeout: 20000 }).should(($notice) => {
      expect($notice.text()).to.contain("Couldn't load the assistant");
      const body = $notice[0].ownerDocument.querySelector("[data-test-ai-body]")!.getBoundingClientRect();
      expect($notice[0].getBoundingClientRect().bottom, "the error ends inside what shows").to.be.at.most(body.bottom + 1);
    });
    wholeQuestionInTheBox();
    reloaded(false);
    cy.get("@asked").should("not.have.been.called");
  });

  it("opens the calculator on the resonator that was picked", () => {
    visit("/", { active: "Chisa" });
    isIn("Chisa");
    gone("Mornye");
    pick("Mornye");
    shows("Mornye");
    reloaded(true);
    cy.window().should((win) => expect(JSON.parse(win.localStorage.getItem("character")!).activeCharacter).to.eq("Mornye"));
  });
});

// src/sim/calculator/pickedKit.ts: each resonator's kit is a file of its own. Another resonator in each test: the browser
// keeps a file it has had, and asks for it no more.
describe("a resonator picked on a weak signal", () => {
  it("the page is the old one's until the file is here, and so is what is changed on it", () => {
    visit("/", { active: "Chisa" });
    isIn("Chisa");
    cy.intercept("GET", "**/assets/Lupa-*.js", (req) => req.continue((res) => void res.setDelay(4000)));
    pick("Lupa");
    cy.get("[data-test-route-progress]").should("exist"); // it lets presses through, which Cypress calls not visible
    shows("Chisa");
    line("Loading Lupa. You are still on Chisa.").should("be.visible");
    cy.get("[data-test-workspace-level-dec]:visible").first().click();
    cy.window().should((win) => expect(levels(win)).to.deep.eq({ Chisa: "80+", Lupa: "90" }));
    shows("Chisa");
    shows("Lupa");
    cy.get("[data-test-route-progress]").should("not.exist");
    line("You are still on").should("not.exist");
    cy.window().should((win) => expect(levels(win)).to.deep.eq({ Chisa: "80+", Lupa: "90" }));
  });

  it("a dialog opened in that time says whose it is, and the page goes over once it is closed", () => {
    visit("/?screen=weapon", { active: "Chisa" });
    isIn("Chisa");
    cy.intercept("GET", "**/assets/Zhezhi-*.js", (req) => req.continue((res) => void res.setDelay(4000)));
    pick("Zhezhi");
    cy.get("[data-test-workspace-weapon-browse]:visible").first().click();
    const title = (): Cypress.Chainable => cy.get("dialog.app-modal[open] h3").first().should("have.text", "Browse weapons");
    const inFront = (text: string): void => void title().should(($title) => expect(getComputedStyle($title[0]!, "::before").content).to.eq(text));
    inFront('"Chisa · "');
    line("You are still on").should("not.exist"); // it lay over the dialog's ✕
    cy.get("[data-test-route-progress]").should("not.exist");
    cy.wait(1000);
    inFront('"Chisa · "');
    cy.get("[data-test-workspace-weapon-browser-close]").click();
    shows("Zhezhi");
    cy.get("[data-test-workspace-weapon-browse]:visible").first().click();
    inFront("none");
  });

  it("when the file does not come the page stays, and says why; a calculator opened on one that is missing opens it later", () => {
    visit("/", { active: "Chisa", justReloaded: true });
    isIn("Chisa");
    cy.intercept("GET", "**/assets/Phoebe-*.js", { forceNetworkError: true });
    pick("Phoebe");
    cy.contains("Phoebe could not load. Check your connection, then pick Phoebe again.", { timeout: 20000 }).should("be.visible");
    shows("Chisa");
    reloaded(false);

    visit("/", { active: "Phoebe" });
    cy.get("[data-test-page-load-error]", { timeout: 20000 }).should("be.visible").and("contain.text", "Phoebe could not load");
    cy.get("[data-test-live-result-bar-stat]").first().should("contain.text", "–");
    cy.intercept("GET", "**/assets/Phoebe-*.js", (req) => req.continue());
    // The browser of these tests keeps what failed as failed (Chromium 159 asks again), so the press fails at once and the
    // page is reloaded: by the guard, or by the next press where the guard has had its reload (this visit's first failure
    // brings it when another file was still on its way).
    const button = "[data-test-page-load-again]";
    cy.get(button).click();
    cy.get("body", { timeout: 20000 }).should(($body) => expect($body.find(button).text(), "the button").to.be.oneOf(["", "Reload the page"]));
    cy.get("body").then(($body) => void $body.find(button).trigger("click"));
    cy.get("[data-test-page-load-error]", { timeout: 20000 }).should("not.exist");
    cy.get("[data-test-live-result-bar-stat]", { timeout: 20000 }).first().should("not.contain.text", "–");
    shows("Phoebe");
  });
});
