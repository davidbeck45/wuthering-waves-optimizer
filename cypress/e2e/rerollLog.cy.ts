// Wuthering Tools+ Echo Lab › Transducers: the re-roll log (batch 8). In the v3 UI on the public Echo Lab fixture: log a
// kept re-roll from a row, the echo's lines change in the inventory and the ranking reads again with them, Undo puts
// them back; a discarded one changes nothing but the log; remove an entry; nothing past the right edge at 412 and
// 360 px with 130 % text.
import * as fixtureModule from "../../src/sim/echoLab/__fixtures__/echoLabAccount.json";

type Account = { characters: Record<string, unknown>; echoes: Array<Record<string, any>>; equipped: Record<string, unknown> };
const fixture = ((fixtureModule as unknown as { default?: Account }).default ?? fixtureModule) as unknown as Account;
const RUN = { timeout: 120000 };
const LOG_KEY = "wtplus:echoLab:rerollLog";

function seed(fontScale?: number, log?: unknown) {
  return {
    onBeforeLoad(win: Window) {
      win.sessionStorage.clear();
      win.localStorage.setItem("character", JSON.stringify({ characters: fixture.characters, activeCharacter: "Cartethyia" }));
      win.localStorage.setItem("inventory", JSON.stringify({ echoes: fixture.echoes, equipped: fixture.equipped, echoPresets: [], equippedPresets: {} }));
      win.localStorage.removeItem(LOG_KEY);
      if (log) win.localStorage.setItem(LOG_KEY, JSON.stringify(log));
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false };
      win.localStorage.setItem("settings", JSON.stringify(settings));
    },
    onLoad(win: Window) {
      if (!fontScale) return;
      const style = win.document.createElement("style");
      style.textContent = `html { font-size: ${fontScale * 100}%; }`;
      win.document.head.appendChild(style);
    },
  };
}

/** the run is done: "N of N echoes read", nothing running */
function waitForRun(): void {
  cy.get("[data-test-tdx-progress]", RUN).should(($p) => {
    const m = $p.text().match(/(\d+) of (\d+) echoes read/);
    expect(m, $p.text()).to.not.equal(null);
    expect(m![1]).to.eq(m![2]);
    expect($p.attr("data-running")).to.eq("no");
  });
}

/** the echo's five substat types as the inventory store has them in localStorage */
const typesIn = (win: Window, echoId: string): string[] => {
  const inv = JSON.parse(win.localStorage.getItem("inventory") ?? "{}");
  const echoes = typeof inv.echoes === "string" ? JSON.parse(inv.echoes) : inv.echoes;
  const e = (echoes as any[]).find((x) => x.echoId === echoId);
  return [1, 2, 3, 4, 5].map((n) => e?.[`echoSubStatsType${n}`]);
};
const storedTypes = (echoId: string): Cypress.Chainable<string[]> => cy.window().then((win) => typesIn(win, echoId));
/** The same read, taken again until it holds. The write comes a moment after the press (the sheet's `close` event, then
 *  the store's own save), and `storedTypes(id).should(...)` would try again on the one array it was handed: on a slow
 *  runner the first read is the old lines and no retry can see the new ones (red on 2026-12-06 under load). */
const storedTypesShould = (echoId: string, check: (types: string[]) => void): void => {
  cy.window().should((win) => check(typesIn(win, echoId)));
};

/** opens the first row's sheet and fills every re-rolled line with the first stat offered and its third value */
function logFirstRow(result: "kept" | "discarded"): Cypress.Chainable<string> {
  return cy
    .get("[data-test-tdx-row] [data-test-rlog-open]", RUN)
    .first()
    .then(($b) => {
      const echoId = $b.attr("data-test-rlog-echo")!;
      cy.wrap($b).click();
      cy.get("[data-test-rlog-sheet][open]").should("have.length", 1);
      cy.get("[data-test-rlog-sheet][open] [data-test-rlog-line]").each(($l) => {
        const f = $l.attr("data-test-rlog-line");
        cy.get(`[data-test-rlog-sheet][open] [data-test-rlog-stat='${f}']`).select(1);
        cy.get(`[data-test-rlog-sheet][open] [data-test-rlog-value='${f}']`).select(2);
      });
      cy.get(`[data-test-rlog-sheet][open] [data-test-rlog-save='${result}']`).should("not.be.disabled").click();
      cy.get("[data-test-rlog-sheet][open] [data-test-rlog-done]", RUN).should("contain.text", "Logged");
      cy.get("[data-test-rlog-sheet][open] [data-test-rlog-measured]").should("contain.text", "rotation damage");
      return cy.wrap(echoId);
    });
}

describe("Echo Lab › Transducers: the re-roll log", () => {
  it("logs a kept re-roll: the echo takes the new lines, the ranking reads again with them, Undo puts them back", () => {
    cy.visit("/echo-lab?tab=transducers", seed());
    waitForRun();
    cy.get("[data-test-rlog-empty]").should("be.visible");
    logFirstRow("kept").then((echoId) => {
      storedTypes(echoId).then((before) => {
        cy.get("[data-test-rlog-sheet][open] [data-test-rlog-will-write]").should("be.visible");
        cy.get("[data-test-rlog-sheet][open] [data-test-rlog-close]").click();
        cy.get("[data-test-rlog-sheet][open]").should("not.exist");
        storedTypesShould(echoId, (after) => expect(after).to.not.deep.equal(before));
        // the account changed: the Echo Lab reads it again by itself
        waitForRun();
        cy.get(`[data-test-tdx-row] [data-test-rlog-open][data-test-rlog-echo='${echoId}']`).should("exist");
        cy.get("[data-test-rlog-entry]").should("have.length", 1);
        cy.get("[data-test-rlog-entry-result]").should("contain.text", "Kept the new lines");
        cy.get("[data-test-rlog-spent]").should("contain.text", "over 1 try");
        cy.get("[data-test-rlog-entry-undo]").click();
        storedTypesShould(echoId, (back) => expect(back).to.deep.equal(before));
        waitForRun();
        cy.get("[data-test-rlog-entry-result]").should("contain.text", "undone");
        cy.get("[data-test-rlog-entry-undo]").should("not.exist");
      });
    });
  });

  // the echo takes the new lines with the sheet's close report, a moment after the closing (shell/staleClose.ts): opened
  // again before it, the log said "kept" and the echo kept its old lines
  it("writes a kept re-roll though the sheet is opened again in the moment it closes", () => {
    cy.visit("/echo-lab?tab=transducers", seed());
    waitForRun();
    logFirstRow("kept").then((echoId) => {
      storedTypes(echoId).then((before) => {
        cy.get("[data-test-rlog-sheet][open]").then(($sheet) => {
          const sheet = $sheet[0] as HTMLDialogElement;
          const again = sheet.parentElement!.querySelector<HTMLElement>("[data-test-rlog-open]")!;
          sheet.close();
          again.click();
        });
        storedTypesShould(echoId, (after) => expect(after).to.not.deep.equal(before));
      });
    });
  });

  it("logs a discarded re-roll: nothing changes but the log; an entry can be removed", () => {
    cy.visit("/echo-lab?tab=transducers", seed());
    waitForRun();
    logFirstRow("discarded").then((echoId) => {
      storedTypes(echoId).then((before) => {
        cy.get("[data-test-rlog-sheet][open] [data-test-rlog-will-write]").should("not.exist");
        cy.get("[data-test-rlog-sheet][open]").trigger("keydown", { key: "Escape" });
        cy.get("[data-test-rlog-sheet][open]").should("not.exist");
        cy.get("[data-test-rlog-entry]").should("have.length", 1);
        cy.get("[data-test-rlog-entry-result]").should("contain.text", "Discarded");
        storedTypesShould(echoId, (after) => expect(after).to.deep.equal(before));
        cy.get("[data-test-tdx-progress]").should("have.attr", "data-running", "no");
        cy.window().should((win) => expect(JSON.parse(win.localStorage.getItem(LOG_KEY)!).entries[0].written).to.eq(false));
        cy.get("[data-test-rlog-entry-remove]").click();
        cy.get("[data-test-rlog-entry]").should("not.exist");
        cy.get("[data-test-rlog-empty]").should("be.visible");
        cy.window().then((win) => expect(JSON.parse(win.localStorage.getItem(LOG_KEY)!).entries).to.have.length(0));
        // read once more at the end: "equal to before" holds on its first read, and a wrong write would come with the
        // sheet's close event, a moment after the sheet closed
        storedTypesShould(echoId, (late) => expect(late).to.deep.equal(before));
      });
    });
  });

  const LOGGED = {
    v: 1,
    entries: [
      {
        id: "seeded",
        at: Date.UTC(2026, 10, 27),
        characterId: "Cartethyia",
        slot: 0,
        echoId: "xtbwqikno2",
        echo: "ReminiscenceFleurdelys",
        before: [
          { field: 1, key: "HP", value: 8.6 },
          { field: 2, key: "CritRate", value: 10.5 },
          { field: 3, key: "HP_FLAT", value: 470 },
          { field: 4, key: "ResonanceLiberationDMGBonus", value: 9.4 },
          { field: 5, key: "CritDMG", value: 18.6 },
        ],
        keptFields: [2, 5],
        after: [
          { field: 1, key: "HeavyAttackDMGBonus", value: 10.1 },
          { field: 2, key: "CritRate", value: 10.5 },
          { field: 3, key: "ResonanceSkillDMGBonus", value: 8.6 },
          { field: 4, key: "DEF_FLAT", value: 50 },
          { field: 5, key: "CritDMG", value: 18.6 },
        ],
        result: "discarded",
        cost: 1,
        advice: { pImprove: 0.3, expectedGain: 0.012, canRepeat: true },
        measured: 0.004,
        written: false,
      },
    ],
  };

  for (const [width, height] of [
    [412, 915],
    [360, 800],
  ] as const) {
    it(`stays inside a ${width} px phone with 130 % text: the sheet and the log`, () => {
      cy.viewport(width, height);
      cy.visit("/echo-lab?tab=transducers", seed(1.3, LOGGED));
      waitForRun();
      const inside = (scope: string): void => {
        cy.document().then((doc) => {
          expect(doc.documentElement.scrollWidth, "page width").to.be.at.most(doc.documentElement.clientWidth);
          const limit = doc.documentElement.clientWidth;
          const over = [...doc.querySelectorAll<HTMLElement>(`${scope} *`)].filter((el) => {
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.right > limit + 1;
          });
          expect(over.map((el) => `${el.tagName}.${el.className}`), `${scope}: past the right edge`).to.deep.equal([]);
        });
      };
      cy.get("[data-test-rlog-entry]").should("have.length", 1).scrollIntoView();
      inside("[data-test-rlog-section]");
      cy.get("[data-test-rlog-entry-remove]").each(($b) => expect($b[0].getBoundingClientRect().height).to.be.at.least(43.5));
      cy.get("[data-test-tdx-row] [data-test-rlog-open]").first().scrollIntoView();
      cy.get("[data-test-tdx-row] [data-test-rlog-open]").first().click();
      cy.get("[data-test-rlog-sheet][open] [data-test-rlog-line]").first().should("exist");
      inside("[data-test-rlog-sheet][open]");
      cy.get("[data-test-rlog-sheet][open]").find("[data-test-rlog-keep], select, [data-test-rlog-save]").each(($b) => expect($b[0].getBoundingClientRect().height).to.be.at.least(43.5));
      cy.get("[data-test-rlog-sheet][open]").trigger("keydown", { key: "Escape" });
      cy.get("[data-test-rlog-sheet][open]").should("not.exist");
      // focus goes back to the button that opened it
      cy.document().its("activeElement").should("have.attr", "data-test-rlog-open");
    });
  }
});
