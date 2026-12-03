// Wuthering Tools+ — /matrix, the Endstate Matrix plan (src/sim/matrix/), in the v3 UI: the fixture account plus six
// armed resonators (a two-Vigor Shorekeeper and three Matrix kits among them) is solved by Riley's engine in the real
// worker with Matrix Buffs on and packed with his own packing. The plan's sums and Vigor, the mode's team limit, the
// Emergency Agent, a pin, a team ruled out, a resonator left out and what the choices cost; the saved result on the
// next visit; the empty state; a phone at 360 px and at 412 px with 130 % text. No figure of the engine is pinned.
import { configOptimizer } from "./calculator/data/Cartethyia/data";

const PREFS = "wtplus:matrix:prefs";
const SOLVE = { timeout: 120000 };

function seed(options: { empty?: boolean; fontScale?: number; prefs?: Record<string, unknown> } = {}) {
  const character = JSON.parse(configOptimizer.data.character);
  Object.assign(character.characters, {
    Ciaccona: { weapon: "WoodlandAria" },
    Chisa: { weapon: "Kumokiri" },
    Shorekeeper: { weapon: "StellarSymphony" },
    Camellya: { weapon: "RedSpring" },
    Carlotta: { weapon: "TheLastDance" },
    Zhezhi: { weapon: "RimeDrapedSprouts" },
  });
  return {
    onBeforeLoad(win: Window) {
      win.sessionStorage.clear();
      if (options.prefs) win.localStorage.setItem(PREFS, JSON.stringify(options.prefs));
      else win.localStorage.removeItem(PREFS);
      if (!options.empty) {
        win.localStorage.setItem("character", JSON.stringify(character));
        win.localStorage.setItem("inventory", configOptimizer.data.inventory as string);
      }
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false };
      win.localStorage.setItem("settings", JSON.stringify(settings));
    },
    onLoad(win: Window) {
      if (!options.fontScale) return;
      const style = win.document.createElement("style");
      style.textContent = `html { font-size: ${options.fontScale * 100}%; }`;
      win.document.head.appendChild(style);
    },
  };
}

const num = (text: string): number => Number(text.replace(/[^\d.]/g, ""));

interface Shown {
  ids: string[];
  dpr: number[];
  total: number;
  score: number;
  vigorUsed: number;
  vigorOf: number;
  count: number;
}

/** What the page shows of the plan, once it is settled. */
function shown(): Cypress.Chainable<Shown> {
  cy.get("[data-test-matrix-progress]").should("not.exist");
  return cy.get("[data-test-matrix-summary]").then(($summary) => {
    const doc = $summary[0].ownerDocument;
    const cards = Array.from(doc.querySelectorAll<HTMLElement>("[data-test-matrix-team]"));
    const [vigorUsed, vigorOf] = doc.querySelector("[data-test-matrix-vigor]")!.textContent!.split("of").map(num);
    return {
      ids: cards.map((c) => c.getAttribute("data-test-matrix-team")!),
      dpr: cards.map((c) => num(c.querySelector("[data-test-matrix-team-dpr]")!.textContent!)),
      total: num(doc.querySelector("[data-test-matrix-total]")!.textContent!),
      score: num(doc.querySelector("[data-test-matrix-score]")!.textContent!),
      vigorUsed: vigorUsed!,
      vigorOf: vigorOf!,
      count: num(doc.querySelector("[data-test-matrix-team-count]")!.textContent!.split("of")[0]!),
    };
  });
}

/** The rules every plan on screen keeps: the sums add up, nobody is fielded past their Vigor. */
function expectLegal(s: Shown, vigor: Record<string, number> = {}): void {
  expect(s.ids.length, "teams").to.equal(s.count);
  expect(s.dpr.reduce((a, b) => a + b, 0), "the teams add up to the Account DPR").to.equal(s.total);
  expect(s.vigorUsed, "three Vigor a team").to.equal(s.ids.length * 3);
  expect(s.vigorUsed).to.be.at.most(s.vigorOf);
  expect([...s.dpr].sort((a, b) => b - a), "strongest first").to.deep.equal(s.dpr);
  const used: Record<string, number> = {};
  for (const id of s.ids) for (const k of id.split("+")) used[/^rover/i.test(k) ? "Rover" : k] = (used[/^rover/i.test(k) ? "Rover" : k] ?? 0) + 1;
  for (const [k, n] of Object.entries(used)) expect(n, `${k} fielded ${n} times`).to.be.at.most(vigor[k] ?? (["Shorekeeper", "Baizhi", "Buling", "Verina"].includes(k) ? 2 : 1));
}

describe("Matrix plan (/matrix)", () => {
  beforeEach(() => {
    cy.viewport(1440, 900);
  });

  it("plans the account's teams within Vigor, and follows the mode, the Emergency Agent and the player's choices", () => {
    cy.visit("/matrix", seed());
    cy.title().should("eq", "Matrix plan — Wuthering Waves Calculator & Optimizer");
    cy.get("[data-test-matrix-teams] [data-test-matrix-team]", SOLVE).should("have.length.at.least", 2);
    cy.get("[data-test-matrix-checked]").invoke("text").should("match", /\d+ team builds solved · \d+ teams you can field/);
    cy.get("[data-test-matrix-rules]").should("contain.text", "1 Vigor is spent").and("contain.text", "Riley31415's wuwa_calc");
    cy.get("[data-test-matrix-cost]").should("not.exist");

    let first: Shown;
    shown().then((s) => {
      first = s;
      expectLegal(s);
      expect(s.total).to.be.greaterThan(0);
      expect(s.score).to.be.greaterThan(0);
      // Shorekeeper has two Vigor and the plan may spend both; nobody else of this account's 5-stars has
      expect(s.ids.length).to.be.at.least(3);
    });
    // a Matrix kit is fielded with its buff on, and the account's own echoes are told from a standard build
    cy.get("[data-test-matrix-team]").contains("Matrix Buff").should("exist");
    cy.get('[data-test-matrix-member="Cartethyia"] [data-test-matrix-member-unbuilt]').should("not.exist");
    cy.get('[data-test-matrix-member="Carlotta"] [data-test-matrix-member-unbuilt]').should("exist");
    cy.get("[data-test-matrix-unbuilt-note]").should("contain.text", "Carlotta");
    // the two ways on: the row's own rotation (its key with the members beside it) and its page on Riley's table
    cy.get("[data-test-matrix-team]").first().within(() => {
      cy.get("[data-test-matrix-rotation]").invoke("attr", "href").should("match", /^\/rotation#team=t\d+-.+&chars=[^,]+,[^,]+,[^,]+$/);
      cy.get("[data-test-matrix-rankings]").invoke("attr", "href").should("match", /^\/rankings#mx=true&tc=mine&sb=m&t=t\d+-/);
    });

    // Stability Accords: three teams at most, never more damage than without the limit
    cy.get('[data-test-matrix-mode="stability"]').click();
    cy.get('[data-test-matrix-mode="stability"]').should("have.attr", "aria-pressed", "true");
    shown().then((s) => {
      expectLegal(s);
      expect(s.ids.length).to.equal(3);
      expect(s.total).to.be.at.most(first.total);
    });
    cy.get("[data-test-matrix-team-count]").should("contain.text", "of 3");
    cy.get("[data-test-matrix-bench-limit]").should("contain.text", "team limit is reached");
    cy.get('[data-test-matrix-mode="expansion"]').click();
    cy.get("[data-test-matrix-bench-limit]").should("not.exist");

    // the Emergency Agent's extra point: one more Vigor in the pool, never less damage
    cy.get("[data-test-matrix-emergency]").select("Cartethyia");
    cy.then(() => cy.get("[data-test-matrix-vigor]").should("contain.text", `of ${first.vigorOf + 1}`));
    shown().then((s) => {
      expectLegal(s, { Cartethyia: 2 });
      expect(s.total).to.be.at.least(first.total);
    });
    cy.get("[data-test-matrix-emergency]").select("None");
    cy.then(() => cy.get("[data-test-matrix-vigor]").should("contain.text", `of ${first.vigorOf}`));
    shown().then((s) => expect(s.total).to.equal(first.total));

    // pin a team the plan left out: it is fielded, the rest is planned around it, and the cost is said
    cy.get("[data-test-matrix-others] > summary").click();
    cy.get("[data-test-matrix-other]").first().invoke("attr", "data-test-matrix-other").then((id) => {
      cy.get(`[data-test-matrix-other-pin="${id}"]`).click();
      cy.get(`[data-test-matrix-team="${id}"] [data-test-matrix-team-pinned]`).should("be.visible");
      shown().then((s) => {
        expectLegal(s);
        expect(s.ids).to.include(id);
        expect(s.total).to.be.at.most(first.total);
      });
      cy.get("[data-test-matrix-cost]").invoke("text").should("match", /Your choices cost (nothing|[\d,]+ DPR)/);
      // rule the pinned team out instead: gone from the plan, listed as ruled out, and allowed again from its chip
      cy.get(`[data-test-matrix-team="${id}"] [data-test-matrix-ban]`).click();
      cy.get(`[data-test-matrix-team="${id}"]`).should("not.exist");
      cy.get(`[data-test-matrix-banned-chip="${id}"]`).should("be.visible");
      cy.window().then((win) => expect(JSON.parse(win.localStorage.getItem(PREFS)!)).to.deep.include({ pinned: [], banned: [id] }));
      cy.get(`[data-test-matrix-banned-chip="${id}"]`).click();
      cy.get("[data-test-matrix-banned]").should("not.exist");
    });

    // leave a fielded resonator out: in no team, on the bench as left out, with what having them back would add
    cy.get("[data-test-matrix-exclude]").select("Cartethyia");
    cy.get('[data-test-matrix-excluded-chip="Cartethyia"]').should("contain.text", "DPR if back");
    cy.get('[data-test-matrix-member="Cartethyia"]').should("not.exist");
    cy.get('[data-test-matrix-bench-row="Cartethyia"]').should("contain.text", "left out by you");
    shown().then((s) => {
      expectLegal(s);
      expect(s.total).to.be.lessThan(first.total);
    });
    cy.get("[data-test-matrix-cost]").should("contain.text", "Your choices cost").and("contain.text", "The best plan reaches");
    cy.get("[data-test-matrix-reset]").click();
    cy.get("[data-test-matrix-cost]").should("not.exist");
    cy.get('[data-test-matrix-member="Cartethyia"]').should("exist");
    shown().then((s) => expect(s.ids).to.deep.equal(first.ids));
  });

  it("opens the saved plan on the next visit without solving again, and keeps the choices", () => {
    cy.visit("/matrix", seed({ prefs: { v: 1, emergency: null, maxTeams: 3, exclude: [], pinned: [], banned: [] } }));
    cy.get("[data-test-matrix-teams] [data-test-matrix-team]", SOLVE).should("have.length", 3);
    cy.get("[data-test-matrix-saved]").should("not.exist");
    shown().then((first) => {
      // a new tab: this tab's memory goes with the reload, only the saved results can answer
      cy.window().then((win) => win.sessionStorage.clear());
      cy.reload();
      cy.get("[data-test-matrix-saved]", { timeout: 15000 }).should("contain.text", "saved");
      cy.get("[data-test-matrix-progress]").should("not.exist");
      cy.get('[data-test-matrix-mode="stability"]').should("have.attr", "aria-pressed", "true");
      shown().then((again) => expect(again).to.deep.equal(first));
    });
    // Recompute solves it fresh
    cy.get("[data-test-matrix-recompute]").click();
    cy.get("[data-test-matrix-progress]").should("exist");
    cy.get("[data-test-matrix-progress]", SOLVE).should("not.exist");
    cy.get("[data-test-matrix-saved]").should("not.exist");
  });

  it("asks for an account where there is none, and solves nothing", () => {
    cy.visit("/matrix", seed({ empty: true }));
    cy.get("[data-test-matrix-empty]").should("contain.text", "Import your account");
    cy.get("[data-test-matrix-progress]").should("not.exist");
    cy.get("[data-test-matrix-summary]").should("not.exist");
    cy.get("[data-test-matrix-rules]").should("be.visible");
  });

  it("is in the Tools+ menu and on the What's new page", () => {
    cy.visit("/whats-new", seed());
    cy.contains("Matrix plan: which teams to field in the Endstate Matrix").should("exist");
    cy.get(".plus-nav--rail > summary").should("be.visible").click();
    cy.get("[data-test-nav-plus-menu]:visible").contains("[data-test-nav-plus-page]", "Matrix plan").click();
    cy.location("pathname").should("eq", "/matrix");
  });

  for (const [width, height, fontScale] of [
    [360, 800, 1],
    [412, 915, 1.3],
  ] as const) {
    it(`fits a ${width} px phone at ${fontScale * 100} % text: the plan, its controls and the folded lists`, () => {
      cy.viewport(width, height);
      cy.visit("/matrix", seed({ fontScale }));
      cy.get("[data-test-matrix-teams] [data-test-matrix-team]", SOLVE).should("have.length.at.least", 2);
      cy.get("[data-test-matrix-progress]").should("not.exist");
      cy.get("[data-test-matrix-worth] > summary").click();
      cy.get("[data-test-matrix-others] > summary").click();
      cy.get("[data-test-matrix-other]").should("have.length.at.least", 1);
      cy.get("[data-test-matrix-exclude]").select("Shorekeeper");
      cy.get('[data-test-matrix-excluded-chip="Shorekeeper"]').should("be.visible");
      cy.document().then((doc) => {
        const view = doc.documentElement.clientWidth;
        expect(doc.documentElement.scrollWidth, "no sideways scroll").to.be.at.most(view);
        const over = Array.from(doc.querySelectorAll<HTMLElement>("[data-test-matrix] *")).filter((el) => el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().right > view + 0.5);
        expect(over.map((el) => `${el.tagName}.${el.className}`), "past the right edge").to.deep.equal([]);
        // the big numbers stay whole: no figure wraps mid-number
        for (const el of Array.from(doc.querySelectorAll<HTMLElement>(".mx-stats dd, [data-test-matrix-team-dpr]"))) {
          expect(el.getBoundingClientRect().height, `${el.textContent} on one line`).to.be.lessThan(parseFloat(getComputedStyle(el).fontSize) * 2);
        }
        // every control a 40 px target (phone.css § 33 and § 46)
        const controls = "[data-test-matrix-mode], [data-test-matrix-emergency], [data-test-matrix-exclude], [data-test-matrix-pin], [data-test-matrix-ban], [data-test-matrix-rotation], [data-test-matrix-rankings], [data-test-matrix-excluded-chip], [data-test-matrix-other-pin], [data-test-matrix-other-ban], [data-test-matrix-recompute], [data-test-matrix-reset], [data-test-matrix-others-filter], [data-test-matrix-worth] > summary, [data-test-matrix-others] > summary";
        const targets = Array.from(doc.querySelectorAll<HTMLElement>(controls)).filter((el) => el.getClientRects().length);
        expect(targets.length, "controls measured").to.be.at.least(20);
        // the laid-out height: a button that has just appeared is drawn at 95 % for a quarter second (daisyUI's pop)
        for (const el of targets) expect(el.offsetHeight, `${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 30)}: target height`).to.be.at.least(40);
        // the phone header names the page, so the H1 is for screen readers only
        expect(doc.querySelector("[data-test-matrix] > header h1")!.getBoundingClientRect().width, "the H1 the header repeats").to.be.at.most(1);
      });
    });
  }
});
