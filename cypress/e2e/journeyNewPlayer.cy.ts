// Wuthering Tools+ batch 36 (lane fixnew): the first quarter of an hour of someone new, by real presses. An empty browser,
// the first resonator from an empty page, My account with a resonator who wears nothing, Team rankings with nobody set up.
interface Seed {
  character?: Record<string, unknown>;
  echoes?: unknown[];
  welcome?: boolean;
}
const SET_UP = { activeCharacter: "Chisa", characters: { Chisa: { weapon: "Kumokiri", weapons: { Kumokiri: { refinement: "1" } } } } };
const ECHO = { echoId: "made-up-1", echo: "ReminiscenceFleurdelys", echoSet: "WindwardPilgrimage", echoSubStatsType1: "CritRate", echoSubStatsValue1: 6.3, rank: "5", stat: "CritRate", type: 4 };

const seed = ({ character, echoes, welcome }: Seed = {}) => ({
  onBeforeLoad(win: Window) {
    const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
    settings.config = { ...settings.config, useClassicUi: false };
    win.localStorage.setItem("settings", JSON.stringify(settings));
    if (character) win.localStorage.setItem("character", JSON.stringify(character));
    if (echoes) win.localStorage.setItem("inventory", JSON.stringify({ echoes, equipped: {} }));
    if (welcome) win.localStorage.setItem("wtplus:welcome:e2e", "1");
  },
});
const LONG = { timeout: 30000 };
const waysOn = (box: string) => cy.get(`${box} [data-test-empty-way]`, LONG).then(($w) => [...$w].map((el) => el.getAttribute("data-test-empty-way")));

describe("someone new", () => {
  beforeEach(() => cy.viewport(412, 915));

  it("Build your first resonator opens the picker, without the first-visit card over it, and the pick stays", () => {
    cy.visit("/account", seed({ welcome: true }));
    cy.get('[data-test-account-empty] [data-test-empty-way="build"]', LONG).click();
    cy.get("[data-test-character-browser-search]", LONG).should("be.visible");
    cy.location("search").should("eq", "");
    cy.get("[data-test-welcome]").should("not.exist");
    cy.get("dialog[open]").find('[data-test-character-browse-select="Chisa"]', LONG).click();
    cy.get('[data-test-workspace-avatar="Chisa"]', LONG).should("be.visible");
    cy.get("dialog[open]").should("not.exist");
    cy.get("[data-test-welcome]").should("not.exist");
    // Back is one step, to the page it came from
    cy.go("back");
    cy.location("pathname").should("eq", "/account");
  });

  it("the first-visit card's own step opens the picker on the page it stands on", () => {
    cy.visit("/", seed({ welcome: true }));
    cy.get('[data-test-welcome-way="build"]', LONG).click();
    cy.get("[data-test-character-browser-search]", LONG).should("be.visible");
    cy.get("[data-test-welcome]").should("not.exist");
  });

  it("My account asks a resonator without echoes for echoes, and gears them once there are some; nothing is new to a first visit", () => {
    // the first visit, with nothing yet: from here on only what is added later is news
    cy.visit("/account", seed());
    cy.get("[data-test-account-empty]", LONG).should("be.visible");
    cy.visit("/account", seed({ character: SET_UP }));
    cy.get('[data-test-account-next][data-kind="add"]', LONG).should("contain.text", "Add your echoes");
    cy.get("[data-test-account-next-go]").should("have.attr", "href").and("match", /^\/inventory/);
    cy.get("[data-test-whats-new-card]").should("not.exist");
    cy.visit("/account", seed({ character: SET_UP, echoes: [ECHO] }));
    cy.get('[data-test-account-next][data-kind="gear"]', LONG).should("contain.text", "Chisa wears no echoes yet");
    cy.get("[data-test-account-next-go]").should("contain.text", "Gear Chisa").click();
    cy.location("pathname").should("eq", "/build-team");
    cy.get("[data-test-build-team-only]", LONG).should("contain.text", "Chisa");
  });

  it("echoes in the inventory: the empty pages do not ask for echoes again", () => {
    cy.visit("/account", seed({ echoes: [ECHO] }));
    waysOn("[data-test-account-empty]").should("deep.equal", ["build", "restore"]);
  });

  it("Echo Lab with one resonator set up: the next one is not called the first, and putting echoes on opens the slots", () => {
    cy.visit("/echo-lab", seed({ character: SET_UP }));
    cy.get('[data-test-echo-lab-empty] [data-test-empty-way="build"]', LONG).should("contain.text", "Set up another resonator");
    cy.visit("/echo-lab", seed({ character: SET_UP, echoes: [ECHO] }));
    cy.get('[data-test-echo-lab-empty] [data-test-empty-way="build"]', LONG).should("contain.text", "Put echoes on your resonator").click();
    cy.location("pathname").should("eq", "/");
    cy.get("[data-test-echo-item-browse]", LONG).first().should("be.visible");
  });

  it("Team rankings at My account: the ways in over the free teams, and no word about the visitor's substats", () => {
    cy.visit("/rankings#tc=mine", seed());
    cy.get("[data-test-rankings-newcomer]", { timeout: 60000 }).should("be.visible").and("contain.text", "not yours yet");
    cy.get("[data-test-rankings-card]", { timeout: 60000 }).should("have.length.at.least", 1);
    cy.get("[data-test-rankings-newcomer]").then(($box) => {
      cy.get("[data-test-rankings-card]").first().then(($card) => expect($card[0]!.getBoundingClientRect().top).to.be.greaterThan($box[0]!.getBoundingClientRect().bottom - 1));
    });
    cy.get("[data-test-rankings-cards-own-echoes]").should("not.exist");
    cy.get("[data-test-rankings-cards-spread]").should("have.text", "standard substats");
    // Riley's tiers: "not owned" under everyone says nothing to a visitor
    cy.get("[data-test-rankings-riley]").click();
    cy.get("[data-test-rankings-newcomer]").should("not.exist");
    cy.get("[data-test-rankings-card]", { timeout: 60000 }).should("have.length.greaterThan", 10);
    cy.get('[data-test-rankings-card-own][data-kind="missing"]').should("not.exist");
  });

  it("the Tier list and Roster value do not speak of an account nobody has", () => {
    cy.visit("/roster-value", seed());
    cy.get("[data-test-riley-lead]", LONG).should("contain.text", "ticked roster").and("not.contain.text", "your account");
    cy.visit("/tier-list", seed());
    cy.get("[data-test-riley-to-value]", LONG).should("not.contain.text", "my account");
    cy.visit("/roster-value", seed({ character: SET_UP }));
    cy.get("[data-test-riley-lead]", LONG).should("contain.text", "your account's best teams together");
  });
});
