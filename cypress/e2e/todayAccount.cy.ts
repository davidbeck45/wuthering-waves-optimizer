// Wuthering Tools+: /today reads what the account's other pages saved (src/sim/today/accountReads.ts, batch 21).
// "For your account" (ideas-05): the invest plan /account saved in this browser, for the account as it is
// now, or marked as from before its last change. The plan is written here through the app's own modules (served by the dev server), the way /account files it,
// so no engine run is needed. The support file deletes the saved-results database before each test.
import * as fixtureModule from "../../src/sim/echoLab/__fixtures__/echoLabAccount.json";

type Account = { characters: Record<string, unknown>; echoes: unknown[]; equipped: Record<string, unknown> };
const labAccount = ((fixtureModule as unknown as { default?: Account }).default ?? fixtureModule) as unknown as Account;
const FIRST = Object.keys(labAccount.characters)[0];

function seed(account: Account | null, extra: (win: Window) => void = () => {}) {
  return {
    onBeforeLoad(win: Window) {
      if (account) {
        win.localStorage.setItem("character", JSON.stringify({ characters: account.characters, activeCharacter: FIRST }));
        win.localStorage.setItem("inventory", JSON.stringify({ echoes: account.echoes, equipped: account.equipped, echoPresets: [], equippedPresets: {} }));
      }
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false };
      win.localStorage.setItem("settings", JSON.stringify(settings));
      extra(win);
    },
  };
}

const item = (characterId: string, kind: string, gain: number, team: number | null, over: Record<string, unknown> = {}) => ({
  id: `${characterId}:${kind}`,
  characterId,
  kind,
  label: "S3",
  from: "S2",
  to: "S3",
  rotation: "r",
  base: 1,
  avgDamage: 1,
  gain,
  team: team == null ? null : { teamId: "t", teamName: "T", characterIds: [characterId], base: 1, avgDamage: 1, gain: team },
  teamNote: null,
  ...over,
});

/** Save a plan the way /account does (investCache.writeCachedPlan's savedUnder: the ranking fingerprint of the
 *  account in the stores now), through the app's own modules. */
function savePlanForAccountNow(items: unknown[]) {
  return cy.window().then({ timeout: 30000 }, (win) => {
    const load = (path: string) => (win as unknown as { eval: (s: string) => Promise<Record<string, any>> }).eval(`import(${JSON.stringify(path)})`);
    return Cypress.Promise.all([
      load("/src/sim/account/investCache.ts"),
      load("/src/sim/today/accountFingerprint.ts"),
      load("/src/stores/character.js"),
      load("/src/stores/inventory.js"),
      load("/src/stores/teamRotations.js"),
    ]).then(async ([cache, fp, cs, is, ts]) => {
      const chars = cs.useCharacterStore().characters;
      const echoes = is.useInventoryStore().echoes;
      const teams = ts.useTeamRotationsStore().teams;
      const raw = (v: unknown) => JSON.parse(JSON.stringify(v));
      const key = fp.rankingFingerprintNow(raw(chars), raw(echoes), raw(teams));
      const ok = await cache.savedPlans.write(key, { key: `${key}|er:`, plan: { items, characters: 2, errors: [], computedAt: new Date().toISOString(), cancelled: false } });
      expect(ok, "plan saved").to.equal(true);
    });
  });
}

describe("/today: For your account (the saved invest plan)", () => {
  it("an empty browser sees no account card", () => {
    cy.visit("/today", seed(null));
    cy.get("[data-test-today-waveplates]").should("be.visible");
    cy.get("[data-test-today-account]").should("not.exist");
  });

  it("no plan saved for the account as it is now: one line and the way to /account, no figure", () => {
    cy.visit("/today", seed(labAccount));
    cy.get("[data-test-today-account-missing]", { timeout: 15000 }).should("contain.text", "once My account has worked them out");
    cy.get("[data-test-today-account]").should("not.contain.text", "%");
    // the link stands under the sentence: inside it, its 44 px pushed the sentence's last line away from the others
    cy.get("[data-test-today-account-missing]").should(($p) => {
      const words = $p[0]!.ownerDocument.createRange();
      words.selectNode($p[0]!.firstChild!);
      expect($p.find("a")[0]!.getBoundingClientRect().top, "the link's top").to.be.at.least(words.getBoundingClientRect().bottom - 1);
    });
    cy.get("[data-test-today-account-open]").should("have.attr", "href", "/account");
  });

  // /account worked the plan out in another tab while /today stayed open: coming back to the tab shows it, no reload
  // (the card read once at mount and kept "once My account has worked them out" until a reload, batch 21 check)
  it("shows a plan saved from another tab when the player comes back to this one", () => {
    cy.visit("/today", seed(labAccount));
    cy.get("[data-test-today-account-missing]", { timeout: 15000 }).should("exist");
    savePlanForAccountNow([item(FIRST, "sequence", 0.2, 0.012)]);
    cy.document().then((doc) => doc.dispatchEvent(new Event("visibilitychange")));
    cy.get("[data-test-today-account-list] a", { timeout: 15000 }).should("have.length", 1).and("contain.text", "+1.2%");
  });

  it("a plan saved for this account: its top three by team gain, how old, each opening the character on /account; after a change to the account the ones still ahead, marked as from before", () => {
    // a phone: the room of the list is checked at 360 px (Cypress's 15 px scrollbar makes it 345)
    cy.viewport(360, 780);
    cy.visit("/today", seed(labAccount));
    cy.get("[data-test-today-account-missing]", { timeout: 15000 }).should("exist");
    savePlanForAccountNow([
      item(FIRST, "sequence", 0.2, 0.012),
      item("Galbrena", "refine", 0.05, 0.041, { label: "R2", from: "Lux & Umbra R1", to: "Lux & Umbra R2", weaponKey: "LuxUmbra", refinement: 2 }),
      item("Zani", "substat", 0.3, null, { label: "Crit Rate +7.5%" }),
      item("Galbrena", "weapon", 0.01, 0.03, { label: "Variation R5", weaponKey: "Variation", refinement: 5 }),
    ]);
    cy.reload();
    cy.get("[data-test-today-account-list] a", { timeout: 15000 }).should("have.length", 3);
    cy.get("[data-test-today-account-list] a").eq(0).should("contain.text", "+4.1%").and("contain.text", "Lux & Umbra R1 → R2").and("have.attr", "href", "/account?focus=Galbrena");
    cy.get("[data-test-today-account-list] a").eq(1).should("contain.text", "+3.0%").and("contain.text", "Switch to Variation R5");
    cy.get("[data-test-today-account-list] a").eq(2).should("contain.text", "+1.2%").and("contain.text", "team damage");
    cy.get("[data-test-today-account-age]").should("contain.text", "just now");
    // the room of the list fits the phone: no sideways scroll, every link a finger's height
    cy.get("[data-test-today-account-list] a").each(($a) => expect($a[0].getBoundingClientRect().height).to.be.at.least(44));
    cy.get("[data-test-today-account]").then(($c) => {
      const card = $c[0];
      expect(card.scrollWidth, "no sideways scroll inside the card").to.be.at.most(card.clientWidth);
      expect(card.getBoundingClientRect().right, "the card inside the viewport").to.be.at.most(card.ownerDocument.documentElement.clientWidth);
    });
    // the account changes (one character's sequence: S2 → S1): the saved plan is no longer this account's. Its steps
    // that are still ahead stay and say so (batch 36, account-14); the changed character's own S3 is not next any more
    cy.window().then((win) => {
      const c = JSON.parse(win.localStorage.getItem("character")!);
      const chains = { ...c.characters[FIRST].resonanceChains };
      delete chains[Object.keys(chains).pop()!];
      c.characters[FIRST] = { ...c.characters[FIRST], resonanceChains: chains };
      win.localStorage.setItem("character", JSON.stringify(c));
    });
    cy.reload();
    cy.get("[data-test-today-account-age]", { timeout: 15000 }).should("contain.text", "from before your last change");
    cy.get("[data-test-today-account-list]").should("contain.text", "Switch to Variation R5").and("not.contain.text", "Sequence 3");
    cy.get("[data-test-today-account-open]").should("contain.text", "Work them out again");
  });

  it("with nothing worked out yet a phone gives the room to the day", () => {
    cy.viewport(360, 780);
    cy.visit("/today", seed(labAccount));
    cy.get("[data-test-today-account-missing]", { timeout: 15000 }).should("exist").and("not.be.visible");
  });
});

describe("/today: the Tower check's last answer on the Endgame card (ideas-08)", () => {
  /** the account fingerprint /endgame files a check under (useToa.ts storeCheck), through the app's own modules */
  const fingerprintNow = () =>
    cy.window().then({ timeout: 30000 }, (win) => {
      const load = (path: string) => (win as unknown as { eval: (s: string) => Promise<Record<string, any>> }).eval(`import(${JSON.stringify(path)})`);
      return Cypress.Promise.all([
        load("/src/sim/today/accountFingerprint.ts"),
        load("/src/stores/character.js"),
        load("/src/stores/inventory.js"),
        load("/src/stores/teamRotations.js"),
      ]).then(([fp, cs, is, ts]) => {
        const raw = (v: unknown) => JSON.parse(JSON.stringify(v));
        return fp.rankingFingerprintNow(raw(cs.useCharacterStore().characters), raw(is.useInventoryStore().echoes), raw(ts.useTeamRotationsStore().teams)) as string;
      });
    });
  let fp = "";
  const store = (win: Window, season: number, at: string = fp) =>
    win.localStorage.setItem(
      "wtplus:endgame:check",
      JSON.stringify({
        v: 1,
        fp: at,
        check: {
          key: "k",
          season,
          computedAt: Date.now() - 3 * 3600_000,
          candidates: [],
          scanned: 1,
          skipped: {},
          results: [
            { floorId: "f1", teamId: "t", seconds: 120, extrapolated: false, crests: 3, splits: [], dps: 1 },
            { floorId: "f2", teamId: "t", seconds: null, extrapolated: false, crests: 0, splits: [], dps: 1 },
          ],
        },
      }),
    );

  it("says nothing without a check, this season's floors cleared with its age, and asks again for an older season", () => {
    cy.visit("/today", seed(null));
    cy.get('[data-test-today-cycle="toa"] .td-eg__detail', { timeout: 15000 })
      .invoke("text")
      .then((text) => {
        const season = Number(/Season (\d+)/.exec(text)?.[1]);
        expect(season, "the season on the page").to.be.greaterThan(0);
        cy.get("[data-test-today-toa-check]").should("not.exist");
        fingerprintNow().then((now) => (fp = now));
        // a check made on another state of the account: no count, the way back to /endgame (journeys J1)
        cy.window().then((win) => store(win, season, "another account"));
        cy.reload();
        cy.get("[data-test-today-toa-check]", { timeout: 15000 }).should("contain.text", "Your account changed since the last check").and("not.contain.text", "floors cleared");
        cy.window().then((win) => store(win, season));
        cy.reload();
        cy.get("[data-test-today-toa-check]", { timeout: 15000 })
          .should("contain.text", "Your teams: 1 of 2 floors cleared")
          .and("contain.text", "checked 3 h ago")
          .and("have.attr", "href", "/endgame");
        cy.get("[data-test-today-toa-check]").then(($a) => expect($a[0].getBoundingClientRect().height).to.be.at.least(44));
        // the line is read from storage at the first paint: the endgame page's code never loads on /today (it was an
        // import() after mount that came 8 to 12 s late on a busy machine and pushed the cards under it, batch 21 check)
        cy.intercept("GET", "**/src/sim/endgame/useToa.ts*", (req) => {
          req.reply({ delay: 20_000, statusCode: 503, body: "" });
        }).as("toaModule");
        cy.reload();
        cy.get("[data-test-today-toa-check]", { timeout: 4000 }).should("contain.text", "Your teams: 1 of 2 floors cleared");
        cy.get("@toaModule.all").should("have.length", 0);
        cy.window().then((win) => store(win, season - 1));
        cy.reload();
        cy.get("[data-test-today-toa-check]", { timeout: 15000 }).should("contain.text", `Check your teams again for Season ${season}`);
      });
  });
});
