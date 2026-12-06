// Wuthering Tools+: what plus adds to Ryan's calculator (`/`) from outside his files: src/sim/ui/screens/calculator.css
// and the installs in src/sim/calculator/ (batch 21, the calculator lane). Phone checks run in the v3 UI at 130 % text,
// 412 and 360 px wide, as on David's phone.

import * as echoLabModule from "../../src/sim/echoLab/__fixtures__/echoLabAccount.json";

type LabAccount = { characters: Record<string, unknown>; echoes: Array<{ echoId: string }>; equipped: Record<string, unknown> };
// Cypress's webpack hands JSON over as the module itself (no default export)
const lab = ((echoLabModule as unknown as { default?: LabAccount }).default ?? echoLabModule) as unknown as LabAccount;

const PHONES = [
  [412, 915],
  [360, 780],
] as const;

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

const PICKER_OPEN = "dialog.app-modal[open] [data-test-character-browse-select]";

describe("plus on Ryan's calculator", () => {
  // calc-03: the v3 character picker was one card per row below 640 px (65 cards, a 26,564 px list)
  it("shows two characters per row in the v3 character picker on a phone", () => {
    for (const [width, height] of PHONES) {
      cy.viewport(width, height);
      cy.visit("/", v3(1.3, { characterBrowserView: "grid" }));
      pressUntilOpen('[title="Choose a different character"]', PICKER_OPEN);
      cy.get(PICKER_OPEN).should(($buttons) => {
        expect($buttons.length, "characters listed").to.be.greaterThan(2);
        const first = $buttons[0]!.getBoundingClientRect();
        const second = $buttons[1]!.getBoundingClientRect();
        expect(second.top, `the second card shares the first card's row at ${width}`).to.be.closeTo(first.top, 2);
        expect(second.left, `the second card sits right of the first at ${width}`).to.be.greaterThan(first.right);
        const body = $buttons[0]!.closest(".app-modal__body") as HTMLElement;
        expect(body.scrollWidth, `no sideways scroll at ${width}`).to.be.at.most(body.clientWidth);
        // every card's content stays inside its card (the status and the Build Score badge)
        for (const card of Array.from(body.querySelectorAll<HTMLElement>(".character__item")).slice(0, 4)) {
          const box = card.getBoundingClientRect();
          for (const part of Array.from(card.querySelectorAll<HTMLElement>(".badge, .app-rich-select__trigger"))) {
            const r = part.getBoundingClientRect();
            expect(r.left, `inside the card at ${width}`).to.be.at.least(box.left - 0.5);
            expect(r.right, `inside the card at ${width}`).to.be.at.most(box.right + 0.5);
          }
        }
      });
    }
  });

  // calc-08, calc-09: on a phone the echo picker opened with its filters taking half the sheet (the first echo at
  // y 1,073 in a 915 px screen). First time: filters closed. Ryan's inventory order stays on a phone (scoring every
  // echo takes seconds there and the list would re-order under the finger), and the closed panel is a default of
  // this device, not a stored choice: it is gone again once the picker closes.
  it("opens the echo picker on a phone with the first echo on screen, in inventory order, and stores no default", () => {
    cy.viewport(412, 915);
    cy.visit("/?screen=echoes", v3(1.3, {}, true));
    const BROWSE = "[data-test-echo-item-browse]";
    const OPEN = "dialog.app-modal[open]";
    pressUntilOpen(BROWSE, `${OPEN} [data-test-workspace-echoes-browser-impact]`);
    // every check in one retried block that presses again if the dialog went away with the thrown-away mount
    let pressedAt = Date.now();
    cy.get("body", { timeout: 60000 }).should(($body) => {
      if (!$body.find(`${OPEN} [data-test-workspace-echoes-browser-list]`).length && Date.now() - pressedAt > 3000) {
        pressedAt = Date.now();
        ($body.find(BROWSE).filter(":visible")[0] as HTMLElement | undefined)?.click();
      }
      const sort = $body.find(`${OPEN} [data-test-workspace-echoes-browser-sort]`)[0] as HTMLSelectElement | undefined;
      expect(sort?.value, "the echo picker's sort").to.equal("default");
      const first = $body.find(`${OPEN} [data-test-workspace-echoes-browser-use]`)[0];
      expect(first, "an echo listed").to.exist;
      expect(first!.getBoundingClientRect().bottom, "the first Use echo button is on screen").to.be.at.most(915);
      // calc-04: once the badges are in, the list says what they are
      const list = $body.find(`${OPEN} [data-test-workspace-echoes-browser-list]`)[0]!;
      expect(getComputedStyle(list, "::before").content, "the badges' caption").to.contain(
        "how the damage at the top of the page changes",
      );
    });
    cy.get("[data-test-workspace-echoes-browser-close]").filter(":visible").first().click();
    cy.get(OPEN).should("not.exist");
    cy.window().should((win) => {
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      expect(settings.config?.filterPanelsOpen?.["workspace-echoes"], "no stored default").to.equal(undefined);
      expect(settings.config?.characterFilters?.Cartethyia?.echoBrowser, "no stored sort").to.equal(undefined);
    });
  });

  // On a desktop the echo picker starts sorted by damage impact; until every echo is scored the list is held, so it
  // never re-orders under a press.
  it("holds the desktop echo picker's list until its impact sort is done", () => {
    cy.viewport(1440, 900);
    cy.visit("/?screen=echoes", v3(1, {}, true));
    const BROWSE = "[data-test-echo-item-browse]";
    const OPEN = "dialog.app-modal[open]";
    pressUntilOpen(BROWSE, `${OPEN} [data-test-workspace-echoes-browser-list]`);
    const seen: string[] = [];
    let pressedAt = Date.now();
    cy.get("body", { timeout: 60000 }).should(($body) => {
      // the dialog may go away with the calculator's thrown-away first mount: press again
      if (!$body.find(`${OPEN} [data-test-workspace-echoes-browser-sort]`).length && Date.now() - pressedAt > 3000) {
        pressedAt = Date.now();
        ($body.find(BROWSE).filter(":visible")[0] as HTMLElement | undefined)?.click();
      }
      const list = $body.find(`${OPEN} [data-test-workspace-echoes-browser-list]`)[0];
      if (list && getComputedStyle(list).visibility === "visible") {
        const sort = $body.find(`${OPEN} [data-test-workspace-echoes-browser-sort]`)[0] as HTMLSelectElement;
        const loading = $body.find("[data-test-workspace-echoes-browser-impact-loading]").length > 0;
        seen.push(`${sort.value}:${loading}`);
      }
      expect($body.find(`${OPEN} [data-test-workspace-echoes-browser-impact]`).length, "badges in").to.be.greaterThan(0);
      expect($body.find("[data-test-workspace-echoes-browser-impact-loading]").length, "estimate done").to.equal(0);
    });
    cy.then(() => {
      // every moment the list could be pressed, it was already in its final, impact order
      expect(seen.filter((s) => s !== "impact:false"), "shown before it was sorted").to.deep.equal([]);
    });
  });

  it("keeps a saved echo-picker sort and an opened filter panel", () => {
    cy.viewport(412, 915);
    const saved = {
      filterPanelsOpen: { "workspace-echoes": true },
      characterFilters: { Cartethyia: { echoBrowser: { sortBy: "default" } } },
    };
    cy.visit("/?screen=echoes", v3(1.3, saved, true));
    pressUntilOpen("[data-test-echo-item-browse]", "dialog.app-modal[open] [data-test-workspace-echoes-browser-sort]");
    cy.get("dialog.app-modal[open] [data-test-workspace-echoes-browser-sort]", { timeout: 30000 }).should("have.value", "default");
    cy.get("dialog.app-modal[open] [data-test-workspace-echoes-browser-sort]").should("be.visible");
  });

  // calc-06: the phone header's "Change target and damage type" was a 13 px tall tap target
  it("gives the phone header's target trigger a finger-sized press area that leaves its neighbours alone", () => {
    for (const [width, height] of PHONES) {
      cy.viewport(width, height);
      cy.visit("/", v3(1.3));
      cy.get(".command-bar [data-test-live-result-bar-target-trigger]", { timeout: 30000 }).should(($t) => {
        const trigger = $t.filter(":visible")[0]!;
        const doc = trigger.ownerDocument;
        const r = trigger.getBoundingClientRect();
        const hits = (x: number, y: number) => trigger.contains(doc.elementFromPoint(x, y));
        expect(hits(r.left + r.width / 2, r.top - 10), `10 px above it at ${width}`).to.equal(true);
        expect(hits(r.left + r.width / 2, r.bottom + 10), `10 px below it at ${width}`).to.equal(true);
        const sheet = doc.querySelector<HTMLElement>('.command-bar [aria-label="Damage settings and stats"]');
        if (sheet && sheet.offsetParent) {
          const b = sheet.getBoundingClientRect();
          expect(sheet.contains(doc.elementFromPoint(b.left + 2, b.top + b.height / 2)), `the sheet button's edge at ${width}`).to.equal(true);
        }
      });
    }
  });
});
