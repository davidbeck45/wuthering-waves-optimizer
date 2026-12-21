// Wuthering Tools+: Ryan's new calculator controls on a phone (phone.css § 51, batch 30): a rotation action's Disabled
// checkbox in the action bar (#764) and the breakdown's Rotations tab (#779). The v3 UI at 130 % text. The rotation is
// Jinhsi's, stored under the key from before migration 11 with the data version already at 11, as a tab on the older
// build leaves it: its damage must still count (src/sim/storage/incarnationHeavy.ts).
const action = (order: number, key: string, type: string, count = 1) => ({ id: `a${order}`, order, key, type, count, buffs: [], isDisabled: false });
const ACTIONS = [action(0, "HeavyAttackDMG", "forteCircuit", 2), action(1, "HeavyAttackDMG", "basic"), action(2, "CrescentDivinityDMG", "forteCircuit")];
const rotation = (id: string, order: number, name: string) => ({ id, order, name, duration: 25, actions: ACTIONS });

const phone = {
  onBeforeLoad(win: Window) {
    const jinhsi = {
      characterLevel: "90",
      weapon: "AgesOfHarvest",
      echoes: {},
      rotations: [rotation("r1", 0, "Loop"), rotation("r2", 1, "Jinhsi · Zhezhi + Verina · S0R1 (wuwa_calc)")],
    };
    win.localStorage.setItem("dataVersion", "11");
    win.localStorage.setItem("character", JSON.stringify({ characters: { Jinhsi: jinhsi }, activeCharacter: "Jinhsi", favoriteCharacters: [] }));
    const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
    settings.config = { ...settings.config, useClassicUi: false };
    win.localStorage.setItem("settings", JSON.stringify(settings));
  },
  onLoad(win: Window) {
    const style = win.document.createElement("style");
    style.textContent = "html { font-size: 130%; }";
    win.document.head.appendChild(style);
  },
};

const stored = () => cy.window().then((win) => JSON.parse(win.localStorage.getItem("character")!).characters.Jinhsi.rotations[1].actions);

/** The calculator mounts twice after a visit and what was opened in the first mount goes with it: press until what the
 *  press opens is there, and has been the same element for a second and a half. */
function pressUntilOpen(button: string, opened: string, index = 0): void {
  let pressedAt = 0;
  let seen: Element | undefined;
  let since = 0;
  cy.get("body", { timeout: 60000 }).should(($body) => {
    const open = $body.find(opened)[0];
    if (open !== seen) {
      seen = open;
      since = Date.now();
    }
    if (!open && Date.now() - pressedAt > 3000) {
      pressedAt = Date.now();
      ($body.find(button).filter(":visible")[index] as HTMLElement | undefined)?.click();
    }
    expect(!!open && Date.now() - since > 1500, `${opened} open and staying, after pressing ${button}`).to.equal(true);
  });
}

describe("rotation controls on a phone", () => {
  for (const [width, height] of [[412, 915], [360, 780]] as const) {
    it(`disables an action of a wuwa_calc rotation with a finger-sized, named toggle at ${width} px`, () => {
      cy.viewport(width, height);
      cy.visit("/?screen=rotations", phone);
      pressUntilOpen("[data-test-rotations-item]", ".rotation__action", 1);
      cy.get("[data-test-rotation-action-disabled]").should("have.length", 3).each(($label) => {
        const box = $label[0].getBoundingClientRect();
        expect($label[0].offsetHeight, "the toggle is 40 px tall").to.be.at.least(40);
        expect(box.right, "inside the screen").to.be.at.most(width);
        expect($label.text().trim(), "named").to.equal("Disabled");
      });
      stored().then((actions) => expect(actions[0].key, "the attack under its key of today").to.equal("IncarnationHeavyAttackDMG"));
      cy.get(".rotation__action", { timeout: 30000 }).first().should(($row) => {
        const text = $row.text().replace(/\s+/g, " ");
        expect(text, "the attack is known again").to.contain("Incarnation - Heavy Attack DMG");
        expect(text, "and counts").to.match(/Avg: [1-9]/);
      });
      cy.get("[data-test-rotation-action-disabled]").first().click();
      cy.get("[data-test-rotation-action-disabled-input]").first().should("be.checked");
      stored().should((actions) => expect(actions).to.have.length(3));
      cy.window().should((win) => {
        const actions = JSON.parse(win.localStorage.getItem("character")!).characters.Jinhsi.rotations[1].actions;
        expect(actions.map((a: { isDisabled: boolean }) => a.isDisabled)).to.deep.equal([true, false, false]);
      });
    });
  }

  it("the breakdown's Rotations tab fits a 360 px phone and its two buttons are finger-sized", () => {
    cy.viewport(360, 780);
    cy.visit("/", phone);
    pressUntilOpen(".command-bar__sheet-open", "[data-test-command-sheet-breakdown]");
    pressUntilOpen("[data-test-command-sheet-breakdown]", "[data-test-live-result-detail]");
    cy.get("[data-test-live-result-detail-tab-rotations]").filter(":visible").click();
    cy.get("[data-test-live-result-rotations-expand-all]").should(($b) => expect($b[0].offsetHeight).to.be.at.least(44));
    cy.get("[data-test-live-result-rotations-collapse-all]").should(($b) => expect($b[0].offsetHeight).to.be.at.least(44));
    cy.get("[data-test-live-result-rotations-expand-all]").click();
    cy.get(".live-result-rotations table").should("have.length", 2).first().should(($table) => {
      const scroller = $table[0].closest(".overflow-y-auto") as HTMLElement;
      expect(scroller.scrollWidth, "no sideways scroll").to.be.at.most(scroller.clientWidth);
    });
  });
});
