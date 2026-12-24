// Wuthering Tools+ "Tuning one now?" (/echo-lab?tab=plan, batch 36): the echo in the player's hands, two presses a line, one
// answer. On phones at 130 % text: every button is big enough and inside the page, a reload and Back find the echo again,
// the last line can be taken back, and another tab's line is taken over. Seeded with the Echo Lab unit-test account.
import * as fixtureModule from "../../src/sim/echoLab/__fixtures__/echoLabAccount.json";

type Account = { characters: Record<string, unknown>; echoes: Array<{ echoId: string }>; equipped: Record<string, unknown> };
const fixture = ((fixtureModule as unknown as { default?: Account }).default ?? fixtureModule) as unknown as Account;

const RUN = { timeout: 60000 };
const KEY = "wtplus:echoLab:tuneNow";

function seed({ empty = false, theme }: { empty?: boolean; theme?: string } = {}) {
  return {
    onBeforeLoad(win: Window) {
      win.localStorage.setItem("character", JSON.stringify({ characters: empty ? {} : fixture.characters, activeCharacter: "Galbrena" }));
      win.localStorage.setItem("inventory", JSON.stringify({ echoes: empty ? [] : fixture.echoes, equipped: empty ? {} : fixture.equipped, echoPresets: [], equippedPresets: {} }));
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false, ...(theme ? { theme } : {}) };
      win.localStorage.setItem("settings", JSON.stringify(settings));
    },
    onLoad(win: Window) {
      const style = win.document.createElement("style");
      style.textContent = "html { font-size: 130%; }";
      win.document.head.appendChild(style);
    },
  };
}
const line = (stat: string, value: string): void => {
  cy.get(`[data-test-tune-now-stat="${stat}"]`).click();
  cy.get(`[data-test-tune-now-value="${value}"]`).click();
};
/** no line yet: which of the two it says depends on how good the echo worn is (tuneNow.ts HOPELESS) */
const START = /^(Tune the first line|Hardly worth starting)$/;
const open = (): void => {
  cy.get("[data-test-tune-now]", RUN).should("not.have.attr", "open");
  cy.get("[data-test-tune-now] > summary").click();
  cy.get("[data-test-tune-now-headline]", RUN).invoke("text").should("match", START);
};
const fits = (): void => {
  cy.document().then((doc) => {
    expect(doc.documentElement.scrollWidth, "page width").to.be.at.most(doc.documentElement.clientWidth);
    for (const b of doc.querySelectorAll<HTMLElement>("[data-test-tune-now] button, [data-test-tune-now] select")) {
      const box = b.getBoundingClientRect();
      if (!box.height) continue;
      expect(box.height, `${b.textContent?.trim().slice(0, 20)} height`).to.be.at.least(43.5);
      expect(b.scrollWidth, `${b.textContent?.trim()} fits`).to.be.at.most(b.clientWidth + 1);
    }
  });
};

describe("Tuning one now?", () => {
  for (const [width, height] of [[412, 915], [360, 780]] as const) {
    it(`answers every line with two presses at ${width} px and 130 % text`, () => {
      cy.viewport(width, height);
      cy.visit("/echo-lab?tab=plan", seed());
      open();
      fits();
      cy.get("[data-test-tune-now-why]").invoke("text").should("match", /^A new echo's chance to beat the one worn is .*%\.$/);
      cy.get('[data-test-tune-now-stat="DEF"]').click();
      fits();
      cy.get("[data-test-tune-now-value]").should("have.length", 8).first().click();
      cy.get("[data-test-tune-now-headline]").should("have.text", "Feed it");
      cy.get("[data-test-tune-now-why]").invoke("text").should("match", /^Its chance to beat the one worn is .*%, a new echo's is .*%\. At \+5 an echo needs .*%\.$/);
      cy.get('[data-test-tune-now-stat="DEF"]').should("be.disabled");
      // a slip of the thumb is taken back, and the good line says go on
      cy.get("[data-test-tune-now-back]").click();
      cy.get("[data-test-tune-now-headline]").invoke("text").should("match", START);
      line("CritRate", "10.5");
      line("CritDMG", "21");
      cy.get("[data-test-tune-now-headline]").should("have.text", "Go on");
      for (const [stat, value] of [["DEF", "8.1"], ["DEF_FLAT", "40"], ["HP_FLAT", "320"]]) line(stat!, value!);
      cy.get("[data-test-tune-now-headline]").invoke("text").should("match", /^(Equip it|Feed it)$/);
      cy.get("[data-test-tune-now-why]").should("contain.text", "damage than with the one worn.");
      cy.get("[data-test-tune-now-stat]").should("not.exist");
      cy.get("[data-test-tune-now-next]").click();
      cy.get("[data-test-tune-now-headline]").invoke("text").should("match", START);
      fits();
    });
  }

  it("keeps the echo over a reload and Back, and takes over another tab's line", () => {
    cy.viewport(412, 915);
    cy.visit("/echo-lab?tab=plan", seed({ theme: "light" }));
    open();
    cy.get("[data-test-tune-now-character]").select("Cartethyia");
    cy.get('[data-test-tune-now-slot="2"]').click();
    line("CritRate", "8.7");
    const kept = (): void => {
      cy.get("[data-test-tune-now]", RUN).should("have.attr", "open");
      cy.get("[data-test-tune-now-character]").should("have.value", "Cartethyia");
      cy.get('[data-test-tune-now-slot="2"]').should("have.attr", "aria-checked", "true");
      cy.get("[data-test-tune-now-lines] .is-open").should("have.length", 1).and("contain.text", "CR 8.7%");
      cy.get("[data-test-tune-now-headline]", RUN).should("exist");
    };
    cy.reload();
    kept();
    cy.window().then((win) => void (win.document.querySelector("#wt-app") as unknown as { __vue_app__: { config: { globalProperties: { $router: { push(to: string): void } } } } }).__vue_app__.config.globalProperties.$router.push("/today"));
    cy.location("pathname").should("eq", "/today");
    cy.get("[data-test-tune-now]").should("not.exist");
    cy.go("back");
    kept();
    cy.window().then((win) => {
      const before = win.localStorage.getItem(KEY)!;
      const saved = JSON.parse(before);
      const after = JSON.stringify({ ...saved, lines: [...saved.lines, { key: "ATK", value: 10.1 }] });
      win.localStorage.setItem(KEY, after);
      win.dispatchEvent(new win.StorageEvent("storage", { key: KEY, oldValue: before, newValue: after }));
    });
    cy.get("[data-test-tune-now-lines] .is-open").should("have.length", 2);
  });

  it("says what a better echo costs, with its sources", () => {
    cy.viewport(1440, 900);
    cy.visit("/echo-lab?tab=plan", seed());
    open();
    cy.get("[data-test-tune-now-cost] > summary").click();
    cy.get("[data-test-tune-now-cost-text]", RUN).invoke("text").should("match", /^About [\d,]+ Tuners for a better one(, whether you stop early or not| if you stop early, [\d,]+ if every try goes to \+25)\.$/);
    cy.get("[data-test-tune-now-cost] [data-test-echo-lab-cost-source] a").should("have.attr", "href").and("contain", "wutheringwaves.fandom.com");
    cy.get("[data-test-echo-lab-plan-fresh-cost]", RUN).first().should("contain.text", "Tuners for a better one");
  });

  it("is not offered without a build to beat", () => {
    cy.viewport(412, 915);
    cy.visit("/echo-lab?tab=plan", seed({ empty: true }));
    cy.get("[data-test-tune-now]").should("not.exist");
  });
});
