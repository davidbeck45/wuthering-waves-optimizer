// Wuthering Tools+: the calculator's tabs on a phone (batch 36, lane "calc"): an empty echo slot, the build card, one
// rotation's summary, a buff as one row, the rows over Character, the rank in a weapon's passive, the optimizer's sets.
// The rules: src/sim/ui/screens/calculator.css § 26 to 34, src/sim/calculator/.
import * as echoLabModule from "../../src/sim/echoLab/__fixtures__/echoLabAccount.json";

type Character = Record<string, unknown>;
type LabAccount = { characters: Record<string, Character>; echoes: unknown[]; equipped: Record<string, unknown> };
const lab = ((echoLabModule as unknown as { default?: LabAccount }).default ?? echoLabModule) as unknown as LabAccount;

const rotation = (id: string, name: string, duration: number) => ({ id, name, description: "", duration, echo: null, echoRank: 5, order: 0, actions: [{ id: `${id}-1`, order: 1, key: "BasicAttackStage1DMG", type: "forteCircuit", count: 1, buffs: [], excludeTeamBuffs: false, isDisabled: false }] });

function open(screen: string, { width = 412, change = {} as Character, bare = false } = {}): void {
  cy.viewport(width, width < 700 ? 915 : 900);
  cy.visit(`/?screen=${screen}`, {
    onBeforeLoad(win) {
      const characters = bare ? { Cartethyia: change } : { ...lab.characters, Cartethyia: { ...lab.characters.Cartethyia, ...change } };
      win.localStorage.setItem("character", JSON.stringify({ characters, activeCharacter: "Cartethyia", favoriteCharacters: [] }));
      if (!bare) win.localStorage.setItem("inventory", JSON.stringify({ echoes: lab.echoes, equipped: lab.equipped }));
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      win.localStorage.setItem("settings", JSON.stringify({ ...settings, config: { ...settings.config, useClassicUi: false } }));
    },
    onLoad(win) {
      if (width < 700) win.document.documentElement.style.fontSize = "130%";
    },
  });
  cy.get(".command-bar", { timeout: 60000 }).should("be.visible");
  // the screens are keyed on the active build, which the app makes a moment after the first render: they mount again
  cy.window().its("localStorage").should((storage: Storage) => {
    const saved = JSON.parse(storage.getItem("character") ?? "{}") as { characters: Record<string, { activeBuildId?: string }> };
    expect(saved.characters.Cartethyia!.activeBuildId, "the active build").to.be.a("string");
  });
}
const top = ($el: JQuery<HTMLElement>): number => $el[0]!.getBoundingClientRect().top;

describe("The calculator's tabs", { viewportWidth: 412, viewportHeight: 915 }, () => {
  it("shows an empty echo slot as its name, Browse and Edit", () => {
    open("echoes", { bare: true });
    cy.get("[data-test-echoes-empty-state]", { timeout: 30000 }).should("be.visible");
    cy.get(".echoes-mobile-score").should(($score) => expect($score[0]!.offsetHeight, "the score's line").to.be.lessThan(60));
    cy.get('[data-test-echo-item="1"]').within(() => {
      cy.get("[data-test-echo-item-browse]").should("be.visible");
      cy.get("[data-test-echo-item-edit]").should("be.visible");
      cy.get("[data-test-echo-item-reset]").should("not.be.visible");
      cy.get("[data-test-echo-item-save]").should("not.be.visible");
      cy.contains("Empty").should("not.be.visible");
    });
    cy.get('[data-test-echo-item="1"]').should(($tile) => expect($tile[0]!.offsetHeight, "a slot's height").to.be.lessThan(170));
  });

  it("keeps every action of a worn echo", () => {
    open("echoes");
    cy.get('[data-test-echo-item="0"]', { timeout: 30000 }).within(() => {
      for (const action of ["edit", "reset", "save", "browse", "odds"]) cy.get(`[data-test-echo-item-${action}]`).should("be.visible");
    });
    cy.get(".echoes-mobile-score [data-test-echo-insights-toggle]").should("be.visible");
  });

  it("puts the build card and its buttons before the settings", () => {
    open("build-card");
    cy.get(".build-card__viewport", { timeout: 60000 }).should("be.visible").should(($card) => {
      const page = $card.closest(".screen--build-card");
      const download = page.find("[data-test-build-card-download]");
      expect(top($card)).to.be.lessThan(top(download));
      expect(download[0]!.getBoundingClientRect().bottom, "Download is on the first screen").to.be.lessThan(780);
      expect(top(download)).to.be.lessThan(top(page.find("[data-test-share-strip]")));
      expect(top(page.find("[data-test-share-strip]"))).to.be.lessThan(top(page.find("[data-test-build-card-layout-picker]")));
    });
  });

  it("sums one rotation up in one row, and several with their names", () => {
    const summary = "[data-test-rotations-summary]";
    open("rotations", { change: { rotations: [rotation("one", "The only one", 20)] } });
    cy.get(`${summary} button`, { timeout: 30000 }).should(($cards) => {
      expect(new Set($cards.toArray().map((card) => Math.round(card.getBoundingClientRect().top))).size, "rows").to.equal(1);
      expect($cards.find(".font-semibold")[0]!.offsetWidth, "the name is for a screen reader").to.equal(1);
    });
    cy.get(`${summary} input[value="crit"]`).should("be.visible");
    cy.get("[data-test-rotations-item]").should("contain.text", "The only one").and("be.visible");
    open("rotations", { change: { rotations: [rotation("one", "The first", 20), rotation("two", "The second", 25)] } });
    cy.get(`${summary} button .font-semibold`, { timeout: 30000 }).should(($names) => expect($names[0]!.offsetWidth).to.be.greaterThan(100));
    cy.get(`${summary} input[value="name"]`).should("be.visible");
  });

  it("folds a buff to one row, and its arrow opens the text without switching the buff", () => {
    open("party", { change: { teamBuffs: { character1: "Ciaccona", character2: "Chisa" } } });
    const row = "[data-test-team-buffs-buff-row]:has([data-plus-clamp])";
    cy.get(row, { timeout: 60000 }).first().as("row").scrollIntoView();
    cy.get("@row").find("[data-plus-clamp]").should("not.be.visible");
    cy.get("@row").find("input[type=checkbox]").invoke("prop", "checked").then((was) => {
      cy.get("@row").find(".plus-clamp__more").should("have.attr", "aria-expanded", "false").click();
      cy.get("@row").find("[data-plus-clamp]").should("be.visible").should(($text) => {
        const text = $text[0]!.getBoundingClientRect();
        const row = $text.closest("[data-test-team-buffs-buff-row]")[0]!.getBoundingClientRect();
        expect(text.right, "the text ends inside its row").to.be.at.most(row.right);
        expect(text.width / row.width, "the text runs on under the figure and the arrow").to.be.greaterThan(0.62);
      });
      cy.get("@row").find(".plus-clamp__more").should("have.attr", "aria-expanded", "true").and("have.attr", "aria-label").and("match", /^Hide the text: ./);
      cy.get("@row").find("input[type=checkbox]").invoke("prop", "checked").should("equal", was);
      cy.get("@row").find(".plus-clamp__more").click();
      cy.get("@row").find("[data-plus-clamp]").should("not.be.visible");
    });
  });

  it("leaves a buff's text in sight on a desktop", () => {
    open("party", { width: 1440, change: { teamBuffs: { character1: "Ciaccona", character2: "Chisa" } } });
    cy.get("[data-test-team-buffs-buff-row] .leading-relaxed > .opacity-70", { timeout: 60000 }).first().should("be.visible");
    cy.get("[data-test-team-buffs-buff-row] .plus-clamp__more").should("not.exist");
  });

  it("starts Character within two rows, and gives a note a row of its own", () => {
    open("character");
    const note = "[data-test-workspace-build-notes-toggle]";
    const chip = "[data-test-workspace-weapon-chip]";
    cy.get(note, { timeout: 30000 }).should("have.attr", "data-plus-no-note");
    cy.get(note).should(($note) => {
      const score = Cypress.$("[data-test-workspace-score-chip]");
      expect(Math.abs(top(score) - top(Cypress.$(chip))), "weapon and score in one row").to.be.lessThan(3);
      const middle = ($el: JQuery<HTMLElement>) => top($el) + $el[0]!.offsetHeight / 2;
      expect(Math.abs(middle($note) - middle(Cypress.$("[data-test-workspace-progress-trigger]"))), "the pencil and set-up in one row").to.be.lessThan(8);
    });
    cy.get(note).click();
    cy.get("textarea[data-test-workspace-build-notes]").type("Swap the four-cost for one with crit rate, and find a better set{esc}").blur();
    cy.get(note).should("not.have.attr", "data-plus-no-note");
    cy.get(`${note} > span`).should("be.visible").and("contain.text", "Swap the four-cost");
    cy.get(note).should(($note) => {
      const svg = $note.find("svg")[0]!.getBoundingClientRect();
      expect($note.find("span")[0]!.getBoundingClientRect().top, "a long note stands beside its pencil, not under it").to.be.lessThan(svg.bottom);
    });
  });

  it("marks the figure of the weapon's rank in its passive, and follows it", () => {
    open("weapon", { width: 1440 });
    const marked = () =>
      cy.window().then((win) => [...((win as unknown as { CSS: { highlights: Map<string, Set<Range>> } }).CSS.highlights.get("plus-rank") ?? [])].map(String));
    const value = "[data-test-workspace-weapon-refinement-value]";
    let before: string[] = [];
    cy.get("[data-test-weapon-passive]", { timeout: 30000 }).should("be.visible");
    marked().should("have.length.greaterThan", 0).then((figures) => void (before = figures));
    cy.get(value).invoke("text").then((text) => {
      const up = text.trim() !== "R5";
      cy.get(`[data-test-workspace-weapon-refinement-${up ? "inc" : "dec"}]`).click();
      cy.get(value).should("not.have.text", text);
      marked().should((figures) => {
        expect(figures).to.have.length(before.length);
        expect(figures[0]).not.to.equal(before[0]);
      });
    });
  });

  it("names the optimizer's chosen sets", () => {
    open("optimizer");
    cy.get("[data-test-optimizer-workspace-echo-set]", { timeout: 60000 }).should(($sets) => {
      for (const set of $sets.toArray()) expect(set.title, set.getAttribute("data-test-optimizer-workspace-echo-set")!).to.match(/ /);
    });
    const set = '[data-test-optimizer-workspace-echo-set="MoltenRift"]';
    cy.get(set).should("have.attr", "aria-label", "Molten Rift").click();
    cy.get(set).should(($set) => expect(getComputedStyle($set[0]!, "::after").content).to.equal('"Molten Rift"'));
  });
});
