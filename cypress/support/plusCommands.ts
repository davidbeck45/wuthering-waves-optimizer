// Wuthering Tools+: plus-side test commands. Ryan's own commands (commands.ts) stay as they are upstream; this file
// adds new ones, and lets Ryan's two that pick a resonator wait until the calculator is on that one.

// `/my-rankings` scores the roster progressively: each character's row lands as it is scored, and the status tile
// reads "live" when the whole run is done. Wait for the row, or for a run that ended without it, and say which.
Cypress.Commands.add("myRankingsRow", (id: string) => {
  const row = `[data-test-my-rankings-row="${id}"]`;
  cy.location("pathname").should("eq", "/my-rankings");
  cy.get(`${row}, [data-test-my-rankings-status][data-status="live"], [data-test-my-rankings-empty], [data-test-my-rankings-error]`, {
    timeout: 120000,
  }).should("exist");
  cy.get("[data-test-my-rankings]").then(($page) => {
    const status = $page.find("[data-test-my-rankings-status]");
    const why = [
      `status ${status.attr("data-status") ?? "missing"} (${(status[0]?.innerText ?? "").replace(/\s+/g, " ").trim()})`,
      $page.find("[data-test-my-rankings-empty]").length ? "the empty state (no character set up)" : "",
      $page.find(".alert-error").text().trim(),
    ].filter(Boolean);
    expect($page.find(row).length, `the ${id} row on /my-rankings — ${why.join("; ")}`).to.be.greaterThan(0);
  });
  return cy.get(row);
});

// The calculator stays on the resonator it shows until the picked one's file is here (src/sim/calculator/pickedKit.ts). A
// person sees whose page it is before the next press; a spec presses within milliseconds, on the page of the one before,
// whenever the file takes a moment (a busy machine, a cold dev server). The store names the new one as the page goes over.
export function calculatorIsOn(key: string): void {
  type App = { __vue_app__?: { config: { globalProperties: { $pinia: { _s: Map<string, { activeCharacter: string }> } } } } };
  cy.window({ log: false }).should((win) => {
    const app = (win.document.querySelector("#wt-app") as unknown as App | null)?.__vue_app__;
    expect(app?.config.globalProperties.$pinia._s.get("character")?.activeCharacter, "the calculator's resonator").to.eq(key);
  });
}
Cypress.Commands.overwrite("selectWorkspaceCharacter", (pick, key) => {
  pick(key);
  calculatorIsOn(key);
});
Cypress.Commands.overwrite("richSelect", (pick, selector, value, options) => {
  pick(selector, value, options);
  if (selector === "[data-test-character-select]") calculatorIsOn(value);
});

// Saved results (src/sim/persist): the heavy pages keep their last result in IndexedDB, which Cypress's test isolation
// does not clear (it clears cookies, localStorage and sessionStorage). Without this, a spec would open on a result an
// earlier test scored and never show "Scoring". The spec runs on the app's origin, so it can delete the app's database;
// the app lets go of its connection on `versionchange`, and a delete still blocked after 5 s is left to the next test.
export const SAVED_RESULTS_DB = "wtplus-results";
export function deleteSavedResults(): Cypress.Chainable<string> {
  return cy.wrap(
    new Promise<string>((resolve) => {
      const timer = setTimeout(() => resolve("timeout"), 5000);
      const done = (how: string) => () => {
        clearTimeout(timer);
        resolve(how);
      };
      try {
        const r = window.indexedDB.deleteDatabase(SAVED_RESULTS_DB);
        r.onsuccess = done("deleted");
        r.onerror = done("error");
      } catch {
        done("unavailable")();
      }
    }),
    { log: false, timeout: 10000 },
  );
}
// A 1 x 1 transparent PNG: what an icon from an outside host is in a test.
const PIXEL_PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
const pixel = (): ArrayBuffer => Uint8Array.from(atob(PIXEL_PNG), (c) => c.charCodeAt(0)).buffer;

beforeEach(() => {
  deleteSavedResults();
  // The calculator's character data hotlinks about 1,100 skill and sequence icons from api.encore.moe. On 2026-11-28
  // that host answered 522 after 20 s a request: the calculator page's load event took 65 s, and every spec that
  // visits "/" timed out waiting for it (shell.cy.ts, twice in a row, on code that had passed minutes before). A spec
  // must not hang on an outside host: e2e.ts stubs the fonts for the same reason. A spec's own intercept still wins.
  cy.intercept("https://api.encore.moe/**", {
    statusCode: 200,
    headers: { "content-type": "image/png", "access-control-allow-origin": "*", "cache-control": "no-store" },
    body: pixel(),
  });
  // The game-data feed (src/sim/gameData) is that site's API, on a second host and a third for images. A spec never
  // reaches it either: its images are the pixel, and its JSON is a 503 at once on both hosts — the feed being down,
  // which is the state every page must work in (it falls back to what the build ships). A spec about the feed
  // registers its own answer from src/sim/gameData/__fixtures__ (a later intercept wins over these).
  for (const host of ["https://api-v2.encore.moe/resource/**", "https://s3-storage-api.encore.moe/**"]) {
    cy.intercept(host, {
      statusCode: 200,
      headers: { "content-type": "image/png", "access-control-allow-origin": "*", "cache-control": "no-store" },
      body: pixel(),
    });
  }
  for (const api of ["https://api-v2.encore.moe/api/**", "https://api.encore.moe/en/**"]) {
    cy.intercept(api, { statusCode: 503, headers: { "access-control-allow-origin": "*", "cache-control": "no-store" }, body: "" });
  }
});

// Cypress's own extension point. The base no-unused-vars rule does not read TS type declarations (the namespace and
// the parameter name trip it, as in Ryan's cypress/e2e/e2e.d.ts); this repo's ESLint has no @typescript-eslint rules.
/* eslint-disable no-unused-vars */
declare global {
  namespace Cypress {
    interface Chainable {
      myRankingsRow(id: string): Chainable<JQuery<HTMLElement>>;
    }
  }
}
/* eslint-enable no-unused-vars */

export {};
