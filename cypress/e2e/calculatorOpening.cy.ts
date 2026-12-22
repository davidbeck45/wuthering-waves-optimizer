// Wuthering Tools+: what a player sees when the calculator opens, and what a press there does (batch 31, the calculator
// lane): the headline figure is right from its first digit, the section and scroll come back, Reset asks first, skill
// texts are cut on a phone, and Tab stays in the Damage sheet. All of it from src/sim/calculator/ and
// src/sim/shell/calculatorPlace.ts.

import * as echoLabModule from "../../src/sim/echoLab/__fixtures__/echoLabAccount.json";

type LabAccount = { characters: Record<string, unknown>; echoes: Array<{ echoId: string }>; equipped: Record<string, unknown> };
// Cypress's webpack hands JSON over as the module itself (no default export)
const lab = ((echoLabModule as unknown as { default?: LabAccount }).default ?? echoLabModule) as unknown as LabAccount;

function v3(fontScale = 1, extra: Record<string, unknown> = {}, account = false) {
  return {
    onBeforeLoad(win: Window) {
      if (account) {
        win.localStorage.setItem("character", JSON.stringify({ characters: lab.characters, activeCharacter: "Cartethyia", favoriteCharacters: [] }));
        win.localStorage.setItem("inventory", JSON.stringify({ echoes: lab.echoes, equipped: lab.equipped }));
      }
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false, ...extra };
      win.localStorage.setItem("settings", JSON.stringify(settings));
    },
    onLoad(win: Window) {
      if (fontScale === 1) return;
      const style = win.document.createElement("style");
      style.textContent = `html { font-size: ${fontScale * 100}%; }`;
      win.document.head.appendChild(style);
    },
  };
}

/** The calculator mounts its workspace twice after a visit: a press may land in the instance that is thrown away, or
 *  while the button still animates. Press (natively, no actionability wait) until what the press opens is there. */
function pressUntilOpen(button: string, opened: string): void {
  cy.get(button, { timeout: 30000 }).should("exist");
  let pressedAt = 0;
  cy.get("body", { timeout: 60000 }).should(($body) => {
    const open = $body.find(opened).length;
    // 3 s between presses: what a press opens may still be loading its code
    if (!open && Date.now() - pressedAt > 3000) {
      pressedAt = Date.now();
      ($body.find(button).filter(":visible")[0] as HTMLElement | undefined)?.click();
    }
    expect(open, `${opened} after pressing ${button}`).to.be.greaterThan(0);
  });
}

const HERO = ".command-bar__hero-value";
const DELTA = "[data-test-live-result-bar-delta]";
const ECHO = '[data-test-echo-item="0"]';

/** Writes down every text the headline figure and its change badge ever show. */
function collect(win: Window): string[] {
  const seen: string[] = [];
  const look = () => {
    for (const el of Array.from(win.document.querySelectorAll(`${HERO}, ${DELTA}`))) {
      const text = (el.textContent ?? "").trim();
      if (text && seen[seen.length - 1] !== text) seen.push(text);
    }
  };
  const Observer = (win as unknown as { MutationObserver: typeof MutationObserver }).MutationObserver;
  new Observer(look).observe(win.document, { childList: true, subtree: true, characterData: true });
  return seen;
}

function onlyTheFinalFigure(seen: () => string[]): void {
  cy.get(HERO, { timeout: 60000 }).filter(":visible").should("contain.text", ",");
  // the wrong figure's count-up ran for about two seconds after the first one
  cy.wait(2500);
  cy.get(HERO).filter(":visible").invoke("text").then((last) => {
    const figures = seen().filter((text) => text !== "–");
    expect(figures, "every figure shown on the way in").to.deep.equal([last.trim()]);
  });
}

describe("the calculator's opening", () => {
  it("shows only the final damage on a direct load", () => {
    let seen: string[] = [];
    const opts = v3(1, {}, true);
    cy.visit("/", {
      onBeforeLoad(win) {
        opts.onBeforeLoad(win);
        seen = collect(win);
      },
    });
    onlyTheFinalFigure(() => seen);
  });

  it("shows only the final damage coming from the inventory", () => {
    let seen: string[] = [];
    cy.visit("/inventory", v3(1, {}, true));
    cy.get(".inventory__content", { timeout: 60000 }).should("be.visible");
    cy.window().then((win) => {
      seen = collect(win);
    });
    cy.get('.nav-rail a[href="/"]').filter(":visible").last().click();
    onlyTheFinalFigure(() => seen);
  });

  it("comes back to the section and scroll it was left on, after a page change and a reload", () => {
    cy.viewport(1440, 900);
    cy.visit("/?screen=echoes", v3(1, {}, true));
    cy.get(ECHO, { timeout: 60000 }).should("be.visible");
    cy.get(".calculations__screens").should(($el) => {
      $el[0]!.scrollTop = 300;
      expect($el[0]!.scrollTop, "scrolled").to.equal(300);
    });
    cy.window().its("sessionStorage").invoke("getItem", "wtplus:calculator:place").should("contain", '"panel":300');
    cy.get('.nav-rail a[href="/inventory"]').filter(":visible").first().click();
    cy.get(".inventory__content", { timeout: 60000 }).should("be.visible");
    cy.go("back");
    const back = () => {
      cy.get(ECHO, { timeout: 60000 }).should("exist").and(($el) => expect($el[0]!.getClientRects().length, "Echoes is showing").to.be.greaterThan(0));
      cy.get(".calculations__screens").should(($el) => expect($el[0]!.scrollTop).to.be.closeTo(300, 2));
    };
    back();
    cy.reload();
    back();
    // a link still wins
    cy.visit("/?screen=weapon");
    cy.get("[data-test-workspace-weapon-equipped]", { timeout: 60000 }).should("be.visible");
  });

  // a few quick switches and back left the bar on one skill in place of the team's rotation, until a reload (ownRotations.ts)
  it("keeps the rotation as its headline after quick switches to other resonators and back", () => {
    cy.viewport(1440, 900);
    cy.visit("/", v3(1, {}, true));
    const TARGET = "[data-test-live-result-bar-label]"; // a phone shows it on a button of its own
    const rotation = () => cy.get(TARGET).filter(":visible").should("contain.text", "Rexlent's Fleurdelys Rotation");
    cy.get(HERO, { timeout: 60000 }).filter(":visible").should("contain.text", ",");
    rotation();
    cy.wait(1500); // the figure's own count-up
    cy.get(HERO).filter(":visible").invoke("text").then((before) => {
      cy.window().then(async (win) => {
        type App = { __vue_app__: { config: { globalProperties: { $pinia: { _s: Map<string, { setActiveCharacter: (name: string) => void }> } } } } };
        const root = Array.from(win.document.querySelectorAll("*")).find((el) => "__vue_app__" in el) as unknown as App;
        const store = root.__vue_app__.config.globalProperties.$pinia._s.get("character")!;
        for (const name of ["Galbrena", "Zani", "Augusta", "Cartethyia"]) {
          store.setActiveCharacter(name);
          await new Promise((next) => setTimeout(next, 40));
        }
      });
      cy.wait(2500);
      rotation();
      cy.get(HERO).filter(":visible").should("have.text", before);
    });
  });

  it("asks before Reset takes an echo off", () => {
    cy.viewport(1440, 900);
    cy.visit("/?screen=echoes", v3(1, {}, true));
    cy.get(HERO, { timeout: 60000 }).filter(":visible").should("contain.text", ",");
    const empty = `${ECHO} .echo__item__image--empty`;
    cy.get(empty).should("not.exist");
    pressUntilOpen(`${ECHO} [data-test-echo-item-reset]`, "dialog[open]:contains('Take ')");
    cy.get("dialog[open]").contains("button", "Cancel").click();
    cy.get(empty).should("not.exist");
    pressUntilOpen(`${ECHO} [data-test-echo-item-reset]`, "dialog[open]:contains('Take ')");
    cy.get("dialog[open]").contains("button", "Take off").click();
    cy.get(empty, { timeout: 15000 }).should("exist");
  });

  it("cuts long skill texts on a phone, and opens one without switching its buff", () => {
    cy.viewport(412, 915);
    cy.visit("/?screen=character", v3(1.3, {}, true));
    const MORE = ".screen--character [data-test-workspace-buff-card] .plus-clamp__more";
    cy.get(MORE, { timeout: 60000 }).first().parent().as("card");
    cy.get("@card").find("[data-plus-clamp]").then(($text) => {
      const cut = $text[0]!.clientHeight;
      cy.get("@card").find("input[type=checkbox]").invoke("prop", "checked").then((was) => {
        cy.get("@card").find(".plus-clamp__more").click();
        cy.get("@card").find(".plus-clamp__more").should("have.attr", "aria-expanded", "true").and("have.text", "Show less");
        cy.get("@card").find("[data-plus-clamp]").should(($open) => expect($open[0]!.clientHeight).to.be.greaterThan(cut));
        cy.get("@card").find("input[type=checkbox]").invoke("prop", "checked").should("equal", was);
      });
    });
  });

  it("keeps Tab inside the Damage sheet, and gives focus back on Escape", () => {
    cy.viewport(412, 915);
    cy.visit("/", v3(1.3, {}, true));
    cy.get(HERO, { timeout: 60000 }).filter(":visible").should("contain.text", ",");
    pressUntilOpen("[data-test-live-result-bar-sheet-open]", ".command-sheet");
    for (let i = 0; i < 14; i++) {
      cy.press(Cypress.Keyboard.Keys.TAB);
      cy.document().should((doc) => expect(doc.activeElement?.closest(".command-sheet"), `Tab ${i + 1}`).to.not.equal(null));
    }
    cy.focused().type("{esc}", { force: true });
    cy.get(".command-sheet").should("not.exist");
    cy.focused().should("have.attr", "data-test-live-result-bar-sheet-open");
  });

  it("closes the Damage sheet on Back, and stays on the calculator", () => {
    cy.viewport(412, 915);
    cy.visit("/today", v3(1.3, {}, true));
    cy.get('[data-test-nav-bottom-bar] a[href="/"]', { timeout: 60000 }).filter(":visible").click();
    cy.get(HERO, { timeout: 60000 }).filter(":visible").should("contain.text", ",");
    pressUntilOpen("[data-test-live-result-bar-sheet-open]", ".command-sheet");
    cy.go("back");
    cy.get(".command-sheet").should("not.exist");
    cy.get(HERO).filter(":visible").should("contain.text", ",");
    cy.location("pathname").should("eq", "/");
    // the next Back is the page's own
    cy.go("back");
    cy.location("pathname", { timeout: 30000 }).should("eq", "/today");
  });
});
