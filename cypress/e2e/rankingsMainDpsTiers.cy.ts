// Wuthering Tools+ (2026-12-05, David, from his phone, a screenshot of /rankings at S6R5 DPS · S2R1 supports with the
// Main DPS chip on Sigrika and "0 teams": "when I am using the team rankings and I filter for a main dps nothing shows
// up even though I know that there are"). Where a tier's upgrade goes to one main DPS (S2R1 DPS, S3R1 DPS, S6R1 DPS,
// S6R5 DPS, each with its supports) a resonator is two builds, the one a team they lead runs and the one every other
// team runs. The page named the second alone, and Riley's list drops a team whose member reaches no level the filter
// names: no team for a resonator who only leads, and only the teams they do not lead for one who also supports.
// costTags.ts named both. Since Riley's 1cf521c a chip is the bare resonator in a role on every tier (the address
// writes "m=Sigrika"), and his list reads it with no level at all: the rule below is the same, the address is bare.
import { configOptimizer } from "./calculator/data/Cartethyia/data";

const S26 = { width: 412, height: 915 };
const rows = ".skittle-root .tgrid .trow:not(.thead):not(.tghost)";
const teamCount = (text: string): number => Number((/([\d,]+) teams?/.exec(text)?.[1] ?? "-1").replace(/,/g, ""));

function v3Seed() {
  return {
    onBeforeLoad(win: Window) {
      win.localStorage.setItem("character", configOptimizer.data.character);
      win.localStorage.setItem("inventory", configOptimizer.data.inventory);
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false };
      win.localStorage.setItem("settings", JSON.stringify(settings));
    },
    onLoad(win: Window) {
      const style = win.document.createElement("style");
      style.textContent = "html { font-size: 130% !important; }";
      win.document.head.appendChild(style);
    },
  };
}
const settled = (): void => {
  cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
};
/** every card on screen: Sigrika leads it, at S6R5 */
const sigrikaLeads = (): void => {
  cy.get("[data-test-rankings-cards-empty]").should("not.exist");
  cy.get("[data-test-rankings-card]", { timeout: 60000 }).should(($cards) => {
    expect($cards.length, "teams listed").to.be.greaterThan(5);
    for (const card of [...$cards]) {
      const lead = card.querySelector<HTMLElement>("[data-test-rankings-card-member][data-main='1']");
      expect(lead?.dataset.name, "the card's main DPS").to.eq("Sigrika");
      expect(lead?.querySelector(".wt-card__token")?.textContent, "her build").to.eq("S6R5");
    }
  });
  cy.get("[data-test-rankings-cards-count]").invoke("text").should((text) => expect(teamCount(text)).to.be.greaterThan(5));
};

describe("wuwa_calc rankings: a Main DPS chip where the tier's upgrade goes to one main DPS (Wuthering Tools+)", () => {
  it("lists the teams Sigrika leads at S6R5 DPS · S2R1 supports on a phone, from the chip and from the link his phone held", () => {
    cy.viewport(S26.width, S26.height);
    cy.visit("/rankings#tc=s6r5ms2", v3Seed());
    settled();
    cy.get("[data-test-rankings-card]", { timeout: 60000 }).should("have.length.greaterThan", 5);
    cy.get("[data-test-rankings-chip-add='main']").click();
    cy.get("[data-test-rankings-chip-search]").type("Sigrika");
    cy.get("[data-test-rankings-chip-option='Sigrika']").click();
    // the build a team Sigrika leads runs, not the S2R1 no team of Sigrika's does
    cy.location("hash", { timeout: 60000 }).should("match", /(^#|&)m=Sigrika(&|$)/).and("include", "tc=s6r5ms2");
    // a phone's chip row names the pick on the group's own button
    cy.get("[data-test-rankings-chip-summary='main']").should("have.text", "Sigrika");
    cy.get("body").type("{esc}");
    settled();
    sigrikaLeads();

    // the address the page wrote before the fix (and Riley's own banner click still writes): mended as it is read
    // since Riley's 87afee7 his banner writes their main DPS role (m=)
    cy.visit("/rankings#tc=s6r5ms2&m=SigrikaS2R1", v3Seed());
    cy.location("hash", { timeout: 60000 }).should("match", /(^#|&)m=Sigrika(&|$)/);
    cy.get("[data-test-rankings-chip-summary='main']").should("have.text", "Sigrika");
    settled();
    sigrikaLeads();
  });

  it("keeps the chip through a change of tier, as one build or two", () => {
    // an old link (r=Sigrika, before Riley's 87afee7 roles) opens their led teams: m= (roleLinks.ts)
    cy.visit("/rankings#r=Sigrika");
    settled();
    cy.get(rows, { timeout: 60000 }).should("have.length.greaterThan", 5);
    cy.location("hash").should("match", /(^#|&)m=Sigrika(&|$)/);
    // the chip names no build: the same on every tier
    for (const [code, tag] of [["s6r5ms2", "Sigrika"], ["s6m", "Sigrika"], ["s2m", "Sigrika"], ["s6r5", "Sigrika"], ["", "Sigrika"]] as const) {
      cy.get("[data-test-rankings-tier]").select(code);
      cy.location("hash", { timeout: 60000 }).should("match", new RegExp(`m=${tag}(&|$)`));
      settled();
      cy.get(rows, { timeout: 60000 }).should(($rows) => {
        expect($rows.length, `rows at ${code || "S0R1 all"}`).to.be.greaterThan(5);
        expect([...$rows].every((r) => (r.textContent ?? "").includes("Sigrika")), "every row fields Sigrika").to.eq(true);
      });
    }
  });

  it("a resonator who leads and supports: Main DPS lists the led teams, With (sub) the others, Without hides both", () => {
    // Riley's 87afee7 reads every filter in one role ("in any role" is gone from his page). An old link's bare name is
    // their main DPS role (roleLinks.ts); the With (sub) chip is their other role; Without hides them in both
    cy.visit("/rankings#tc=s6r5ms2&r=Phrolova", v3Seed());
    cy.location("hash", { timeout: 60000 }).should("match", /(^#|&)m=Phrolova(&|$)/).and("not.match", /(^#|&)r=/);
    settled();
    cy.get("[data-test-rankings-chip-group='main'] [data-test-rankings-chip='Phrolova']").should("exist");
    cy.get(rows, { timeout: 60000 }).should(($rows) => {
      const text = [...$rows].map((r) => r.textContent ?? "");
      expect(text.length).to.be.greaterThan(5);
      expect(text.every((t) => t.includes("Phrolova S6R5")), "every row: a team they lead").to.eq(true);
    });
    cy.get("[data-test-rankings-chip='Phrolova']").click();
    cy.location("hash", { timeout: 60000 }).should("not.include", "Phrolova");
    cy.get("[data-test-rankings-chip-add='with']").click();
    // "sub" is Riley's word: the picker says once what it means
    cy.get("[data-test-rankings-pick-hint]").should("contain.text", "join as a sub").and("contain.text", "beside another main DPS");
    cy.get("[data-test-rankings-chip-search]").type("Phrolova");
    cy.get("[data-test-rankings-chip-option='Phrolova']").click();
    cy.location("hash", { timeout: 60000 }).should("match", /(^#|&)r=Phrolova(&|$)/).and("not.include", "m=Phrolova");
    cy.get("body").type("{esc}");
    settled();
    const supported = (): void => {
      cy.get(rows, { timeout: 60000 }).should(($rows) => {
        const text = [...$rows].map((r) => r.textContent ?? "");
        expect(text.length).to.be.greaterThan(2);
        expect(text.every((t) => t.includes("Phrolova S2R1")), "every row: a team they support").to.eq(true);
      });
    };
    supported();
    // the address on screen, copied and opened fresh (no history mark), still opens the teams they support: since his
    // 1cf521c the chip is bare, and the address keeps plus's rl=1 (controller.ts keepRoleMark)
    cy.location("hash", { timeout: 60000 }).should("match", /(^#|&)rl=1(&|$)/).then((hash) => {
      cy.visit(`/rankings${hash}`, v3Seed());
    });
    settled();
    cy.location("hash", { timeout: 60000 }).should("match", /(^#|&)r=Phrolova(&|$)/).and("not.include", "m=Phrolova");
    supported();
    cy.get("[data-test-rankings-chip='Phrolova']").click();
    cy.get("[data-test-rankings-chip-add='without']").click();
    cy.get("[data-test-rankings-chip-search]").type("Phrolova");
    cy.get("[data-test-rankings-chip-option='Phrolova']").click();
    cy.location("hash", { timeout: 60000 }).should("match", /(^#|&)xm=Phrolova(&|$)/).and("match", /(^#|&)xr=Phrolova(&|$)/);
    cy.get("body").type("{esc}");
    settled();
    cy.get(rows, { timeout: 60000 }).should(($rows) => {
      expect($rows.length).to.be.greaterThan(10);
      expect([...$rows].some((r) => (r.textContent ?? "").includes("Phrolova")), "no row fields Phrolova").to.eq(false);
    });
  });

  it("lists a resonator with two loadouts on each of their roles: Electro Rover's led teams, then the teams they support", () => {
    // an old link names their main DPS role (roleLinks.ts): their signature loadout's led teams
    cy.visit("/rankings#r=ElectroRover");
    cy.location("hash", { timeout: 60000 }).should("match", /(^#|&)m=ElectroRover(&|$)/);
    settled();
    cy.get(rows, { timeout: 60000 }).should(($rows) => {
      const text = [...$rows].map((r) => r.textContent ?? "");
      expect(text.length).to.be.greaterThan(2);
      expect(text.every((t) => t.includes("Electro Rover S6R1")), "every row: a team they lead").to.eq(true);
    });
    cy.visit("/rankings#r=ElectroRover&rl=1");
    settled();
    cy.get(rows, { timeout: 60000 }).should(($rows) => {
      const text = [...$rows].map((r) => r.textContent ?? "");
      expect(text.length).to.be.greaterThan(2);
      expect(text.every((t) => t.includes("Electro Rover")), "every row fields Electro Rover").to.eq(true);
      expect(text.some((t) => /Electro Rover S6(?!R)/.test(t)), "a team on her other loadout").to.eq(true);
    });
  });

  // at S0R0 all a sub's build is the bare name, so Riley's syncHash() writes the With (sub) chip's r=Phrolova&rl=1 back as
  // r=Phrolova, the address an old "teams with Phrolova" link has; read again on a reload, the old-link rule made it
  // Phrolova's led teams. The entry this page has read keeps a mark in its history state
  it("a With (sub) chip at S0R0 all stays the teams Phrolova joins through a reload and Back", () => {
    cy.visit("/rankings#tc=r0", v3Seed());
    settled();
    cy.get("[data-test-rankings-chip-add='with']").click();
    cy.get("[data-test-rankings-chip-search]").type("Phrolova");
    cy.get("[data-test-rankings-chip-option='Phrolova']").click();
    cy.get("body").type("{esc}");
    cy.location("hash", { timeout: 60000 }).should("match", /(^#|&)r=Phrolova(&|$)/).and("not.include", "m=Phrolova");
    settled();
    const subRows = (): void => {
      cy.location("hash", { timeout: 60000 }).should("match", /(^#|&)r=Phrolova/).and("not.include", "m=Phrolova");
      cy.get("[data-test-rankings-chip-group='with'] [data-test-rankings-chip='Phrolova']").should("exist");
      cy.get("[data-test-rankings-chip-group='main'] [data-test-rankings-chip='Phrolova']").should("not.exist");
    };
    subRows();
    cy.reload();
    settled();
    subRows();
    cy.visit("/rankings#tc=r0");
    settled();
    cy.go("back");
    settled();
    subRows();
    // a team's rotation is a new history entry over the table: the same sub filter under it, and Back to the table
    cy.get(".skittle-root #app .gotodetail[data-team]", { timeout: 60000 }).first().click();
    cy.location("hash", { timeout: 60000 }).should("include", "t=");
    cy.location("hash").should("match", /(^#|&)r=Phrolova/).and("not.include", "m=Phrolova");
    cy.go("back");
    settled();
    subRows();
  });
});
