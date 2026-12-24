// Wuthering Tools+ Echo Lab's Transducers tab, the spare echoes section, in the v3 UI: nothing is read until the button
// is pressed, the press reads every candidate of the Echo Lab unit-test fixture (public data only), rows say what they
// are against, the tab's resonator filter applies to them, and the section stays inside a phone at 130 % text.
import * as fixtureModule from "../../src/sim/echoLab/__fixtures__/echoLabAccount.json";

type Account = { characters: Record<string, unknown>; echoes: Array<{ echoId: string }>; equipped: Record<string, unknown> };
const fixture = ((fixtureModule as unknown as { default?: Account }).default ?? fixtureModule) as unknown as Account;

const RUN = { timeout: 90000 };

function seed(fontScale?: number) {
  return {
    onBeforeLoad(win: Window) {
      win.sessionStorage.clear();
      win.localStorage.setItem("character", JSON.stringify({ characters: fixture.characters, activeCharacter: "Cartethyia" }));
      win.localStorage.setItem("inventory", JSON.stringify({ echoes: fixture.echoes, equipped: fixture.equipped, echoPresets: [], equippedPresets: {} }));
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

/** the spare read is done: "Read N of N spare echoes", nothing running */
function waitForSpares(): void {
  cy.get("[data-test-tdx-spare-progress]", RUN).should(($p) => {
    const m = $p.text().match(/Read (\d+) of (\d+) spare echo/);
    expect(m, $p.text()).to.not.equal(null);
    expect(m![1]).to.eq(m![2]);
    expect($p.attr("data-running")).to.eq("no");
  });
}

function readSpares(): void {
  cy.get("[data-test-tdx-spare-read]", RUN).should("be.visible").and("contain.text", "Read my").click();
  waitForSpares();
}

describe("Echo Lab: Transducers tab, spare echoes", () => {
  it("reads nothing until asked, then ranks the spares against the echo worn now, under the tab's filters", () => {
    cy.viewport(1440, 900);
    cy.visit("/echo-lab?tab=transducers&who=everyone", seed());
    cy.get("[data-test-tdx-spare]", RUN).should("contain.text", "Spare echoes worth a Transducer");
    cy.get("[data-test-tdx-spare-what]").should("contain.text", "against the echo that resonator wears now");
    cy.get("[data-test-tdx-spare-budget]").should("contain.text", "equipped echoes only");
    // nothing is read before the press: no progress line yet
    cy.get("[data-test-tdx-spare-progress]").should("not.exist");
    cy.get("[data-test-tdx-spare-why]").should("contain.text", "worn by a resonator");
    readSpares();
    cy.get("[data-test-tdx-spare-row]").should("have.length.at.least", 1);
    cy.get("[data-test-tdx-spare-row]")
      .first()
      .within(() => {
        cy.get("[data-test-tdx-spare-for]").invoke("text").should("match", /for \S+, in place of .+ \((Slot \d|Main echo)\)/);
        cy.get("[data-test-tdx-spare-chance]").invoke("text").should("match", /^(\d+%|under 1%|over 99%)$/);
        cy.get("[data-test-tdx-spare-gain]").invoke("text").should("match", /^\+\d+\.\d{1,2}%$/);
        cy.get("[data-test-tdx-spare-damage]").should("contain.text", "a rotation");
        cy.get("[data-test-tdx-spare-asis]").invoke("text").should("match", /^As it is, this spare /);
        cy.get("[data-test-tdx-spare-lines] .el-chip").should("have.length", 5);
      });
    cy.get("[data-test-tdx-spare-compare]").should("contain.text", "per Transducer");
    // one resonator picked on the tab: the spare rows follow (the fixture's ids are the resonators' names)
    cy.get("[data-test-tdx-spare-row]")
      .first()
      .find("[data-test-tdx-spare-for] .font-medium")
      .invoke("text")
      .then((raw) => {
        const name = raw.trim();
        cy.get(`[data-test-tdx-character="${name}"]`).click();
        cy.location("search").should("contain", `character=${name}`);
        cy.get("[data-test-tdx-spare-row]").should("have.length.at.least", 1);
        cy.get("[data-test-tdx-spare-for]").each(($f) => expect($f.text()).to.contain(`for ${name},`));
        cy.get("[data-test-tdx-character]").then(($picks) => {
          const other = [...$picks].map((p) => p.getAttribute("data-test-tdx-character")).find((id) => id && id !== name);
          expect(other, "another resonator to pick").to.be.a("string");
          cy.get(`[data-test-tdx-character="${other}"]`).click();
          cy.location("search").should("contain", `character=${other}`);
          // that resonator's spares, or none that pay: never a row for the first one
          cy.get("[data-test-tdx-spare]").should(($s) => {
            const fors = [...$s.find("[data-test-tdx-spare-for]")].map((f) => f.textContent ?? "");
            fors.forEach((t) => expect(t).to.contain(`for ${other},`));
            expect(fors.length + $s.find("[data-test-tdx-spare-no-rows]").length).to.be.greaterThan(0);
          });
        });
      });
  });

  for (const [width, height] of [
    [412, 915],
    [360, 800],
  ] as const) {
    it(`stays inside a ${width} px phone with 130 % text`, () => {
      cy.viewport(width, height);
      cy.visit("/echo-lab?tab=transducers&who=everyone", seed(1.3));
      cy.get("[data-test-tdx-spare-read]", RUN).then(($b) => expect($b[0].getBoundingClientRect().height).to.be.at.least(43.5));
      readSpares();
      cy.get("[data-test-tdx-spare-row]").should("have.length.at.least", 1);
      cy.document().then((doc) => {
        expect(doc.documentElement.scrollWidth, "page width").to.be.at.most(doc.documentElement.clientWidth);
        const limit = doc.documentElement.clientWidth;
        const over = [...doc.querySelectorAll<HTMLElement>("[data-test-tdx-spare] *")].filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.right > limit + 1;
        });
        expect(over.map((el) => `${el.tagName}.${el.className}`), "past the right edge").to.deep.equal([]);
      });
    });
  }
});
