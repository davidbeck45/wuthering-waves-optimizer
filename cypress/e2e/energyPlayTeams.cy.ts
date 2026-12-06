// Wuthering Tools+ batch 8: "Teams I play" in the v3 UI. A resonator in no saved team has no Energy Regen need the app
// knows, so the Transducers tab keeps their Energy Regen lines and says so. Marking the team they play on /energy (or on
// the tab itself) gives them the need of that team: the tab reads again by itself and the note goes; removing the mark
// brings it back. Seeded with the Echo Lab unit-test fixture (public data only): Galbrena and Zani wear Energy Regen
// lines and are in no saved team; the scan measures the compositions the account can field.
import * as fixtureModule from "../../src/sim/echoLab/__fixtures__/echoLabAccount.json";

type Account = { characters: Record<string, unknown>; echoes: Array<{ echoId: string }>; equipped: Record<string, unknown> };
const fixture = ((fixtureModule as unknown as { default?: Account }).default ?? fixtureModule) as unknown as Account;

const RUN = { timeout: 90000 };
const TEAM = "Baizhi+Galbrena+Mortefi";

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
      style.textContent = `html { font-size: ${fontScale * 100}%; }`;
      win.document.head.appendChild(style);
    },
  };
}

function waitForRun(): void {
  cy.get("[data-test-tdx-progress]", RUN).should(($p) => {
    const m = $p.text().match(/(\d+) of (\d+) echoes read/);
    expect(m, $p.text()).to.not.equal(null);
    expect(m![1]).to.eq(m![2]);
    expect(Number(m![2])).to.be.greaterThan(0);
    expect($p.attr("data-running")).to.eq("no");
  });
}

/** Galbrena's rows on the tab: every one says Galbrena's Energy Regen is kept with no need known (true), or none does (false) */
function galbrenaKept(kept: boolean): void {
  cy.get('[data-test-tdx-row^="Galbrena|"]', RUN).should("have.length.at.least", 1);
  cy.get('[data-test-tdx-row^="Galbrena|"] [data-test-tdx-row-er-kept]').should(kept ? "have.length.at.least" : "have.length", kept ? 1 : 0);
  if (kept) cy.get('[data-test-tdx-row^="Galbrena|"] [data-test-tdx-row-er-kept]').first().should("contain.text", "knows no Energy Regen need for Galbrena");
}

function noOverflow(label: string): void {
  cy.document().then((doc) => {
    const w = doc.documentElement.clientWidth;
    expect(doc.documentElement.scrollWidth, `${label}: page width`).to.be.at.most(w);
    const over = [...doc.querySelectorAll("[data-test-tdx-needs] *, [data-test-energy-play] *")].filter((e) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.right > w + 0.5;
    });
    expect(over.map((e) => `${e.tagName}.${e.className}`), `${label}: past the right edge`).to.deep.equal([]);
  });
}

function scanOnEnergy(): void {
  cy.visit("/energy", seed());
  cy.get("[data-test-energy-play]", RUN).should("contain.text", "The app reads each member's Energy Regen need from the teams you save and the ones you mark here.");
  cy.get("[data-test-energy-play-empty]").should("be.visible");
  cy.get("[data-test-energy-scan]").click();
  cy.get(`[data-test-energy-checked-team="${TEAM}"]`, RUN).should("exist");
  cy.get("[data-test-energy-scan-progress]", RUN).should("not.exist");
}

describe("Energy check: Teams I play", () => {
  it("says the summary tiles count the saved teams only once a team is marked as played (second check)", () => {
    cy.viewport(412, 915);
    const s = seed(1.3);
    cy.visit("/energy", {
      ...s,
      onBeforeLoad(win: Window) {
        s.onBeforeLoad(win);
        const saved = { id: "pt-saved", name: "Saved", characterIds: ["Cartethyia", "Ciaccona", "Chisa"], buildIds: [null, null, null], actions: [], duration: null };
        win.localStorage.setItem("teamRotations", JSON.stringify({ teams: [saved], favoriteTeamIds: [], favoritePresetNames: [] }));
        win.localStorage.setItem("wtplus:energy:playTeams", JSON.stringify({ v: 1, teams: [{ characterIds: TEAM.split("+"), at: 1 }] }));
      },
    });
    cy.get("[data-test-energy-summary]", RUN).should("be.visible");
    cy.get("[data-test-energy-kpi-scope]").should("contain.text", "These tiles count your saved teams only");
  });

  it("a team marked as played on /energy gives its member the need on the Transducers tab, and removing it takes it away", () => {
    cy.viewport(1280, 900);
    // before: Galbrena is in no team the app knows, so Galbrena's Energy Regen is kept and the tab says why
    cy.visit("/echo-lab?tab=transducers", seed());
    waitForRun();
    galbrenaKept(true);
    cy.get('[data-test-tdx-needs-row="Galbrena"]').should("contain.text", "No team with Galbrena is measured yet");

    scanOnEnergy();
    // a whole-team mark here speaks for every member: the row says whose need it raises, and after it each of them has one
    const raised: string[] = [];
    cy.get(`[data-test-energy-checked-team="${TEAM}"] [data-test-energy-play-raises]`)
      .should("contain.text", "Marking it raises the Energy Regen need of")
      .and("contain.text", "Galbrena from none to")
      .invoke("text")
      .then((text) => raised.push(...[...text.matchAll(/(\w+) from none to/g)].map((m) => m[1]!)));
    cy.get(`[data-test-energy-checked-team="${TEAM}"] [data-test-energy-play-toggle]`).should("have.attr", "aria-pressed", "false").click();
    cy.get(`[data-test-energy-checked-team="${TEAM}"] [data-test-energy-play-toggle]`).should("have.attr", "aria-pressed", "true");
    cy.get(`[data-test-energy-play-team="${TEAM}"]`).should("contain.text", "Galbrena");
    cy.get('[data-test-energy-floor="Galbrena"]', RUN).should("contain.text", "a team you play");
    cy.then(() => raised.forEach((id) => cy.get(`[data-test-energy-floor="${id}"]`).should("exist")));
    cy.get(`[data-test-energy-checked-team="${TEAM}"] [data-test-energy-play-raises]`).should("not.exist");
    cy.get(`[data-test-energy-play-team="${TEAM}"] [data-test-energy-play-only]`).should("not.exist");
    cy.window().its("localStorage").invoke("getItem", "wtplus:energy:playTeams").should("contain", "Galbrena").and("not.contain", "only");
    // the measurement is kept on a short timer: the tab reads it back instead of measuring again
    cy.window().its("localStorage").invoke("getItem", "wtplus:energy:v1").should("contain", "Galbrena");

    cy.visit("/echo-lab?tab=transducers", seed());
    waitForRun();
    galbrenaKept(false);
    cy.get('[data-test-tdx-needs-row="Galbrena"]').should("not.exist");
    cy.get('[data-test-tdx-needs-row="Zani"]').should("exist");

    cy.visit("/energy", seed());
    cy.get(`[data-test-energy-play-team="${TEAM}"] [data-test-energy-play-remove]`, RUN).click();
    cy.get(`[data-test-energy-play-team="${TEAM}"]`).should("not.exist");
    cy.get("[data-test-energy-play-empty]").should("be.visible");
    cy.get('[data-test-energy-floor="Galbrena"]').should("not.exist");

    cy.visit("/echo-lab?tab=transducers", seed());
    waitForRun();
    galbrenaKept(true);
  });

  it("marks a team from the Transducers tab itself, which reads again by itself, and stays inside a phone at 130 % text", () => {
    cy.viewport(412, 915);
    cy.visit("/echo-lab?tab=transducers", seed(1.3));
    waitForRun();
    cy.get("[data-test-tdx-needs]").should("contain.text", "Which team do you play them in?");
    // folded to one line on a phone: open it
    cy.get("[data-test-tdx-needs-fold]").should("not.have.attr", "open");
    cy.get("[data-test-tdx-needs-count]").should("contain.text", "with no Energy Regen need known");
    cy.get("[data-test-tdx-needs-toggle]").click();
    noOverflow("412 px, nothing measured");
    cy.get("[data-test-tdx-needs-scan-start]").scrollIntoView().click();
    cy.get('[data-test-tdx-needs-row="Galbrena"] [data-test-tdx-needs-team]', RUN).should("contain.text", "Strongest measured team").and("contain.text", "damage per second");
    cy.get('[data-test-tdx-needs-row="Galbrena"] [data-test-tdx-needs-need]').should("contain.text", "Energy Regen; the build has");
    cy.get("[data-test-tdx-needs-all]").should("contain.text", "Use the strongest team for all 2");
    noOverflow("412 px, measured");
    cy.viewport(360, 800);
    noOverflow("360 px, measured");
    cy.get('[data-test-tdx-needs-row="Galbrena"] [data-test-tdx-needs-play]').scrollIntoView().click();
    // the tab reads every echo again on the new need: Galbrena leaves the list, Galbrena's rows lose the note
    cy.get('[data-test-tdx-needs-row="Galbrena"]', RUN).should("not.exist");
    waitForRun();
    galbrenaKept(false);
    cy.get('[data-test-tdx-needs-row="Zani"]').should("exist");
    noOverflow("360 px, after a mark");
    // the mark counts for Galbrena alone: the teammates' needs do not move.
    // WHICH team is Galbrena's strongest is the engine's answer and moves with Riley's updates (Baizhi + Galbrena +
    // Mortefi until his c37c7f4, 2026-11-30), so the team is read from the mark the page wrote, never named here.
    let marked: string[] = [];
    cy.window().its("localStorage").invoke("getItem", "wtplus:energy:playTeams").should((raw) => {
      const teams = JSON.parse(raw ?? "{}").teams;
      expect(teams).to.have.length(1);
      expect(teams[0].only).to.deep.equal(["Galbrena"]);
      expect(teams[0].characterIds, "the team Galbrena is played in").to.have.length(3).and.include("Galbrena");
      marked = teams[0].characterIds;
    });
    cy.visit("/energy", seed(1.3));
    cy.then(() => {
      const key = [...marked].sort().join("+"); // energyNeed.ts: a team's key is its members' keys, sorted
      const mates = marked.filter((id) => id !== "Galbrena");
      cy.get(`[data-test-energy-play-team="${key}"] [data-test-energy-play-only]`, RUN).should("contain.text", "Counts for Galbrena only");
      cy.get(`[data-test-energy-play-team="${key}"] [data-test-energy-play-not-counted]`).should("have.length", 2).and("contain.text", "not counted");
      cy.get('[data-test-energy-floor="Galbrena"]', RUN).should("exist");
      for (const mate of mates) cy.get(`[data-test-energy-floor="${mate}"]`).should("not.exist");
      noOverflow("360 px, /energy with a mark for one");
      // one control makes it the whole team
      cy.get(`[data-test-energy-play-team="${key}"] [data-test-energy-play-whole]`).click();
      cy.get(`[data-test-energy-play-team="${key}"] [data-test-energy-play-only]`).should("not.exist");
      cy.get(`[data-test-energy-play-team="${key}"] [data-test-energy-play-not-counted]`).should("not.exist");
    });
  });
});
