// Wuthering Tools+ on desktops and tablets (2026-11-02 desktop audit, track fix-desktop; src/sim/README.md "Desktop and
// tablet"). The v3 UI is seeded through onBeforeLoad (the support file seeds classic): Ryan's side rail from 1024 px,
// his phone header and bottom bar below. Public data only: the Cartethyia calculator fixture and the Echo Lab unit-test
// account (synthesised echoes).
import { configOptimizer } from "./calculator/data/Cartethyia/data";
import * as echoLabModule from "../../src/sim/echoLab/__fixtures__/echoLabAccount.json";

type LabAccount = { characters: Record<string, unknown>; echoes: Array<{ echoId: string }>; equipped: Record<string, unknown> };
// Cypress's webpack hands JSON over as the module itself (no default export)
const lab = ((echoLabModule as unknown as { default?: LabAccount }).default ?? echoLabModule) as unknown as LabAccount;

const RUN = { timeout: 60000 };
const PLAN_KEY = "wtplus:echoPlan:v1";

function v3(win: Window): void {
  const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
  settings.config = { ...settings.config, useClassicUi: false };
  win.localStorage.setItem("settings", JSON.stringify(settings));
}

/** the Cartethyia calculator account on the v3 UI */
const seedAccount = {
  onBeforeLoad(win: Window) {
    win.sessionStorage.clear();
    win.localStorage.removeItem(PLAN_KEY);
    win.localStorage.setItem("character", configOptimizer.data.character);
    win.localStorage.setItem("inventory", configOptimizer.data.inventory as string);
    v3(win);
  },
};

/** the Echo Lab test account on the v3 UI */
const seedLab = {
  onBeforeLoad(win: Window) {
    win.sessionStorage.clear();
    win.localStorage.setItem("character", JSON.stringify({ characters: lab.characters, activeCharacter: "Cartethyia" }));
    win.localStorage.setItem("inventory", JSON.stringify({ echoes: lab.echoes, equipped: lab.equipped, echoPresets: [], equippedPresets: {} }));
    v3(win);
  },
};

function expectNoSidewaysScroll(label: string): void {
  cy.document().should((doc) => {
    expect(doc.documentElement.scrollWidth, `${label}: page width`).to.be.at.most(doc.documentElement.clientWidth);
  });
}

describe("desktop and tablet layouts", () => {
  it("Echo Lab lays its verdicts out by the page's width: cards beside the rail at 1024 px, the table from 1280", () => {
    // 1024 px with Ryan's rail left the table ~225 px wider than the window (D1)
    cy.viewport(1024, 768);
    cy.visit("/echo-lab", seedLab);
    cy.get("[data-test-echo-lab-row]", RUN).should("have.length", lab.echoes.length);
    cy.get(".el-thead").should("not.be.visible");
    cy.get('[data-test-echo-lab-verdict]').first().should("be.visible");
    expectNoSidewaysScroll("Echo Lab at 1024");
    // the card says what the gain is; the table's column header does that from 1280
    cy.get("[data-test-echo-lab-row] .el-card-only").filter(":visible").should("have.length.at.least", 1);
    cy.viewport(1280, 800);
    cy.get(".el-thead").should("be.visible");
    cy.get("[data-test-echo-lab-row] .el-card-only").filter(":visible").should("have.length", 0);
    expectNoSidewaysScroll("Echo Lab at 1280");
  });

  it("the calculator fits the window on a desktop and its big number says what it is", () => {
    cy.viewport(1440, 900);
    cy.visit("/", seedAccount);
    cy.get(".calculations__screens", RUN).should("be.visible");
    cy.get("[data-test-live-result-bar-hero]").should(($hero) => {
      expect(getComputedStyle($hero[0], "::after").content, "the caption under the number").to.match(/damage/);
    });
    // Ask's clearance below a fixed-height page made it 80 px taller than the window: the wheel then moved the window (D2)
    cy.document().should((doc) => {
      expect(doc.documentElement.scrollHeight, "page height").to.be.at.most(doc.defaultView!.innerHeight + 1);
    });
  });

  it("puts Ask in the rail on a desktop, docks the open panel beside the page from 1440 px, floats it on a short window, and hands it to the phone header below 1024 px", () => {
    cy.viewport(1440, 900);
    cy.visit("/share", seedAccount);
    cy.get("[data-test-ai-open-rail]").should("be.visible").and("have.attr", "aria-expanded", "false");
    cy.get(".wt-ask-button").should("not.exist");
    cy.get("[data-test-ai-open-rail]").click();
    cy.get("[data-test-ai-panel]").should("be.visible");
    cy.get("[data-test-ai-open-rail]").should("have.attr", "aria-expanded", "true");
    cy.get("html").should("have.class", "wt-ai-docked");
    // the page column ends where the panel starts: nothing on the page sits under it (D13)
    cy.get("[data-test-ai-panel]").then(($panel) => {
      const panelLeft = $panel[0].getBoundingClientRect().left;
      cy.get("#wt-app .contain").should(($contain) => {
        expect($contain[0].getBoundingClientRect().right, "page column's right edge").to.be.at.most(panelLeft + 1);
      });
    });
    expectNoSidewaysScroll("docked at 1440");
    // narrower: the panel lies over the page as before
    cy.viewport(1280, 800);
    cy.get("html").should("not.have.class", "wt-ai-docked");
    cy.get("[data-test-ai-open-rail]").click();
    cy.get("[data-test-ai-panel]").should("not.be.visible");
    // a short laptop window (1366 × 768's ~657 px): the rail has no room for one more item, so Ask floats
    cy.viewport(1366, 657);
    cy.get("[data-test-ai-open-rail]").should("not.exist");
    cy.get(".wt-ask-button").should("be.visible");
    // below 1024 px the rail gives way to the phone header, which has had its own Ask since 2026-11-23
    // (nav/PlusHeaderAsk.vue): the floating button goes. Until 2026-12-06 this asked for the floating button here, and
    // passed on the one the short window had left on screen for the moment before the header mounted.
    cy.viewport(1000, 800);
    cy.get("[data-test-ai-open-rail]").should("not.exist");
    cy.get("[data-test-ai-open-header]").should("be.visible");
    cy.get(".wt-ask-button").should("not.exist");
    cy.get("[data-test-ai-open]").should("have.length", 1);
  });

  it("names a plus page once under the phone header at 768 px, and in its own H1 on a desktop", () => {
    cy.viewport(768, 1024);
    cy.visit("/share", seedAccount);
    // the header has the short name; the long one was found here only because the closed Tools+ menu stood in the header
    cy.get(".nav-phone-header [data-test-nav-section-title]").should("contain.text", "Share builds");
    cy.get("[data-test-share-page] > header h1").should(($h1) => {
      expect($h1[0].getBoundingClientRect().width, "the H1 is for screen readers only").to.be.at.most(1);
    });
    cy.viewport(1440, 900);
    cy.get("[data-test-share-page] > header h1").should(($h1) => {
      expect($h1[0].getBoundingClientRect().width, "the H1 on a desktop").to.be.greaterThan(100);
    });
  });

  it("/my-rankings fits a 768 px tablet: the headers keep to their columns and the pills wrap in the name cell", () => {
    cy.viewport(768, 1024);
    cy.visit("/my-rankings", seedAccount);
    cy.get("[data-test-my-rankings-row]", RUN).should("have.length.at.least", 1);
    // the weapon and the rotation columns are out on a page this narrow (they are in the opened row)
    cy.get("[data-test-my-rankings-characters] thead th:visible").should("have.length.at.least", 5).then(($th) => {
      const cells = [...$th].map((th) => th.getBoundingClientRect());
      for (let i = 1; i < cells.length; i++) {
        expect(cells[i - 1]!.right, `header ${i} ends before header ${i + 1}`).to.be.at.most(cells[i]!.left + 1);
      }
      // each header's text stays inside its own cell (it ran into the next one: "WEAPON BEST ROTATION")
      [...$th].forEach((th, i) => {
        if (th.querySelector(".sr-only")) return;
        const range = th.ownerDocument.createRange();
        range.selectNodeContents(th);
        const text = range.getBoundingClientRect();
        if (text.width) expect(text.right, `header ${i + 1} text`).to.be.at.most(th.getBoundingClientRect().right + 1);
      });
    });
    expectNoSidewaysScroll("/my-rankings at 768");
  });

  it("Echo plan: Mark all done can be undone, and Clear ticks asks first", () => {
    cy.viewport(1440, 900);
    // the Echo Lab account: three armed characters, so the plan has several cards to set
    cy.visit("/echo-plan", {
      onBeforeLoad(win: Window) {
        win.localStorage.removeItem(PLAN_KEY);
        seedLab.onBeforeLoad(win);
      },
    });
    cy.get("[data-test-echo-plan-grid] [data-test-echo-plan-card]", RUN).should("have.length.at.least", 2);
    // one card ticked by hand before the bulk tap
    cy.get("[data-test-echo-plan-grid] [data-test-echo-plan-card]")
      .first()
      .invoke("attr", "data-test-echo-plan-card")
      .then((set) => {
        const first = String(set);
        cy.get(`[data-test-echo-plan-grid] [data-test-echo-plan-done="${first}"]`).first().check();
        cy.get('[data-test-echo-plan-filter="done"]').should("contain.text", "1");
        cy.get("[data-test-echo-plan-mark-all]").click();
        cy.get("[data-test-echo-plan-undo-mark-all]").should("be.visible");
        cy.window().should((win) => {
          expect(Object.keys(JSON.parse(win.localStorage.getItem(PLAN_KEY) ?? "{}").done ?? {}).length, "ticked after Mark all").to.be.greaterThan(1);
        });
        cy.get("[data-test-echo-plan-undo-mark-all]").click();
        // back to exactly the hand tick, its grid snapshot kept
        cy.window().should((win) => {
          const saved = JSON.parse(win.localStorage.getItem(PLAN_KEY) ?? "{}");
          expect(saved.done).to.deep.equal({ [first]: true });
          expect(Object.keys(saved.grid)).to.deep.equal([first]);
        });
        cy.get("[data-test-echo-plan-mark-all]").should("be.visible");
        // a tick after the bulk tap ends the undo: the button is Clear ticks again
        cy.get("[data-test-echo-plan-mark-all]").click();
        cy.get("[data-test-echo-plan-undo-mark-all]").should("be.visible");
        cy.get(`[data-test-echo-plan-done="${first}"]`).first().uncheck();
        cy.get(`[data-test-echo-plan-done="${first}"]`).first().check();
        // Clear ticks forgets every snapshot: it asks, and Cancel keeps them
        cy.get("[data-test-echo-plan-clear-ticks]").should("be.visible").click();
        cy.get(".confirm-dialog .modal-box").should("be.visible").and("contain.text", "Untick all");
        cy.get(".confirm-dialog .modal-action .btn").first().click();
        cy.window().should((win) => {
          expect(Object.keys(JSON.parse(win.localStorage.getItem(PLAN_KEY) ?? "{}").done ?? {}).length, "kept after Cancel").to.be.greaterThan(1);
        });
        cy.get("[data-test-echo-plan-clear-ticks]").click();
        cy.get(".confirm-dialog .modal-action .btn-warning").click();
        cy.window().should((win) => {
          expect(JSON.parse(win.localStorage.getItem(PLAN_KEY) ?? "{}").done).to.deep.equal({});
        });
      });
  });

  it("/endgame puts four floors a row from 1536 px, and two beside the docked assistant", () => {
    // Season 41 (Date only), so the shipped floors are current; no account: the floors show without one
    cy.clock(Date.UTC(2026, 9, 26, 12), ["Date"]);
    cy.viewport(1536, 900);
    cy.visit("/endgame", {
      onBeforeLoad(win: Window) {
        win.sessionStorage.clear();
        v3(win);
      },
    });
    const floors = '[data-test-toa-floors] [data-test-toa-floor^="hazard-"]';
    cy.get(floors, RUN).should("have.length", 4);
    cy.get(floors).should(($f) => {
      const r = [...$f].map((e) => e.getBoundingClientRect());
      expect(r[3]!.top, "the fourth floor on the first floor's row").to.be.closeTo(r[0]!.top, 1);
    });
    // docked, the page is 420 px narrower: four a row were ~250 px each and the team names broke mid-word
    cy.get("[data-test-ai-open-rail]").click();
    cy.get("html").should("have.class", "wt-ai-docked");
    cy.get(floors).should(($f) => {
      const r = [...$f].map((e) => e.getBoundingClientRect());
      expect(r[2]!.top, "the third floor on a second row").to.be.greaterThan(r[0]!.bottom - 1);
      expect(r[0]!.width, "floor width beside the panel").to.be.greaterThan(400);
    });
    expectNoSidewaysScroll("/endgame docked at 1536");
  });

  it("Teams beside the docked assistant shows two cards a row with the team's name readable", () => {
    cy.viewport(1440, 900);
    cy.visit("/teams", {
      onBeforeLoad(win: Window) {
        win.sessionStorage.clear();
        const name = "Xuanling · Suisui + Chisa · S6R3 DPS";
        const teams = [1, 2, 3].map((n) => ({ id: `t${n}`, name, characterIds: ["Cartethyia", "Chisa", "Ciaccona"], buildIds: [null, null, null], actions: [], duration: null }));
        win.localStorage.setItem("teamRotations", JSON.stringify({ teams, favoriteTeamIds: [], favoritePresetNames: [] }));
        v3(win);
      },
    });
    const cards = "[data-test-team-rotations-list] > li";
    cy.get(cards, RUN).should("have.length", 3);
    cy.get("[data-test-ai-open-rail]").click();
    cy.get("html").should("have.class", "wt-ai-docked");
    cy.get(cards).should(($c) => {
      const r = [...$c].map((e) => e.getBoundingClientRect());
      expect(r[1]!.top, "two on the first row").to.be.closeTo(r[0]!.top, 1);
      expect(r[2]!.top, "the third on the next").to.be.greaterThan(r[0]!.bottom - 1);
      // three a row left the name 34 px: "X u..."
      expect($c.find("h3 .truncate")[0]!.getBoundingClientRect().width, "the name's width").to.be.greaterThan(90);
    });
  });

  /** three saved teams with a loop to score, under the names a sync from Team rankings writes */
  const syncedTeams = (win: Window): void => {
    win.sessionStorage.clear();
    const character = JSON.parse(configOptimizer.data.character);
    character.characters.Ciaccona = { weapon: "WoodlandAria" };
    character.characters.Chisa = { weapon: "Kumokiri" };
    const actions = character.characters.Cartethyia.rotations[0].actions.map((a: { order: number; key: string; type: string }, i: number) => ({ slot: 0, order: a.order, key: a.key, type: a.type, count: 1, buffs: [], isDisabled: false, id: `n${i}` }));
    const enemyConfig = { enemyLevel: 100, enemyResist: 0.2, enemyType: "Calamity", enemyBrowserKey: null, spectroFrazzleStacks: 0, aeroErosionStacks: 0, havocBaneStacks: 0, fusionBurstStacks: 0, electroFlareStacks: 0, electroRageStacks: 0, glacioChafeStacks: 0, strainStacks: 0 };
    const names = ["Xuanling · Suisui + Chisa · S6R3 DPS · S0R5/S0R1 team (wuwa_calc)", "Aemeath · Mornye + Lynae · S6R5 DPS · S1R1/S6R1 team (wuwa_calc)", "Cartethyia · Ciaccona + Chisa · S6R5 DPS · S2R1/S0R1 team (wuwa_calc)"];
    const teams = names.map((name, i) => ({ id: `n${i}`, name, characterIds: ["Cartethyia", "Ciaccona", "Chisa"], buildIds: [null, null, null], actions, duration: 25, enemyConfig }));
    win.localStorage.setItem("character", JSON.stringify(character));
    win.localStorage.setItem("inventory", configOptimizer.data.inventory as string);
    win.localStorage.setItem("teamRotations", JSON.stringify({ teams, favoriteTeamIds: ["n1"], favoritePresetNames: [] }));
    win.localStorage.setItem("teamRotationsViewMode", "list");
    v3(win);
  };

  it("the list view of Teams shows each team's whole name from 900 px up: the damage goes under it where both do not fit", () => {
    cy.viewport(1280, 900);
    cy.visit("/teams", { onBeforeLoad: syncedTeams });
    cy.get("[data-test-team-rotations-item]", RUN).should("have.length", 3).and("contain.text", "Total DMG");
    for (const width of [900, 1024, 1180, 1280, 1440, 1920]) {
      cy.viewport(width, 900);
      cy.get("[data-test-team-rotations-item]").should(($rows) => {
        for (const row of $rows) {
          const name = row.querySelector<HTMLElement>(".font-semibold.truncate")!;
          expect(name.scrollWidth, `"${name.textContent}" whole at ${width} px`).to.be.at.most(name.clientWidth);
          const [n, d] = [name, row.querySelector("[data-test-team-rotations-delete]")!].map((e) => e.getBoundingClientRect());
          expect(d!.right, `the row's end inside it at ${width} px`).to.be.at.most(row.getBoundingClientRect().right);
          expect(d!.left >= n!.right || d!.top >= n!.bottom, `name and buttons apart at ${width} px`).to.equal(true);
        }
      });
      expectNoSidewaysScroll(`Teams as a list at ${width}`);
    }
  });

  it("beside the docked assistant at 1440 px the leaderboard on Teams names each team whole, on a third line where it needs one", () => {
    cy.viewport(1440, 900);
    cy.visit("/teams", { onBeforeLoad: syncedTeams });
    cy.get("[data-test-team-rotations-leaderboard]", RUN).should("have.length.at.least", 3);
    cy.get("[data-test-ai-open-rail]").click();
    cy.get("html").should("have.class", "wt-ai-docked");
    // "Xuanling · Suisui + Chisa · S6R3 DPS · S0R5/S0R1 team…"
    cy.get("[data-test-team-rotations-leaderboard] > .font-semibold").should(($names) => {
      for (const name of $names) expect(name.scrollHeight, `"${name.textContent}" whole`).to.be.at.most(name.clientHeight + 1);
    });
  });

  it("the docked assistant is still beside the page after a reload, without taking the keyboard; closed or narrower it stays closed", () => {
    cy.viewport(1440, 900);
    cy.visit("/share", seedAccount);
    // Cypress runs a visit's onBeforeLoad for that visit alone: the reload keeps the tab's storage
    cy.get("[data-test-ai-open-rail]").click();
    cy.get("html").should("have.class", "wt-ai-docked");
    cy.reload();
    cy.get("[data-test-ai-panel]", RUN).should("be.visible");
    cy.get("html").should("have.class", "wt-ai-docked");
    cy.document().should((doc) => expect(doc.querySelector("[data-test-ai-panel]")!.contains(doc.activeElement), "focus in the panel").to.equal(false));
    cy.viewport(1280, 800);
    cy.get("html").should("not.have.class", "wt-ai-docked");
    cy.reload();
    cy.get("[data-test-ai-open-rail]", RUN).should("have.attr", "aria-expanded", "false");
  });

  it("the assistant opened on a page without a section row leaves the calculator's whole row free", () => {
    cy.viewport(1440, 900);
    cy.visit("/share", seedAccount);
    cy.get("[data-test-ai-open-rail]").click();
    cy.get("html").should("have.class", "wt-ai-docked");
    cy.get('.nav-rail a[href="/"]').filter(":visible").last().click();
    cy.get("[data-test-calculator-nav]", RUN).should("have.length.at.least", 5);
    cy.get("[data-test-ai-panel]").should(($panel) => {
      const sections = [...$panel[0]!.ownerDocument.querySelectorAll("[data-test-calculator-nav]")].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0);
      const p = $panel[0]!.getBoundingClientRect();
      expect(sections.length).to.be.greaterThan(4);
      for (const s of sections) expect(s.bottom <= p.top + 1 || s.right <= p.left + 1, "a section under the panel").to.equal(true);
    });
  });

  it("the echo editor on Inventory stands beside the open assistant, not under it, whichever was opened first", () => {
    const beside = (label: string): void => {
      cy.get("[data-test-echo-edit-panel]").should(($editor) => {
        const e = $editor[0]!.getBoundingClientRect();
        const doc = $editor[0]!.ownerDocument;
        const p = doc.querySelector("[data-test-ai-panel]")!.getBoundingClientRect();
        expect(p.width, `${label}: the assistant is open`).to.be.greaterThan(300);
        expect(e.right, `${label}: right edge of the editor`).to.be.at.most(p.left + 1);
        expect(e.left, `${label}: left edge of the editor`).to.be.at.least(0);
        expect(e.width, `${label}: width of the editor`).to.be.at.least(340);
      });
      closeOnTop(label);
    };
    const closeOnTop = (label: string): void => {
      cy.get("[data-test-echo-edit-panel-close]").should(($x) => {
        const c = $x[0]!.getBoundingClientRect();
        for (const x of [c.left + 2, c.left + c.width / 2, c.right - 2]) expect($x[0]!.contains($x[0]!.ownerDocument.elementFromPoint(x, c.top + c.height / 2)), `${label}: its close button is free at ${Math.round(x)}`).to.equal(true);
      });
    };
    cy.viewport(1440, 900);
    cy.visit("/inventory", seedLab);
    cy.get("[data-test-inventory-echo-tile]", RUN).should("have.length.at.least", 1);
    // the assistant first
    cy.get("[data-test-ai-open-rail]").click();
    cy.get("html").should("have.class", "wt-ai-docked");
    cy.contains("button", "Add echo").click();
    beside("1440, the assistant first");
    for (const [w, h] of [[1280, 800], [820, 1180], [768, 1024]] as const) {
      cy.viewport(w, h);
      beside(`${w}`);
    }
    // folded up, the assistant is a slim tab at the edge: it lay over the editor's close button
    cy.get("[data-test-ai-collapse]").click();
    for (const [w, h] of [[768, 1024], [820, 1180], [1280, 800], [1440, 900]] as const) {
      cy.viewport(w, h);
      cy.get("[data-test-ai-expand]").should("be.visible");
      closeOnTop(`${w}, folded up`);
    }
    cy.get("[data-test-ai-expand]").click();
    // put away, the editor has the window's edge again
    cy.viewport(1280, 800);
    cy.get("[data-test-ai-close]").click();
    cy.get("[data-test-echo-edit-panel]").should(($e) => expect($e[0]!.getBoundingClientRect().right).to.equal($e[0]!.ownerDocument.documentElement.clientWidth));
    // the editor first
    cy.get("[data-test-ai-open-rail]").click();
    beside("1280, the editor first");
  });

  it("Teams, Echoes and Updates name themselves once on a tablet, in the header", () => {
    cy.viewport(768, 1024);
    for (const [path, header, title] of [
      ["/teams", "Teams", ".page-team-rotations > header > h1"],
      ["/inventory", "Echoes", ".echoes__header > h3"],
      ["/updates", "Updates", ".page-updates--v3 h1"],
    ] as const) {
      cy.visit(path, seedAccount);
      cy.get(".nav-phone-header [data-test-nav-section-title]", RUN).should("contain.text", header);
      cy.get(title, RUN).should(($h) => expect($h[0]!.getBoundingClientRect().width, `${path}: its own title is for screen readers only`).to.be.at.most(1));
    }
  });

  it("Echo Lab's search, cost, sort and selects take two rows on a desktop", () => {
    cy.viewport(1440, 900);
    cy.visit("/echo-lab", seedLab);
    cy.get("[data-test-echo-lab-row]", RUN).should("have.length.at.least", 1);
    cy.get("[data-test-echo-lab-filters]").should(($f) => {
      const tops = [...$f.find("input, select, button")].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0).map((r) => r.top + r.height / 2);
      const rows = tops.sort((a, b) => a - b).filter((t, i, all) => i === 0 || t - all[i - 1]! > 12);
      expect(rows.length, "rows of controls").to.be.at.most(2);
    });
    expectNoSidewaysScroll("Echo Lab at 1440");
  });

  it("Settings' Saved results is as wide as the card beside it", () => {
    cy.viewport(1440, 900);
    cy.visit("/settings", seedAccount);
    cy.get("[data-test-saved-results]", RUN).scrollIntoView().should("not.contain.text", "Tools+").should(($card) => {
      const box = $card[0]!.parentElement!;
      const style = getComputedStyle(box);
      const inner = box.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      expect($card[0]!.getBoundingClientRect().width, "as wide as its column").to.be.closeTo(inner, 2);
    });
  });

  it("the weapon value bars keep a readable width on a 768 px tablet", () => {
    cy.viewport(768, 1024);
    cy.visit("/weapons", seedAccount);
    cy.get("[data-test-weapons-row]", RUN).first().find(".wv-track").should(($track) => {
      // about 60 px before: the R2-R5 ticks and the "R5" label ran together (D5)
      expect($track[0].getBoundingClientRect().width, "bar width").to.be.greaterThan(400);
    });
    expectNoSidewaysScroll("/weapons at 768");
  });
});
