// Wuthering Tools+ (batch 21, lane cls): the account pages hold still while they score. On a phone at 130 % text the
// /account hero used to be a short "Scoring your teams…" box (and, for the second the saved result was read, "No team
// you can field yet") that turned into the full best-team card when the first team landed: the tiles, the notices and
// "Share my roster" under it moved ~350 px down (layout shift 0.159 at 412 px). The card now has its finished shape
// from the first paint. Measured with a per-frame sampler installed before the app runs, so a state that lasts a few
// frames on a fast machine is still seen.
import { configOptimizer } from "./calculator/data/Cartethyia/data";

const S26 = { width: 412, height: 915 };

interface Sample {
  /** the page-relative top of the watched element */
  top: number;
  /** the hero had its best team (the finished state) on this frame */
  done: boolean;
}

/** v3, the Cartethyia account plus two armed teammates (a fieldable team), 130 % text from the first paint, and a
 *  sampler that records `selector`'s top on every frame into `win.__clsSamples`. */
function seed(selector: string) {
  const character = JSON.parse(configOptimizer.data.character);
  character.characters.Ciaccona = { weapon: "WoodlandAria" };
  character.characters.Chisa = { weapon: "Kumokiri", weapons: { Kumokiri: { refinement: "5" } } };
  return {
    onBeforeLoad(win: Window & { __clsSamples?: Sample[] }) {
      win.sessionStorage.clear(); // score on this visit, never a previous test's cached ranking
      win.localStorage.setItem("character", JSON.stringify(character));
      win.localStorage.setItem("inventory", configOptimizer.data.inventory);
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false };
      win.localStorage.setItem("settings", JSON.stringify(settings));
      win.document.documentElement.style.fontSize = "130%";
      const samples: Sample[] = (win.__clsSamples = []);
      const tick = () => {
        const el = win.document.querySelector(selector);
        const hero = win.document.querySelector("[data-test-account-hero]");
        if (el && hero) samples.push({ top: el.getBoundingClientRect().top + win.scrollY, done: !!win.document.querySelector("[data-test-account-hero-damage]") });
        if (samples.length < 20000) win.requestAnimationFrame(tick);
      };
      win.requestAnimationFrame(tick);
    },
  };
}

describe("the account pages hold still while they score (phone, 130 % text)", () => {
  beforeEach(() => {
    cy.viewport(S26.width, S26.height);
  });

  it("/account: the first tile under the hero does not move when the best team lands", () => {
    cy.visit("/account", seed('[data-test-account-kpi="characters"]'));
    // the run ends: the hero has its figure and the source badge no longer says it is scoring (30 s+: a worker run)
    cy.get("[data-test-account-hero-damage]", { timeout: 120000 }).invoke("text").should("match", /\d/);
    cy.get("[data-test-account-source]", { timeout: 120000 }).should("not.contain.text", "Scoring");
    cy.get('[data-test-account-kpi="characters"]').then(($tile) => {
      const final = $tile[0]!.getBoundingClientRect().top + ($tile[0]!.ownerDocument.defaultView?.scrollY ?? 0);
      cy.window().then((win) => {
        const samples = (win as unknown as { __clsSamples: Sample[] }).__clsSamples;
        const before = samples.filter((s) => !s.done);
        // the sampler saw the page before the team landed (otherwise the test proves nothing)
        expect(before.length, "frames sampled before the best team landed").to.be.greaterThan(0);
        const worst = Math.max(...before.map((s) => Math.abs(s.top - samples[samples.length - 1]!.top)));
        // the old card: the tile sat far higher until the team landed (353 px in Cypress without the fix);
        // the placeholders are within a few px (2.6 px measured: the name's chips at this account's length)
        expect(worst, "how far the first tile moved when the best team landed (px)").to.be.at.most(4);
        expect(Math.abs(samples[samples.length - 1]!.top - final), "sampler agrees with the page").to.be.at.most(2);
      });
    });
  });
});
