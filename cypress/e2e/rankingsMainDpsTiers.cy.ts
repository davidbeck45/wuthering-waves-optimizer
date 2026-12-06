// Wuthering Tools+ (2026-12-05, David, from his phone, a screenshot of /rankings at S6R5 DPS · S2R1 supports with the
// Main DPS chip on Sigrika and "0 teams": "when I am using the team rankings and I filter for a main dps nothing shows
// up even though I know that there are"). Where a tier's upgrade goes to one main DPS (S2R1 DPS, S3R1 DPS, S6R1 DPS,
// S6R5 DPS, each with its supports) a resonator is two builds, the one a team they lead runs and the one every other
// team runs. The page named the second alone, and Riley's list drops a team whose member reaches no level the filter
// names: no team for a resonator who only leads, and only the teams they do not lead for one who also supports.
// costTags.ts names both.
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
    // the build a team she leads runs, not the S2R1 no team of hers does
    cy.location("hash", { timeout: 60000 }).should("include", "r=SigrikaS6R5").and("include", "tc=s6r5ms2");
    // a phone's chip row names the pick on the group's own button
    cy.get("[data-test-rankings-chip-summary='main']").should("have.text", "Sigrika");
    cy.get("body").type("{esc}");
    settled();
    sigrikaLeads();

    // the address the page wrote before the fix (and Riley's own banner click still writes): mended as it is read
    cy.visit("/rankings#tc=s6r5ms2&r=SigrikaS2R1", v3Seed());
    cy.location("hash", { timeout: 60000 }).should("include", "r=SigrikaS6R5");
    cy.get("[data-test-rankings-chip-summary='main']").should("have.text", "Sigrika");
    settled();
    sigrikaLeads();
  });

  it("keeps the chip through a change of tier, as one build or two", () => {
    cy.visit("/rankings#r=Sigrika");
    settled();
    cy.get(rows, { timeout: 60000 }).should("have.length.greaterThan", 5);
    cy.location("hash").should("include", "r=SigrikaR1");
    for (const [code, tag] of [["s6r5ms2", "SigrikaS6R5"], ["s6m", "SigrikaS6R1"], ["s2m", "SigrikaS2R1"], ["s6r5", "SigrikaS6R5"], ["", "SigrikaR1"]] as const) {
      cy.get("[data-test-rankings-tier]").select(code);
      cy.location("hash", { timeout: 60000 }).should("match", new RegExp(`r=${tag}(&|$)`));
      settled();
      cy.get(rows, { timeout: 60000 }).should(($rows) => {
        expect($rows.length, `rows at ${code || "S0R1 all"}`).to.be.greaterThan(5);
        expect([...$rows].every((r) => (r.textContent ?? "").includes("Sigrika")), "every row fields Sigrika").to.eq(true);
      });
    }
  });

  it("lists a resonator who leads and supports on both builds, each team once", () => {
    // S6R5 all first: the same teams, everyone lifted
    cy.visit("/rankings#tc=s6r5&r=Phrolova");
    settled();
    cy.get(rows, { timeout: 60000 }).should("have.length.greaterThan", 10);
    cy.get(".skittle-root #teamCount").invoke("text").then((text) => {
      const all = teamCount(text);
      expect(all).to.be.greaterThan(10);
      cy.get("[data-test-rankings-tier]").select("s6r5ms2");
      cy.location("hash", { timeout: 60000 }).should("match", /r=PhrolovaS2R1,PhrolovaS6R5(&|$)/);
      settled();
      // one chip for the two builds
      cy.get("[data-test-rankings-chip='Phrolova']").should("have.length", 1);
      cy.get(".skittle-root #teamCount", { timeout: 60000 }).should(($el) => expect(teamCount($el.text()), "the teams of S6R5 all, none twice").to.eq(all));
      cy.get(rows).should(($rows) => {
        const text = [...$rows].map((r) => r.textContent ?? "");
        expect(text.some((t) => t.includes("Phrolova S6R5")), "a team she leads").to.eq(true);
        expect(text.some((t) => t.includes("Phrolova S2R1")), "a team she supports").to.eq(true);
        expect(text.some((t) => t.includes("Phrolova S6R5") && t.includes("Phrolova S2R1")), "never both on a row").to.eq(false);
      });
      // a second name keeps both of hers; taking her chip off takes both
      cy.get("[data-test-rankings-chip-add='without']").click();
      cy.get("[data-test-rankings-chip-search]").type("Ciaccona");
      cy.get("[data-test-rankings-chip-option='Ciaccona']").click();
      cy.location("hash", { timeout: 60000 }).should("match", /r=PhrolovaS2R1,PhrolovaS6R5(&|$)/).and("include", "x=Ciaccona");
      cy.get("[data-test-rankings-chip='Phrolova']").click();
      cy.location("hash", { timeout: 60000 }).should("not.include", "Phrolova");
      // Without: both builds hidden, so no team of hers is left, led or supported (it hid the supported ones alone)
      cy.get("[data-test-rankings-chip-add='without']").click();
      cy.get("[data-test-rankings-chip-search]").type("Phrolova");
      cy.get("[data-test-rankings-chip-option='Phrolova']").click();
      cy.location("hash", { timeout: 60000 }).should("match", /x=[^&]*PhrolovaS2R1,PhrolovaS6R5/);
      settled();
      cy.get(rows, { timeout: 60000 }).should(($rows) => {
        expect($rows.length).to.be.greaterThan(10);
        expect([...$rows].some((r) => (r.textContent ?? "").includes("Phrolova")), "no row fields Phrolova").to.eq(false);
      });
    });
  });

  it("lists a resonator with two loadouts on both: Electro Rover's led teams beside the teams she supports", () => {
    // found by the second check of this fix: her led loadout names its own build, and a chip named the other alone
    cy.visit("/rankings#r=ElectroRover");
    cy.location("hash", { timeout: 60000 }).should("match", /r=ElectroRoverS6,ElectroRoverS6R1(&|$)/);
    settled();
    cy.get("[data-test-rankings-chip='Electro Rover']").should("have.length", 1);
    cy.get(rows, { timeout: 60000 }).should(($rows) => {
      const text = [...$rows].map((r) => r.textContent ?? "");
      expect(text.length).to.be.greaterThan(2);
      expect(text.every((t) => t.includes("Electro Rover")), "every row fields her").to.eq(true);
      expect(text.some((t) => t.includes("Electro Rover S6R1")), "a team on her signature loadout").to.eq(true);
      expect(text.some((t) => /Electro Rover S6(?!R)/.test(t)), "a team on her other loadout").to.eq(true);
    });
  });
});
