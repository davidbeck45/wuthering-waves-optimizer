// Wuthering Tools+ batch 21 (lane journeys, J9): with /echo-lab open on the Re-roll tab for one character, a second link
// to `?tab=reroll&character=<another>` (the assistant's answer links, a drawer's "Re-roll advisor" reached while the
// page is up) shows that character. The page read `character` once, at setup: the tab moved and the character stayed.
// The Echo Lab fixture is public data only (Cartethyia, Galbrena, Zani, a weaponless Augusta).
import * as fixtureModule from "../../src/sim/echoLab/__fixtures__/echoLabAccount.json";

type Account = { characters: Record<string, unknown>; echoes: unknown[]; equipped: Record<string, unknown> };
const fixture = ((fixtureModule as unknown as { default?: Account }).default ?? fixtureModule) as unknown as Account;
const RUN = { timeout: 60000 };

const seed = {
  onBeforeLoad(win: Window) {
    win.sessionStorage.clear();
    win.localStorage.setItem("character", JSON.stringify({ characters: fixture.characters, activeCharacter: "Cartethyia" }));
    win.localStorage.setItem("inventory", JSON.stringify({ echoes: fixture.echoes, equipped: fixture.equipped, echoPresets: [], equippedPresets: {} }));
    const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
    settings.config = { ...settings.config, useClassicUi: false };
    win.localStorage.setItem("settings", JSON.stringify(settings));
  },
};

describe("Echo Lab follows a second link to another character", () => {
  it("moves the Re-roll tab to the character the new address names", () => {
    cy.viewport(1440, 900);
    cy.visit("/echo-lab?tab=reroll&character=Galbrena", seed);
    cy.get('[data-test-echo-lab-reroll-character="Galbrena"]', RUN).should("have.attr", "aria-pressed", "true");
    // an in-app link while the page is up: the router moves, the page is not mounted again
    cy.window().then((win) => {
      const app = (win.document.querySelector("#wt-app") as unknown as { __vue_app__: { config: { globalProperties: { $router: { push(to: string): Promise<unknown> } } } } }).__vue_app__;
      void app.config.globalProperties.$router.push("/echo-lab?tab=reroll&character=Zani");
    });
    cy.get('[data-test-echo-lab-reroll-character="Zani"]').should("have.attr", "aria-pressed", "true");
    cy.location("search").should("eq", "?tab=reroll&character=Zani");
  });
});
