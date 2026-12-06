// Wuthering Tools+ (batch 21, responsive-03): the inventory's pager stays one row on a phone at 130 % text and fits the
// page at 160 % on a desktop (ui/screens/inventory.css drops First and Last where its row has under 30rem).
import * as fixtureModule from "../../src/sim/echoLab/__fixtures__/echoLabAccount.json";

type Account = { characters: Record<string, unknown>; echoes: Array<{ echoId: string }>; equipped: Record<string, unknown> };
const fixture = ((fixtureModule as unknown as { default?: Account }).default ?? fixtureModule) as unknown as Account;

function seed(fontScale: number) {
  return {
    onBeforeLoad(win: Window) {
      const echoes = [...fixture.echoes];
      for (let i = 0; echoes.length < 200; i++) echoes.push({ ...fixture.echoes[i % fixture.echoes.length]!, echoId: `copy${i}` });
      win.localStorage.setItem("character", JSON.stringify({ characters: fixture.characters, activeCharacter: "Cartethyia" }));
      win.localStorage.setItem("inventory", JSON.stringify({ echoes, equipped: fixture.equipped, echoPresets: [], equippedPresets: {} }));
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false };
      win.localStorage.setItem("settings", JSON.stringify(settings));
    },
    onLoad(win: Window) {
      const style = win.document.createElement("style");
      style.textContent = `html { font-size: ${fontScale * 100}%; }`;
      win.document.head.appendChild(style);
    },
  };
}

describe("the inventory's pager", () => {
  for (const [width, height, scale] of [
    [412, 915, 1.3],
    [360, 780, 1.3],
    [412, 915, 1.6],
    [1440, 900, 1.6],
  ] as const) {
    it(`is one row inside the page at ${width} px and ${scale * 100} % text`, () => {
      cy.viewport(width, height);
      cy.visit("/inventory", seed(scale));
      cy.get(".echoes__list__pagination .join", { timeout: 30000 }).first().should(($join) => {
        const buttons = [...$join[0]!.querySelectorAll<HTMLElement>("button")].filter((b) => b.getClientRects().length);
        expect(buttons.length, "the pager shows its buttons").to.be.at.least(5);
        const tops = new Set(buttons.map((b) => Math.round(b.getBoundingClientRect().top)));
        expect(tops.size, "one row").to.equal(1);
        for (const b of buttons) expect(b.getBoundingClientRect().right, "inside the screen").to.be.at.most(width);
      });
      cy.document().then((doc) => {
        expect(doc.documentElement.scrollWidth, "no sideways scroll").to.be.at.most(doc.documentElement.clientWidth);
      });
    });
  }
});
