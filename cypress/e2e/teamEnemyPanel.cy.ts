// Wuthering Tools+: Ryan's shared enemy panel (#775) on the Teams page, with a team imported from wuwa_calc.
// A status the team's enemy holds is on screen and counted, whoever's kit applies it; and the panel fits a phone.
const TEAM = {
  id: "t-enemy", name: "Enemy test", characterIds: ["YangyangXuanling", "Suisui", "Chisa"], buildIds: [null, null, null],
  actions: [], duration: 25, description: "",
  enemyConfig: { enemyLevel: 100, enemyResist: 0.2, enemyType: "Calamity", enemyBrowserKey: null, havocBaneStacks: 9, glacioChafeStacks: 13 },
};
const PANEL = "[data-test-team-rotation-enemy-collapse]";

function open(width: number, height: number, fontPercent = 100) {
  cy.viewport(width, height);
  cy.visit(`/teams?team=${TEAM.id}`, {
    onBeforeLoad(win) {
      win.localStorage.setItem("settings", JSON.stringify({ config: { useClassicUi: false }, labs: {} }));
      win.localStorage.setItem("teamRotations", JSON.stringify({ teams: [TEAM] }));
    },
  });
  cy.get("[data-test-team-rotation-enemy-collapse-toggle]", { timeout: 30000 }).should("exist");
  cy.document().then((doc) => { doc.documentElement.style.fontSize = `${fontPercent}%`; });
  cy.get("[data-test-team-rotation-enemy-collapse-toggle]").click({ force: true });
}

describe("the Teams page's enemy panel with an imported team", () => {
  it("shows and counts the stacks the enemy holds, and keeps the slider when it goes to 0", () => {
    open(1440, 900);
    cy.get('[data-test-enemy-workspace-status-value="glacioChafeStacks"]', { timeout: 30000 }).should("contain.text", "13");
    cy.get("[data-test-enemy-workspace-status-count]").should("contain.text", "2");
    cy.get('[data-test-enemy-workspace-status-input="glacioChafeStacks"]').invoke("val", 0).trigger("input");
    cy.get('[data-test-enemy-workspace-status-value="glacioChafeStacks"]').should("contain.text", "0").and("not.contain.text", "13");
    cy.get("[data-test-enemy-workspace-status-count]").should("contain.text", "1");
    cy.get("[data-test-enemy-workspace-level-input]").should("have.attr", "aria-label", "Enemy Level");
  });

  for (const width of [412, 360]) {
    it(`stays inside a ${width} px screen at 130 % text`, () => {
      open(width, 915, 130);
      cy.get("[data-test-enemy-workspace-type]").should("be.visible");
      cy.get(PANEL).should(($p) => {
        const right = $p[0]!.getBoundingClientRect().right;
        const wide = [...$p[0]!.querySelectorAll(".rounded-xl, [data-test-enemy-workspace-identity] *, [data-test-enemy-workspace-type] > .btn")].filter((e) => e.getBoundingClientRect().right > right + 0.5);
        expect(wide.length, "boxes past the panel's edge").to.equal(0);
        const cut = [...$p[0]!.querySelectorAll<HTMLElement>("[data-test-enemy-workspace-type] > .btn")].filter((e) => e.scrollWidth > e.clientWidth + 1);
        expect(cut.map((e) => e.innerText), "types cut off").to.deep.equal([]);
      });
    });
  }
});
