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

function visit(path: string, options: { key?: boolean; justReloaded?: boolean } = {}): void {
  cy.visit(path, {
    onBeforeLoad(win) {
      win.sessionStorage.clear();
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      win.localStorage.setItem("settings", JSON.stringify({ ...settings, config: { ...settings.config, useClassicUi: false } }));
      if (options.key) win.sessionStorage.setItem("wtplus:ai:key", KEY);
      if (options.justReloaded) win.sessionStorage.setItem("wtplus:chunkReloadAt", String(Date.now()));
    },
  });
  mark();
}
const press = (href: string): void => void cy.get(`a[href="${href}"]:visible`).first().click();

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
});
