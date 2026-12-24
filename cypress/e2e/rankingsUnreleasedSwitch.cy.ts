// Wuthering Tools+ (2026-12-02, David: "add a toggle for the resonators that aren't currently in the game to be added
// to the team rankings"): the "Unreleased resonators" switch on /rankings (src/sim/rankings/unreleased.ts). Off, the
// released-only rule of rankingsUnreleased.cy.ts holds. On, the teams of the resonators Riley's list fields ahead of
// their release are listed, a team of theirs opens with nothing to import, and at My account they count as owned.
// His Tier list keeps the rule either way. The fixture is the Cartethyia account (public data).
import { configOptimizer } from "./calculator/data/Cartethyia/data";

// Anna was the other one until version 4.0 (2026-12-22)
const UNRELEASED = /\bLucielle\b/;
const KEY = "wt.rankings.unreleased";

function seed(extra: (win: Window) => void = () => {}) {
  return {
    onBeforeLoad(win: Window) {
      win.localStorage.setItem("character", configOptimizer.data.character);
      win.localStorage.setItem("inventory", configOptimizer.data.inventory);
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false };
      win.localStorage.setItem("settings", JSON.stringify(settings));
      extra(win);
    },
  };
}

const settled = () => {
  cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
  cy.get(".skittle-root #app .gotodetail[data-team]", { timeout: 60000 }).should("have.length.greaterThan", 10);
};
/** The fixture account owns Cartethyia alone, and Lucielle's team with Cartethyia needs Lynae beside them (the one with
 *  Anna was enough while Anna counted as unreleased too). */
const withLynae = (win: Window) => {
  const store = JSON.parse(win.localStorage.getItem("character")!);
  const list = store.characters ?? store;
  list.Lynae = { ...list.Cartethyia, weapon: "SpectrumBlaster", rotations: [], builds: [], activeBuildId: null };
  win.localStorage.setItem("character", JSON.stringify(store));
};
/** his "N teams" line over the grid */
const teamCount = () =>
  cy
    .get(".skittle-root #teamCount")
    .invoke("text")
    .then((t) => Number(/([\d,]+) teams/.exec(t)![1]!.replace(/,/g, "")));

describe("Team rankings: the Unreleased resonators switch", () => {
  it("lists their teams at one of Riley's tiers, opens one with nothing to import, and goes back to released only", () => {
    cy.viewport(1440, 900);
    cy.visit("/rankings#tc=s0r1", seed());
    settled();
    cy.get("[data-test-rankings-unreleased]").should("not.be.checked");
    cy.get(".skittle-root #app").invoke("text").should("not.match", UNRELEASED);
    teamCount().as("off");

    cy.get("[data-test-rankings-unreleased]").check();
    cy.get(".skittle-root #app", { timeout: 60000 }).invoke("text").should("match", UNRELEASED);
    settled();
    cy.window().its("localStorage").invoke("getItem", KEY).should("eq", "1");
    cy.get<number>("@off").then((off) => teamCount().should("be.greaterThan", off));
    teamCount().as("on");
    // the chips' picker lists them as unreleased, not as "not owned"
    cy.get('[data-test-rankings-chip-add="with"]').click();
    cy.get('[data-test-rankings-chip-option="Lucielle"]').scrollIntoView().should("contain.text", "unreleased").and("not.contain.text", "not owned");
    cy.get("body").type("{esc}");

    // this browser keeps the choice (a fresh load of the same tier: a bare reload would open on My account, the
    // page's default once the tier in the address is his default)
    cy.visit("/whats-new", seed());
    cy.visit("/rankings#tc=s0r1", seed());
    settled();
    cy.get("[data-test-rankings-unreleased]").should("be.checked");
    cy.get<number>("@on").then((on) => teamCount().should("eq", on));

    // a team of theirs opens: read, not imported
    cy.get('.skittle-root .trow[data-members*="Lucielle"]').first().find(".gotodetail").first().click();
    cy.get(".skittle-root.wt-detail", { timeout: 60000 }).should("exist");
    cy.get("[data-test-rankings-import-unreleased]").should("be.visible").and("contain.text", "Not released yet");
    cy.get("[data-test-rankings-import-team]").should("not.be.visible");
    cy.get("[data-test-rankings-rotation]").should("not.be.visible");
    cy.get("[data-test-rankings-strip-own]").filter(':contains("unreleased")').should("have.length.at.least", 1);
    cy.location("hash").should("match", /[#&]t(eam)?=/).as("teamHash", { type: "static" });

    // turned off after Back (an open team on a desktop has none of the list's filters since batch 36): released only, and
    // the same link says why it opens the table
    cy.get("[data-test-rankings-unreleased]").should("not.exist");
    cy.get("#backLink").click();
    cy.get("[data-test-rankings-unreleased]").uncheck();
    cy.get(".skittle-root").should("not.have.class", "wt-detail");
    settled();
    // the player turned it off: no line explaining why the team is gone
    cy.get("[data-test-rankings-refused-link]").should("not.exist");
    cy.get(".skittle-root #app").invoke("text").should("not.match", UNRELEASED);
    cy.get<number>("@off").then((off) => teamCount().should("eq", off));
    cy.window().its("localStorage").invoke("getItem", KEY).should("eq", null);
    cy.get<string>("@teamHash").then((hash) => {
      cy.visit("/whats-new", seed());
      cy.visit(`/rankings${hash}`, seed());
      cy.get("[data-test-rankings-refused-link]", { timeout: 60000 }).should("contain.text", "has not released yet").and("contain.text", "Unreleased resonators");
      settled();
      cy.get(".skittle-root #app").invoke("text").should("not.match", UNRELEASED);
      // an ordinary team's page keeps its Import
      cy.get(".skittle-root #app .gotodetail[data-team]").first().click();
      cy.get(".skittle-root.wt-detail", { timeout: 60000 }).should("exist");
      cy.get("[data-test-rankings-import-team]").should("be.visible");
      cy.get("body").find("[data-test-rankings-import-unreleased]:visible").should("not.exist");
    });
  });

  it("at My account they count as owned (Teams I can field lists their teams), and the Tier list stays released only", () => {
    cy.viewport(1440, 900);
    cy.visit("/rankings#tc=mine", seed(withLynae));
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root #app .gotodetail[data-team]", { timeout: 60000 }).should("have.length.greaterThan", 0);
    cy.get("[data-test-rankings-owned-only]").should("be.checked");
    cy.get(".skittle-root #app").invoke("text").should("not.match", UNRELEASED);
    teamCount().as("off");
    // every row before: figures to compare after (the switch must not move a released team's number)
    cy.get(".skittle-root .trow[data-team][data-total]").first().then(($r) => cy.wrap({ team: $r.attr("data-team"), total: $r.attr("data-total") }).as("top"));

    cy.get("[data-test-rankings-unreleased]").check();
    cy.get(".skittle-root #app", { timeout: 180000 }).invoke("text").should("match", UNRELEASED);
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get<number>("@off").then((off) => teamCount().should("be.greaterThan", off));
    cy.get<{ team: string; total: string }>("@top").then(({ team, total }) => {
      cy.get(`.skittle-root .trow[data-team="${team}"]`).should("have.attr", "data-total", total);
    });
    teamCount().as("on");

    // his Tier list reads the same team list and account: nobody unreleased there, and back here they are listed again
    cy.window().then((w) => {
      w.history.pushState(w.history.state, "", "/tier-list?view=table");
      w.dispatchEvent(new PopStateEvent("popstate", { state: w.history.state }));
    });
    cy.get(".wt-riley-tierlist .tcard", { timeout: 180000 }).should("have.length.greaterThan", 30);
    cy.get(".wt-riley-pages #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".wt-riley-pages").invoke("prop", "outerHTML").should("not.match", /Lucielle/);
    cy.go("back");
    cy.location("pathname").should("eq", "/rankings");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root #app", { timeout: 60000 }).invoke("text").should("match", UNRELEASED);
    cy.get<number>("@on").then((on) => teamCount().should("eq", on));

    // off again: the account's own list, as it was
    cy.get("[data-test-rankings-unreleased]").uncheck();
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root #app").invoke("text").should("not.match", UNRELEASED);
    cy.get<number>("@off").then((off) => teamCount().should("eq", off));
  });

  it("a pinned row and a compare of theirs go when the switch is turned off, and a refused link's line when it is turned on", () => {
    const THEIRS = '.skittle-root .trow[data-members*="Lucielle"]';
    cy.viewport(1440, 900);
    cy.visit("/rankings#tc=s0r1", seed((win) => win.localStorage.setItem(KEY, "1")));
    settled();
    // the address of a team of theirs, for the refused link below
    cy.get(THEIRS).first().find(".gotodetail").first().click();
    cy.get(".skittle-root.wt-detail", { timeout: 60000 }).should("exist");
    cy.location("hash").should("match", /[#&]t(eam)?=/).as("teamHash", { type: "static" });
    cy.get(".skittle-root #backLink").click();
    cy.get(".skittle-root").should("not.have.class", "wt-detail");
    settled();
    // a row of theirs pinned (his pins are listed "whatever every other filter says"), and a Sequences compare of
    // Lucielle's opened through the address, as a shared link would
    cy.get(THEIRS).first().find("[data-pin]").click();
    cy.get(".skittle-root [data-pin].on").should("have.length", 1);
    cy.location("hash").should("contain", "pin=");
    cy.location("hash").then((hash) => {
      cy.visit("/whats-new", seed());
      cy.visit(`/rankings${hash}&cq=Lucielle`, seed());
    });
    settled();
    cy.get(".skittle-root [data-pin].on").should("have.length", 1);
    cy.get('.skittle-root .rchip[data-axis="sequences"][data-resonator="Lucielle"]').should("exist");

    cy.get("[data-test-rankings-unreleased]").uncheck();
    settled();
    cy.get(THEIRS).should("not.exist");
    cy.get(".skittle-root [data-pin].on").should("not.exist");
    cy.get('.skittle-root .rchip[data-resonator="Lucielle"]').should("not.exist");
    cy.get(".skittle-root").invoke("prop", "outerHTML").should("not.match", /Lucielle/);
    cy.location("hash").should("not.contain", "pin=").and("not.contain", "cq=");

    // the same pin and compare arriving by link with the switch off: dropped as the page opens
    cy.get<string>("@teamHash").then(() => {
      cy.visit("/whats-new", seed());
      cy.visit("/rankings#tc=s0r1&cq=Lucielle&cw=Lucielle", seed());
      settled();
      cy.get('.skittle-root .rchip[data-resonator="Lucielle"]').should("not.exist");
      cy.location("hash").should("not.contain", "cq=").and("not.contain", "cw=");
    });

    // a link to a team of theirs is refused with a line that names the switch; turning it on takes the line away and
    // opens the team the link asked for
    cy.get<string>("@teamHash").then((hash) => {
      cy.visit("/whats-new", seed());
      cy.visit(`/rankings${hash}`, seed());
      cy.get("[data-test-rankings-refused-link]", { timeout: 60000 }).should("contain.text", "Unreleased resonators");
      settled();
      cy.get("[data-test-rankings-unreleased]").check();
      cy.get("[data-test-rankings-refused-link]").should("not.exist");
      cy.get(".skittle-root.wt-detail", { timeout: 60000 }).should("exist");
      cy.get("[data-test-rankings-import-unreleased]").should("be.visible");
      cy.location("hash").should("eq", hash);
    });
  });

  it("on a phone the switch is in the options menu, and a card says who is unreleased (v3, 130 % text)", () => {
    cy.viewport(412, 915);
    cy.visit("/rankings#tc=s0r1", {
      ...seed(),
      onLoad(win: Window) {
        const style = win.document.createElement("style");
        style.textContent = "html { font-size: 130% !important; }";
        win.document.head.appendChild(style);
      },
    });
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get("[data-test-rankings-card]", { timeout: 90000 }).should("have.length.greaterThan", 0);
    cy.get('[data-test-rankings-card-own][data-kind="unreleased"]').should("not.exist");
    cy.get("[data-test-rankings-menu]").click();
    cy.get("[data-test-rankings-unreleased-note]").should("be.visible").and("contain.text", "ahead of the release");
    cy.get("[data-test-rankings-unreleased]").check();
    cy.get("[data-test-rankings-unreleased-note]").should("contain.text", "can be read, not imported");
    cy.get("body").type("{esc}");
    cy.get('[data-test-rankings-card-own][data-kind="unreleased"]', { timeout: 60000 }).should("have.length.at.least", 1).first().should("have.text", "unreleased");
    cy.document().then((doc) => expect(doc.documentElement.scrollWidth, "no sideways scroll").to.be.at.most(412));
    cy.get('[data-test-rankings-card-own][data-kind="unreleased"]').first().closest("[data-test-rankings-card]").click();
    cy.get(".skittle-root.wt-detail", { timeout: 60000 }).should("exist");
    cy.get("[data-test-rankings-import-unreleased]").should("be.visible").then(($n) => {
      const r = $n[0]!.getBoundingClientRect();
      expect(r.left).to.be.at.least(0);
      expect(r.right).to.be.at.most(412);
    });
  });
});
