// Wuthering Tools+ Echo Lab's Transducers tab (/echo-lab?tab=transducers) in the v3 UI: the re-roll advice is kept in
// this browser (useEchoLab `runReroll`, rerollSaved.ts). Read once, then a reload shows every row again without a new
// read; after one echo changes only its wearer's echoes are read again. What a read cannot fake: each read rewrites its
// echo's record in the saved results with a new `savedAt`, so the records' times say which echoes were read. Seeded like
// transducers.cy.ts with the Echo Lab unit-test fixture (public data only).
import * as fixtureModule from "../../src/sim/echoLab/__fixtures__/echoLabAccount.json";

type Echo = { echoId: string } & Record<string, unknown>;
type Account = { characters: Record<string, unknown>; echoes: Echo[]; equipped: Record<string, Record<string, number>> };
const fixture = ((fixtureModule as unknown as { default?: Account }).default ?? fixtureModule) as unknown as Account;

const RUN = { timeout: 90000 };
const DB = "wtplus-results";
const CACHE = "echoLabReroll";

function seed(echoes: Echo[] = fixture.echoes) {
  return {
    onBeforeLoad(win: Window) {
      win.sessionStorage.clear();
      win.localStorage.setItem("character", JSON.stringify({ characters: fixture.characters, activeCharacter: "Cartethyia" }));
      win.localStorage.setItem("inventory", JSON.stringify({ echoes, equipped: fixture.equipped, echoPresets: [], equippedPresets: {} }));
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false };
      win.localStorage.setItem("settings", JSON.stringify(settings));
    },
  };
}

/** the run is done: "N of N echoes read", nothing running; yields N */
function waitForRun(): Cypress.Chainable<number> {
  let total = 0;
  return cy
    .get("[data-test-tdx-progress]", RUN)
    .should(($p) => {
      const m = $p.text().match(/(\d+) of (\d+) echoes read/);
      expect(m, $p.text()).to.not.equal(null);
      expect(m![1]).to.eq(m![2]);
      expect($p.attr("data-running")).to.eq("no");
      total = Number(m![2]);
    })
    .then(() => total);
}

type Saved = { key: string; savedAt: number; characterId: string; slot: number };

/** every saved re-roll record (meta + its record's own key), once at least `atLeast` are there */
function savedRerolls(atLeast = 0): Cypress.Chainable<Saved[]> {
  return cy.window({ log: false }).then(
    { timeout: 30000 },
    (win) =>
      new Cypress.Promise<Saved[]>((resolve) => {
        const started = Date.now();
        const once = () => {
          const r = win.indexedDB.open(DB);
          r.onupgradeneeded = () => r.transaction?.abort();
          r.onerror = () => retry([]);
          r.onsuccess = () => {
            const db = r.result;
            if (!db.objectStoreNames.contains("meta")) {
              db.close();
              return retry([]);
            }
            const tx = db.transaction(["meta", "data"], "readonly");
            const metas = tx.objectStore("meta").getAll();
            metas.onsuccess = () => {
              const mine = (metas.result as Array<{ key: string; cache: string; savedAt: number }>).filter((m) => m.cache === CACHE);
              const out: Saved[] = [];
              if (!mine.length) {
                db.close();
                return retry(out);
              }
              let left = mine.length;
              for (const m of mine) {
                const d = tx.objectStore("data").get(m.key);
                d.onsuccess = () => {
                  try {
                    const advice = JSON.parse(d.result as string).advice;
                    out.push({ key: m.key, savedAt: m.savedAt, characterId: advice.characterId, slot: advice.slot });
                  } catch {
                    /* a torn record: not counted */
                  }
                  if (--left === 0) {
                    db.close();
                    retry(out);
                  }
                };
              }
            };
          };
        };
        const retry = (rows: Saved[]) => (rows.length >= atLeast || Date.now() - started > 25000 ? resolve(rows) : setTimeout(once, 200));
        once();
      }),
  );
}

function clearSaved(): void {
  cy.window().then(
    (win) =>
      new Cypress.Promise<void>((resolve) => {
        const r = win.indexedDB.deleteDatabase(DB);
        r.onsuccess = r.onerror = r.onblocked = () => resolve();
      }),
  );
}

/** the fixture with one of Galbrena's echoes (slot 2) given another roll on its first line */
function oneEchoChanged(): Echo[] {
  return fixture.echoes.map((e) => {
    if (e.echoId !== "5vtv4cky74") return e;
    const n = [1, 2, 3, 4, 5].find((i) => e[`echoSubStatsType${i}`]);
    return { ...e, [`echoSubStatsValue${n}`]: Number(e[`echoSubStatsValue${n}`]) + 0.1 };
  });
}

describe("Echo Lab: Transducers tab keeps its read", () => {
  it("shows every row after a reload without reading again, and after an edit reads only that resonator's echoes", () => {
    cy.viewport(1440, 900);
    cy.visit("/echo-lab", seed());
    clearSaved();
    cy.visit("/echo-lab?tab=transducers", seed());
    waitForRun().then((total) => {
      expect(total).to.be.greaterThan(3);
      savedRerolls(total).then((first) => {
        expect(first).to.have.length(total);
        const rows = Cypress.$("[data-test-tdx-row]").length;

        // a reload (a new tab: sessionStorage and module memory gone): the same rows, no record written again
        cy.visit("/echo-lab?tab=transducers", seed());
        waitForRun().should("eq", total);
        cy.get("[data-test-tdx-row]").should("have.length", rows);
        cy.wait(1500, { log: false }); // a save lands a moment after its read: give one the chance to show up
        savedRerolls(total).then((again) => {
          expect(again.map((r) => `${r.key}@${r.savedAt}`).sort()).to.deep.equal(first.map((r) => `${r.key}@${r.savedAt}`).sort());
        });

        // one of Galbrena's echoes changes: Galbrena's echoes are read again, nobody else's
        const galbrena = first.filter((r) => r.characterId === "Galbrena").length;
        expect(galbrena).to.be.greaterThan(0);
        cy.visit("/echo-lab?tab=transducers", seed(oneEchoChanged()));
        waitForRun().should("eq", total);
        savedRerolls(total + galbrena).then((after) => {
          const before = new Set(first.map((r) => `${r.key}@${r.savedAt}`));
          const fresh = after.filter((r) => !before.has(`${r.key}@${r.savedAt}`));
          expect(fresh.map((r) => r.characterId)).to.deep.equal(Array(galbrena).fill("Galbrena"));
          expect(fresh.map((r) => r.slot).sort()).to.deep.equal(first.filter((r) => r.characterId === "Galbrena").map((r) => r.slot).sort());
        });
      });
    });
  });

  it("logs a re-roll on an advice handed back from the saved copy with the advice of the time (every way to lock is kept)", () => {
    cy.viewport(1440, 900);
    cy.visit("/echo-lab", seed());
    clearSaved();
    cy.visit("/echo-lab?tab=transducers", seed());
    waitForRun().then((total) => {
      savedRerolls(total).should("have.length", total);
      // a reload: every answer comes from the saved copies
      cy.visit("/echo-lab?tab=transducers", seed());
      waitForRun();
      cy.get("[data-test-tdx-saved]").should("contain.text", "read earlier");
      // log a try on the first row, keeping one line only (not the crit pair a slimmed copy kept)
      cy.get("[data-test-tdx-row] [data-test-rlog-open]", RUN).first().click();
      cy.get("[data-test-rlog-sheet][open]").should("have.length", 1);
      cy.get("[data-test-rlog-sheet][open] [data-test-rlog-keep]").then(($k) => {
        $k.each((_, el) => {
          if (el.getAttribute("aria-pressed") === "true" || (el as HTMLInputElement).checked) el.click();
        });
      });
      cy.get("[data-test-rlog-sheet][open] [data-test-rlog-keep]").first().click();
      cy.get("[data-test-rlog-sheet][open] [data-test-rlog-cost]").should("contain.text", "1 line locked");
      cy.get("[data-test-rlog-sheet][open] [data-test-rlog-line]").each(($l) => {
        const f = $l.attr("data-test-rlog-line");
        cy.get(`[data-test-rlog-sheet][open] [data-test-rlog-stat='${f}']`).select(1);
        cy.get(`[data-test-rlog-sheet][open] [data-test-rlog-value='${f}']`).select(2);
      });
      cy.get("[data-test-rlog-sheet][open] [data-test-rlog-save='discarded']").should("not.be.disabled").click();
      cy.get("[data-test-rlog-sheet][open] [data-test-rlog-done]", RUN).should("contain.text", "Logged");
      cy.get("[data-test-rlog-sheet][open]").trigger("keydown", { key: "Escape" });
      cy.get("[data-test-rlog-entry]").should("have.length", 1).and("contain.text", "expected gain shown then").and("contain.text", "chance to improve");
    });
  });
});
