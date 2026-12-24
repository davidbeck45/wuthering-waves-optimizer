// Wuthering Tools+: an open team is /teams?team=<id> (src/sim/teamsScreen/teamLink.ts; batch 21, ryan-rest-01 and -05).
// The phone's Back gesture closes a team instead of leaving Teams, a reload keeps it, a link to a deleted team opens
// the list, and "+ New Team" closed with nothing chosen leaves no empty "Team N" behind.

const TEAM = (id: string, name: string, characterId: string) => ({
  id,
  name,
  characterIds: [characterId, null, null],
  buildIds: [null, null, null],
  actions: [],
  duration: null,
  // Ryan's store `createTeam` default
  enemyConfig: { enemyLevel: 90, enemyResist: 0.1, enemyType: "Calamity", enemyBrowserKey: null, spectroFrazzleStacks: 0, aeroErosionStacks: 0, havocBaneStacks: 0, fusionBurstStacks: 0, electroFlareStacks: 0, electroRageStacks: 0, glacioChafeStacks: 0, strainStacks: 0 },
});

function seeded(extra: unknown[] = []) {
  return {
    onBeforeLoad(win: Window) {
      win.sessionStorage.clear();
      win.localStorage.setItem(
        "teamRotations",
        JSON.stringify({ teams: [TEAM("tlA", "Link team A", "Carlotta"), TEAM("tlB", "Link team B", "Chixia"), ...extra], favoriteTeamIds: [], favoritePresetNames: [] }),
      );
    },
  };
}

describe("an open team has its own address", () => {
  it("opens a team as its own entry: Back closes it on the list, Forward and a reload open it again", () => {
    cy.visit("/teams", seeded());
    cy.contains("[data-test-team-rotations-item]", "Link team A").click();
    cy.get("[data-test-team-rotation-editor]").should("be.visible");
    cy.location("search").should("eq", "?team=tlA");
    cy.go("back");
    cy.get("[data-test-team-rotations-list]").should("be.visible");
    cy.location("pathname").should("eq", "/teams");
    cy.location("search").should("eq", "");
    cy.go("forward");
    cy.get("[data-test-team-rotation-name]").should("have.value", "Link team A");
    cy.reload();
    cy.get("[data-test-team-rotation-name]", { timeout: 30000 }).should("have.value", "Link team A");
    cy.location("search").should("eq", "?team=tlA");
  });

  it("on a phone a team picked further down the list opens at its top, and Back finds the place in the list", () => {
    cy.viewport(412, 915);
    cy.visit("/teams", seeded(Array.from({ length: 10 }, (_, i) => TEAM(`tl${i}`, `Far team ${i}`, "Carlotta"))));
    cy.contains("[data-test-team-rotations-item]", "Far team 1").should("exist");
    cy.scrollTo(0, 540);
    cy.window().its("scrollY").should("eq", 540);
    cy.contains("[data-test-team-rotations-item]", "Far team 1").click({ scrollBehavior: false });
    cy.get("[data-test-team-rotation-name]").should("have.value", "Far team 1");
    cy.window().its("scrollY").should("eq", 0);
    cy.go("back");
    cy.get("[data-test-team-rotations-list]").should("be.visible");
    cy.window().its("scrollY").should("eq", 540);
  });

  it("Back to Teams returns through the team's entry, so the next Back leaves Teams", () => {
    cy.visit("/settings", seeded());
    cy.get("[data-test-nav-team-rotations]").first().click();
    cy.location("pathname").should("eq", "/teams");
    cy.contains("[data-test-team-rotations-item]", "Link team B").click();
    cy.location("search").should("eq", "?team=tlB");
    cy.get("[data-test-team-rotation-back]").click();
    cy.get("[data-test-team-rotations-list]").should("be.visible");
    cy.location("search").should("eq", "");
    cy.go("back");
    cy.location("pathname").should("eq", "/settings");
  });

  it("a link to a team no longer saved opens the list, with no error", () => {
    cy.visit("/teams?team=gone", seeded());
    cy.get("[data-test-team-rotations-list]").should("be.visible");
    cy.location("search").should("eq", "");
    cy.get("[data-test-team-rotations-item]").should("have.length", 2);
  });

  it("+ New Team closed with nothing chosen leaves no empty Team 3; one with a character stays", () => {
    cy.visit("/teams", seeded());
    cy.get("[data-test-team-rotations-new]").click();
    cy.get("[data-test-team-rotation-editor]").should("be.visible");
    cy.location("search").should("match", /^\?team=/);
    cy.get("[data-test-team-rotation-back]").click();
    cy.get("[data-test-team-rotations-list]").should("be.visible");
    cy.get("[data-test-team-rotations-item]").should("have.length", 2);
    cy.window().its("localStorage").invoke("getItem", "teamRotations").should((raw) => expect(JSON.parse(String(raw)).teams).to.have.length(2));

    cy.get("[data-test-team-rotations-new]").click();
    cy.selectTeamRotationSlotCharacter(0, "Carlotta");
    cy.get('[data-test-team-rotation-slot="0"]').should("contain.text", "Carlotta");
    cy.go("back"); // the phone's Back gesture
    cy.get("[data-test-team-rotations-list]").should("be.visible");
    cy.get("[data-test-team-rotations-item]").should("have.length", 3);
  });
});

describe("an empty Team N the player already had", () => {
  // second check: the first rule deleted any default-named team with no member and no action when it was closed,
  // one saved before this visit (a backup, an import, an earlier day) or holding a note included
  it("stays when it is opened and closed, by Back to Teams and by the phone's Back", () => {
    const empty = { ...TEAM("tlE", "Team 3", "x"), characterIds: [null, null, null] };
    const noted = { ...TEAM("tlN", "Team 4", "x"), characterIds: [null, null, null], description: "farm the boss here" };
    cy.visit("/teams", seeded([empty, noted]));
    cy.get("[data-test-team-rotations-item]").should("have.length", 4);
    cy.visit("/teams?team=tlE", seeded([empty, noted]));
    cy.get("[data-test-team-rotation-editor]").should("be.visible");
    cy.get("[data-test-team-rotation-back]").click();
    cy.get("[data-test-team-rotations-list]").should("be.visible");
    cy.get("[data-test-team-rotations-item]").should("have.length", 4);
    cy.get(`[data-test-team-rotations-item="Team 4"]`).click();
    cy.location("search").should("eq", "?team=tlN");
    cy.go("back");
    cy.get("[data-test-team-rotations-list]").should("be.visible");
    cy.get("[data-test-team-rotations-item]").should("have.length", 4);
    cy.window().its("localStorage").invoke("getItem", "teamRotations").should((raw) => expect(JSON.parse(String(raw)).teams).to.have.length(4));
  });
});

describe("a team's page on a desktop", () => {
  // ryan-rest-07: HP, DEF, ATK, Crit Rate, Crit DMG and Energy Regen were an icon and a number, the name only on hover
  it("names each member's stats over their numbers at 1440 px, as the phone does", () => {
    cy.viewport(1440, 900);
    cy.visit("/teams?team=tlA", seeded());
    cy.get('[data-test-team-rotation-slot="0"] [data-test-team-rotation-slot-stat]', { timeout: 30000 }).should("have.length", 6);
    const want: Record<string, string> = { hp: "HP", def: "DEF", atk: "ATK", critRate: "Crit Rate", critDMG: "Crit DMG", energyRegen: "Energy Regen" };
    cy.get('[data-test-team-rotation-slot="0"] [data-test-team-rotation-slot-stat]').each(($stat) => {
      const value = $stat.find("span")[0]!;
      const caption = value.ownerDocument.defaultView!.getComputedStyle(value, "::before").content;
      expect(caption, `${$stat.attr("data-test-team-rotation-slot-stat")} caption`).to.eq(`"${want[$stat.attr("data-test-team-rotation-slot-stat")!]}"`);
      expect($stat[0].getBoundingClientRect().right, "stat inside its column").to.be.at.most($stat.parent()[0].getBoundingClientRect().right + 1);
    });
  });
});
