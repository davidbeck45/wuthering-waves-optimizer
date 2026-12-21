// Wuthering Tools+ (batch 30, phone.css § 53): a saved team with an action that has no frame data kept its page wider than
// a phone. Ryan's hidden tooltip on the timing line is up to 20rem wide, and at 130 % text it pushed the header's Ask and
// the bottom bar's More off a 360 px screen. Synthetic team.
const ACTIONS: Array<[number, string, string]> = [
  [
    0,
    "SequenceNode6LetTheAzureKeepItsLight",
    "forteCircuit"
  ],
  [
    1,
    "ElementalEffectGlacioChafe",
    "negativeStatus"
  ],
  [
    1,
    "ResonanceSkillDrizzleStanceDMG",
    "skill"
  ],
  [
    1,
    "BasicAttackDrizzleStanceStage1DMG",
    "forteCircuit"
  ],
  [
    1,
    "BasicAttackDrizzleStanceStage2DMG",
    "forteCircuit"
  ],
  [
    1,
    "BasicAttackDrizzleStanceStage3DMG",
    "forteCircuit"
  ],
  [
    1,
    "BasicAttackDrizzleStanceStage4DMG",
    "forteCircuit"
  ],
  [
    1,
    "ForbiddenBastionBashDMG",
    "echoAttacks"
  ],
  [
    2,
    "ReverberanceReturnDMG",
    "intro"
  ],
  [
    2,
    "EyeofUnravelingDMG",
    "skill"
  ],
  [
    2,
    "RendingLungeDMG",
    "basic"
  ],
  [
    2,
    "DeathSnipDMG",
    "basic"
  ],
  [
    2,
    "DeathSnipAdditionalDMG",
    "basic"
  ],
  [
    2,
    "MomentofNihilityDMG",
    "liberation"
  ]
];

describe("A team's frame timing on a phone", () => {
  it("keeps the page inside 360 px at 130 % text while an action has no frame data", () => {
    cy.viewport(360, 780);
    cy.visit("/teams?team=tip1", {
      onBeforeLoad(win) {
        win.localStorage.setItem("settings", JSON.stringify({ config: { useClassicUi: false } }));
        const actions = ACTIONS.map(([slot, key, type], i) => ({ id: `a${i}`, order: i + 1, slot, key, type, count: 1, buffs: [], isDisabled: false }));
        const team = { id: "tip1", name: "Tip", characterIds: ["YangyangXuanling", "Suisui", "Chisa"], buildIds: [null, null, null], actions, duration: 20, enemyConfig: { enemyLevel: 100, enemyResist: 0.2, enemyType: "Calamity", enemyBrowserKey: null } };
        win.localStorage.setItem("teamRotations", JSON.stringify({ teams: [team], favoriteTeamIds: [], favoritePresetNames: [] }));
      },
      onLoad(win) {
        const style = win.document.createElement("style");
        style.textContent = "html { font-size: 130%; }";
        win.document.head.appendChild(style);
      },
    });
    cy.get("[data-test-rotation-frame-missing]", { timeout: 60000 }).should("exist");
    cy.document().should((doc) => {
      expect(doc.documentElement.scrollWidth, "page width").to.be.at.most(doc.documentElement.clientWidth);
    });
    cy.get("[data-test-rotation-frame-missing]").should(($icon) => {
      const tip = $icon[0]!.ownerDocument.defaultView!.getComputedStyle($icon[0]!, "::before");
      const card = $icon[0]!.closest("[data-test-rotation-frame-timing]")!;
      expect(parseFloat(tip.width), "the tip is as wide as the timing block").to.be.within(150, card.clientWidth + 1);
    });
  });
});
