// Wuthering Tools+ Echo Lab, the Re-roll advisor's spare echoes (2026-12-01, David: "for the rerolling I want it to include
// the echos not equipped as well. Where you can filter by sonata set"), in the v3 UI on the Echo Lab unit-test fixture
// (public data only). Under the resonator's five worn echoes: the unworn ones, judged on that resonator against the echo
// worn in the slot each goes to, read on a press, filtered by sonata chips that open on the set it wears most of.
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
      style.textContent = `html { font-size: ${fontScale * 100}% !important; }`;
      win.document.head.appendChild(style);
    },
  };
}

const KINDS = ["equip", "reroll", "keep", "noSlot"];

describe("Echo Lab: the Re-roll advisor's spare echoes", () => {
  it("opens on the set the resonator wears, reads the spares on a press, and judges each against the echo it would replace", () => {
    cy.viewport(1440, 900);
    // Galbrena wears 3 Flamewing's Shadow + 2 Molten Rift; the fixture's spares: 4 Flamewing's Shadow, 7 Windward
    // Pilgrimage, 7 Gusts of Welkin, 1 Sierra Gale (19 fully tuned 5-stars; one Windward is labstale001, which the
    // equipped map gives Augusta's slot 3 while her slot is empty: a stale entry, so a spare)
    cy.visit("/echo-lab?tab=reroll&character=Galbrena", seed());
    cy.get("[data-test-echo-lab-reroll-echo]", RUN).should("have.length", 5);
    cy.get("[data-test-echo-lab-reroll-spares]", RUN).should("contain.text", "Spare echoes for Galbrena");
    cy.get('[data-test-echo-lab-reroll-spares-set="all"]').should("have.attr", "aria-pressed", "false").and("contain.text", "19");
    cy.get('[data-test-echo-lab-reroll-spares-set="FlamewingsShadow"]').should("have.attr", "aria-pressed", "true").and("contain.text", "4");
    // the worn set heads the chips
    cy.get("[data-test-echo-lab-reroll-spares-set]").eq(1).should("have.attr", "data-test-echo-lab-reroll-spares-set", "FlamewingsShadow");
    // nothing read before the press: the four show their lines, "Not read yet"
    cy.get("[data-test-echo-lab-reroll-spare]").should("have.length", 4).each(($c) => expect($c.attr("data-kind")).to.eq("pending"));
    cy.get("[data-test-echo-lab-reroll-spare-pending]").first().should("contain.text", "Not read yet");
    cy.get("[data-test-echo-lab-reroll-spares-read]").should("contain.text", "Read 4 spare echoes on Galbrena").click();

    cy.get("[data-test-echo-lab-reroll-spares-done]", RUN).invoke("text").should("match", /^4 read · /);
    cy.get("[data-test-echo-lab-reroll-spares-read]").should("not.exist");
    cy.get("[data-test-echo-lab-reroll-spare]").should("have.length", 4).each(($c) => {
      const kind = $c.attr("data-kind")!;
      expect(KINDS, $c.text()).to.include(kind);
      if (kind === "noSlot") return;
      // a slot of Galbrena's and the echo worn there
      expect($c.find("[data-test-echo-lab-reroll-spare-slot]").text()).to.match(/→ (Slot \d|Main echo)/i);
      expect($c.find("[data-test-echo-lab-reroll-spare-replaces]").text()).to.match(/Would replace .+ \((Slot \d|Main echo)\)/);
      if (kind === "equip") expect($c.find("[data-test-echo-lab-reroll-spare-equip]").text()).to.match(/Already \+\d+\.\d{1,2}% of Galbrena's rotation damage/);
      if (kind === "reroll") {
        expect($c.find("[data-test-echo-lab-reroll-spare-replaces]").text()).to.match(/As it is, this spare /);
        expect($c.find("[data-test-echo-lab-reroll-plan]").text()).to.contain("to beat the worn echo");
        expect($c.find("[data-test-echo-lab-reroll-line]")).to.have.length(5);
      }
      if (kind === "keep") expect($c.find("[data-test-echo-lab-reroll-keep]").text()).to.contain("rarely beats the echo worn there");
    });
    // the order: equip first, then re-rolls, then the rest
    cy.get("[data-test-echo-lab-reroll-spare]").then(($cards) => {
      const order = [...$cards].map((c) => KINDS.indexOf(c.getAttribute("data-kind")!));
      expect(order).to.deep.equal([...order].sort((a, b) => a - b));
    });

    // All: the other 15 wait for their own press, the four keep their answers
    cy.get('[data-test-echo-lab-reroll-spares-set="all"]').click().should("have.attr", "aria-pressed", "true");
    cy.get('[data-test-echo-lab-reroll-spares-set="FlamewingsShadow"]').should("have.attr", "aria-pressed", "false");
    cy.get("[data-test-echo-lab-reroll-spare]").should("have.length", 12);
    cy.get("[data-test-echo-lab-reroll-spares-more]").should("contain.text", "Show all 19").click();
    cy.get("[data-test-echo-lab-reroll-spare]").should("have.length", 19);
    cy.get('[data-test-echo-lab-reroll-spare][data-kind="pending"]').should("have.length", 15);
    cy.get("[data-test-echo-lab-reroll-spares-read]").should("contain.text", "Read 15 more spare echoes on Galbrena");

    // two sets at once
    cy.get('[data-test-echo-lab-reroll-spares-set="SierraGale"]').click();
    cy.get('[data-test-echo-lab-reroll-spares-set="FlamewingsShadow"]').click();
    cy.get("[data-test-echo-lab-reroll-spare]").should("have.length", 5);
    cy.get('[data-test-echo-lab-reroll-spare][data-kind="pending"]').should("have.length", 1);
    cy.get("[data-test-echo-lab-reroll-spares-read]").should("contain.text", "Read 1 more spare echo on Galbrena");

    // another resonator starts the block fresh, on its own set. Cartethyia wears 4-1-1-1-1 under Reminiscence:
    // Fleurdelys: a 4-cost spare of another species has no slot (the main-echo slot takes only another copy), so the
    // Nightmare: Kelpie and the Threnodian Leviathan are not listed, nor are the four 3 costs; 6 Windward are
    cy.get('[data-test-echo-lab-reroll-character="Cartethyia"]').click();
    cy.get("[data-test-echo-lab-reroll-spares]").should("contain.text", "Spare echoes for Cartethyia");
    cy.get('[data-test-echo-lab-reroll-spares-set="WindwardPilgrimage"]').should("have.attr", "aria-pressed", "true");
    cy.get("[data-test-echo-lab-reroll-spare]").should("have.length", 6);
    cy.get('[data-test-echo-lab-reroll-spares-set="all"]').should("contain.text", "13");
    cy.get("[data-test-echo-lab-reroll-spares-skipped]")
      .should("contain.text", "4 of a cost Cartethyia has no slot for")
      .and("contain.text", "2 no slot of Cartethyia's takes");
  });

  it("fits a phone at 130 % text, answers and all", () => {
    cy.viewport(412, 915);
    cy.visit("/echo-lab?tab=reroll&character=Cartethyia", seed(1.3));
    cy.get("[data-test-echo-lab-reroll-spares-read]", RUN).should("contain.text", "Read 6 spare echoes on Cartethyia").click();
    cy.get("[data-test-echo-lab-reroll-spares-done]", RUN).invoke("text").should("match", /^6 read · /);
    cy.get("[data-test-echo-lab-reroll-spares]").scrollIntoView();
    cy.document().then((doc) => expect(doc.documentElement.scrollWidth, "no sideways scroll").to.be.at.most(412));
    cy.get("[data-test-echo-lab-reroll-spares], [data-test-echo-lab-reroll-spare], [data-test-echo-lab-reroll-spares-set]").each(($el) => {
      const r = $el[0]!.getBoundingClientRect();
      expect(r.left, $el.text().slice(0, 40)).to.be.at.least(0);
      expect(r.right, $el.text().slice(0, 40)).to.be.at.most(412);
    });
  });
});
