// Wuthering Tools+: the live team line in the calculator, a beta feature (src/sim/liveLink/). Real presses on Ryan's own
// controls with the made-up account of the assistant's unit tests. Off, the calculator is what it was: no line, none of
// its code fetched, wuwa_calc not started. The figures and the kinds of edit are held by the unit tests beside the code.
import * as aiModule from "../../src/sim/ai/__fixtures__/aiAccount.json";

type AiAccount = { data: { character: Record<string, unknown>; inventory: Record<string, unknown>; teamRotations: { teams: Array<Record<string, unknown>> } } };
const ai = ((aiModule as unknown as { default?: AiAccount }).default ?? aiModule) as unknown as AiAccount;
const LAZY = { timeout: 30000 };
const ENGINE = { timeout: 60000 };
/** the one worker wuwa_calc runs in (src/sim/engine/rileyClient.ts) */
const ENGINE_WORKER = /solver\.worker/;
const LINE = "[data-test-live-team]";

/** the workers the page started, by address */
let workers: string[] = [];

function open(screen: string, options: { on?: boolean; teams?: boolean; noEngine?: boolean; fontScale?: number } = {}) {
  const { on = true, teams = true, noEngine = false, fontScale } = options;
  workers = [];
  cy.visit(`/?screen=${screen}`, {
    onBeforeLoad(win: Window) {
      win.sessionStorage.clear();
      win.localStorage.setItem("character", JSON.stringify({ ...ai.data.character, activeCharacter: "Aemeath" }));
      win.localStorage.setItem("inventory", JSON.stringify(ai.data.inventory));
      win.localStorage.setItem("teamRotations", JSON.stringify({ teams: teams ? ai.data.teamRotations.teams : [], favoriteTeamIds: [], favoritePresetNames: [] }));
      win.localStorage.setItem("settings", JSON.stringify({ config: { useClassicUi: false }, labs: { "plus:liveLink": { isEnabled: on } } }));
      const page = win as unknown as { Worker: typeof Worker };
      page.Worker = new Proxy(page.Worker, {
        construct(target, args: [string | URL, WorkerOptions?]) {
          workers.push(String(args[0]));
          if (noEngine && ENGINE_WORKER.test(String(args[0]))) throw new Error("this browser starts no such worker");
          return new target(...args);
        },
      });
      if (fontScale) win.addEventListener("DOMContentLoaded", () => (win.document.documentElement.style.fontSize = `${16 * fontScale}px`));
    },
  });
  cy.get(".command-bar__hero-value", LAZY).invoke("text").should("match", /\d/);
  if (on) cy.get("[data-test-live-team-said]", LAZY).should("exist"); // the line's code is there: it compares with what stood then
}
const setSequence = (level: number) => cy.get(`[data-test-workspace-rc-node="${level}"]`, LAZY).click();
/** the link that lies over the words makes them "covered" to Cypress: the line itself is what has to be visible */
const answered = () => {
  cy.get(LINE, ENGINE).should("be.visible");
  return cy.get("[data-test-live-team-change]", ENGINE).should("exist");
};

describe("live team damage in the calculator", () => {
  it("switched off: an edit draws no line, fetches none of its code and starts no wuwa_calc", () => {
    cy.viewport(1280, 900);
    open("character", { on: false });
    setSequence(1);
    cy.get('[data-test-workspace-rc-node="6"]').should("have.class", "workspace-rc-node--off");
    // eslint-disable-next-line cypress/no-unnecessary-waiting -- longer than an answer takes: what must not come has had its time
    cy.wait(1500);
    cy.get(LINE).should("not.exist");
    cy.window().then((win) => {
      expect(workers.filter((url) => ENGINE_WORKER.test(url)), "wuwa_calc workers").to.deep.eq([]);
      expect(win.performance.getEntriesByType("resource").filter((r) => /LiveTeamLine/.test(r.name))).to.have.length(0);
    });
  });

  it("says what an edit does to the team, takes it back with Undo, and opens the team", () => {
    cy.viewport(1280, 900);
    open("character");
    cy.wrap(null).should(() => expect(workers.filter((url) => ENGINE_WORKER.test(url)), "not started before an edit").to.deep.eq([]));
    cy.get(LINE).should("not.exist");
    cy.get(".command-bar__hero-value").invoke("text").then((hero) => {
      setSequence(1);
      answered().invoke("text").should("match", /^−\d+\.\d%$/);
      cy.get("[data-test-live-team-now]").invoke("text").should("match", /^\d{2,3},\d{3}$/);
      cy.get(LINE).should("contain.text", "with Mornye + Lynae").and("contain.text", "Beta");
      cy.get(".command-bar__hero-value").should("not.have.text", hero);

      cy.get("[data-test-live-team-undo]").click();
      cy.get(LINE).should("not.exist");
      cy.focused().should("have.attr", "data-test-workspace-rc-node", "1"); // back on what made the edit, not on nothing
      cy.get('[data-test-workspace-rc-node="6"]').should("have.class", "workspace-rc-node--on");
      cy.get(".command-bar__hero-value").should("have.text", hero);
    });
    setSequence(3);
    answered();
    // the middle of the line is plain text: the whole of it opens the team
    cy.get(LINE).click("center");
    cy.location("pathname", LAZY).should("eq", "/rotation");
    cy.get("[data-test-rotation-title]", ENGINE).should("contain.text", "Aemeath").and("contain.text", "Mornye").and("contain.text", "Lynae");
  });

  for (const width of [412, 360])
    it(`on a phone of ${width} px at 130 % text: inside the screen, above the bottom bar, with the resonator's tools`, () => {
      cy.viewport(width, 800);
      open("echoes", { fontScale: 1.3 });
      cy.get('[data-test-echo-item="0"] [data-test-echo-item-edit]', LAZY).first().click();
      cy.get('[data-test="echo-edit-main-stat"]', LAZY).click();
      cy.get(".app-rich-select__menu:visible").contains(".app-rich-select__option", "Crit Rate").click();
      answered();
      cy.get(LINE).then(($line) => {
        const line = $line[0].getBoundingClientRect();
        const nav = Cypress.$(".nav-bottom-bar")[0].getBoundingClientRect();
        expect(line.left).to.be.at.least(0);
        expect(line.right).to.be.at.most(width);
        expect(line.bottom).to.be.at.most(nav.top);
        const undo = $line.find("[data-test-live-team-undo]")[0].getBoundingClientRect();
        const text = $line.find(".live-team__now")[0].getBoundingClientRect();
        expect(undo.height).to.be.at.least(43.5);
        expect(text.right, "the figure ends before Undo").to.be.at.most(undo.left);
      });
      cy.document().should((doc) => expect(doc.documentElement.scrollWidth).to.be.at.most(width));
      cy.get("[data-test-live-team-more]").click();
      cy.get("[data-test-live-team-tool]").should("have.length.at.least", 3).first().focus();
      cy.press(Cypress.Keyboard.Keys.ESC);
      cy.get("[data-test-live-team-menu]").should("not.exist");
      cy.focused().should("have.attr", "data-test-live-team-more");
      cy.get("[data-test-live-team-more]").click();
      // the menu's links are in the text's colour: the app's link blue is too dim on this ground in eight of nine themes
      cy.get("[data-test-live-team-menu]").then(($menu) => {
        const colour = (el: Element) => getComputedStyle(el).color;
        expect(colour($menu.find("a")[0])).to.eq(colour($menu.find("button")[0]));
      });
      cy.get("[data-test-live-team-beta]").should("have.attr", "href").and("contain", "section=labs");
      cy.get("[data-test-live-team-hide]").click();
      cy.get(LINE).should("not.exist");
      // wherever a finger lands on the words it is the team, the small Beta tag in the middle too
      cy.get('[data-test-echo-item="0"] [data-test="echo-edit-main-stat"]').scrollIntoView().click();
      cy.get(".app-rich-select__menu:visible").contains(".app-rich-select__option", "Healing").click();
      cy.get(LINE, ENGINE).find(".live-team__open").should("exist");
      cy.get(`${LINE} [data-test-beta-tag]`).then(($tag) => {
        const r = $tag[0].getBoundingClientRect();
        const hit = $tag[0].ownerDocument.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)!;
        expect(hit.className, "under a finger on the tag").to.contain("live-team__open");
      });
    });

  it("no saved team: one sentence, once", () => {
    cy.viewport(1280, 900);
    open("character", { teams: false });
    setSequence(5);
    cy.get("[data-test-live-team-note]", ENGINE).should("have.text", "Save a team with Aemeath to see its damage move here.");
    setSequence(4);
    cy.get(LINE).should("not.exist");
  });

  it("a wuwa_calc that does not start is said once, and the calculator goes on", () => {
    cy.viewport(1280, 900);
    open("character", { noEngine: true });
    cy.get(".command-bar__hero-value").invoke("text").then((hero) => {
      setSequence(1);
      cy.get("[data-test-live-team-note]", ENGINE).should("have.text", "wuwa_calc did not start, so there is no team figure here.");
      cy.get(".command-bar__hero-value").should("not.have.text", hero);
    });
    setSequence(2);
    cy.get(LINE).should("not.exist");
  });
});
