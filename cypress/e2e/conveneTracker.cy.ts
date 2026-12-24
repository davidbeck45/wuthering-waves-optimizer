// Wuthering Tools+ — the Convene tabs on /convene (src/sim/convene/ui): My pulls (import from Kuro's record API,
// pity, the hand-off to upstream's simulator), Banners (Kuro's news feed) and the pull advisor (the app's engine on
// the Cartethyia fixture). No live network: the record API and the news JSON are answered from fixtures, and the
// clock is pinned (Date only) inside a banner phase the shipped seed holds.
import { configOptimizer } from "./calculator/data/Cartethyia/data";

const GACHA_API = "https://gmserver-api.aki-game2.net/gacha/record/query";
const NEWS = "https://hw-media-cdn-mingchao.kurogame.com/akiwebsite/website2.0/json/G152/en";
// made-up ids in the link's real shape; the token must never reach the route or storage
const RECORD_ID = "a1b2c3d4e5f60718293a4b5c6d7e8f90";
const LINK = `https://aki-gm-resources-oversea.aki-game.net/aki/gacha/index.html#/record?svr_id=76402e5b20be2c39f095a152090afddc&player_id=500123456&lang=en&gacha_id=100001&gacha_type=1&svr_area=global&record_id=${RECORD_ID}&resources_id=917dfa695d6c6634ee4e972bb9168f6a`;
/** 3.7 Phase II (Oct 22 – Nov 11, 2026) is running */
const PHASE_II = Date.UTC(2026, 9, 30, 12, 0, 0);
/** 3.4 Phase II (Cartethyia, Defier's Thorn, Lucilla, Freeze Frame) is running */
const CARTETHYIA_RUN = Date.UTC(2026, 5, 25, 12, 0, 0);

type ApiRecord = { qualityLevel: number; name: string };

function v3(extra: (win: Window) => void = () => {}) {
  return {
    onBeforeLoad(win: Window) {
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false };
      win.localStorage.setItem("settings", JSON.stringify(settings));
      extra(win);
    },
  };
}

function interceptNews(menu: unknown = "fixture") {
  if (menu === "fixture") cy.intercept("GET", `${NEWS}/ArticleMenu.json`, { fixture: "convene/articleMenu.json" }).as("menu");
  else cy.intercept("GET", `${NEWS}/ArticleMenu.json`, { body: menu }).as("menu");
  cy.intercept("GET", `${NEWS}/article/5668.json`, { fixture: "convene/article5668.json" }).as("article");
}

function interceptGacha(pools: Record<string, ApiRecord[]>) {
  cy.intercept("POST", GACHA_API, (req) => {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
    expect(body.languageCode, "names are asked for in English").to.equal("en");
    expect(body.recordId).to.equal(RECORD_ID);
    req.reply({ statusCode: 200, headers: { "access-control-allow-origin": "*" }, body: { code: 0, message: "success", data: pools[String(body.cardPoolType)] ?? [] } });
  }).as("gacha");
}

/** pulls since the last 5★ in a newest-first API list */
const pityOf = (records: ApiRecord[]) => {
  const i = records.findIndex((r) => r.qualityLevel === 5);
  return i < 0 ? records.length : i;
};

function expectNoHorizontalScroll(what: string): void {
  cy.document().then((doc) => {
    expect(doc.documentElement.scrollWidth, `${what} page width`).to.be.at.most(doc.documentElement.clientWidth);
  });
  cy.window().then((win) => expect(win.innerWidth, `${what} layout viewport`).to.be.at.most(412));
}

/** WCAG contrast of an element's text against what is painted behind it (alpha blended down to an opaque layer). */
function contrastOf(el: HTMLElement): number {
  const win = el.ownerDocument.defaultView!;
  const cx = el.ownerDocument.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  const rgba = (css: string): number[] => {
    cx.clearRect(0, 0, 1, 1);
    cx.fillStyle = "rgba(0,0,0,0)";
    cx.fillStyle = css;
    cx.fillRect(0, 0, 1, 1);
    const d = cx.getImageData(0, 0, 1, 1).data;
    return [d[0]!, d[1]!, d[2]!, d[3]! / 255];
  };
  const over = (top: number[], bottom: number[]): number[] => [0, 1, 2].map((i) => top[i]! * top[3]! + bottom[i]! * (1 - top[3]!)).concat([1]);
  const layers: number[][] = [];
  for (let e: HTMLElement | null = el; e; e = e.parentElement) {
    const c = rgba(win.getComputedStyle(e).backgroundColor);
    if (c[3]! > 0) layers.push(c);
    if (c[3]! >= 0.999) break;
  }
  const bg = layers.reverse().reduce((base, layer) => over(layer, base), [255, 255, 255, 1]);
  const fg = over(rgba(win.getComputedStyle(el).color), bg);
  const lum = (c: number[]): number => {
    const f = (v: number) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : Math.pow((v / 255 + 0.055) / 1.055, 2.4));
    return 0.2126 * f(c[0]!) + 0.7152 * f(c[1]!) + 0.0722 * f(c[2]!);
  };
  const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
  return (a! + 0.05) / (b! + 0.05);
}

function importFromLink(): void {
  cy.get("[data-test-convene-link]").type(LINK, { delay: 0 });
  cy.get("[data-test-convene-import-link]").click();
  cy.get("[data-test-convene-import-progress]").should("be.visible");
  cy.get("[data-test-convene-import-message]", { timeout: 20000 }).should("have.attr", "data-kind", "ok");
}

describe("Convene tracker", () => {
  beforeEach(() => {
    cy.clock(PHASE_II, ["Date"]);
  });

  it("imports the history from a pasted link, reads the pity and hands it to the simulator", () => {
    cy.fixture("convene/gachaRecords.json").then(({ pools }: { pools: Record<string, ApiRecord[]> }) => {
      interceptGacha(pools);
      interceptNews([]);
      const total = Object.values(pools).reduce((n, list) => n + list.length, 0);
      cy.visit("/convene?tab=pulls", v3());
      cy.title().should("eq", "My pulls — Wuthering Waves Calculator & Optimizer");
      cy.get("[data-test-convene-steps='pc']").should("contain.text", "Client.log");
      cy.get("[data-test-convene-platform='phone']").click();
      // the steps nobody here has tried stand behind their beta switch (ConveneImportPanel.test.ts shows them)
      cy.get("[data-test-convene-untried]").should("have.attr", "href", "/settings?section=labs#beta-phonePulls");
      cy.get("[data-test-convene-guide-link]").should("have.attr", "href", "https://wuwatracker.com/import");
      importFromLink();
      cy.get("@gacha.all").should("have.length", 13);
      // the panel closes on success and its outcome line moves up to the page
      cy.get("[data-test-convene-import]").should("not.exist");
      cy.get("[data-test-convene-import-message]").should("contain.text", `Added ${total.toLocaleString()} new pulls`);
      cy.get("[data-test-convene-total-pulls]").should("have.text", total.toLocaleString());
      cy.get('[data-test-convene-pool="1"] [data-test-convene-pity5]').should("have.text", String(pityOf(pools["1"]!)));
      cy.get('[data-test-convene-pool="2"] [data-test-convene-pity5]').should("have.text", String(pityOf(pools["2"]!)));
      cy.get("[data-test-convene-timeline-item]").should("have.length.at.least", 4);
      // the token stays out of the route and out of storage; only the player id is kept
      cy.location("href").should("not.contain", RECORD_ID).and("not.contain", "player_id");
      cy.window().then((win) => {
        const stored = win.localStorage.getItem("wtplus:convene:history") ?? "";
        expect(stored).to.contain("500123456");
        expect(stored).not.to.contain(RECORD_ID);
        expect(stored).not.to.contain("76402e5b20be2c39f095a152090afddc");
      });
      // a second import adds nothing
      cy.get("[data-test-convene-update]").click();
      importFromLink();
      cy.get("[data-test-convene-import-message]").should("contain.text", "No new pulls");
      cy.get("[data-test-convene-total-pulls]").should("have.text", total.toLocaleString());
      // "Use my pity in the simulator" → the Simulator tab with upstream's own inputs filled in
      cy.get('[data-test-convene-use-pity="1"]').click();
      cy.location("search").should("eq", "");
      cy.get("[data-test-convene-prefill-note]").should("contain.text", `Pity ${pityOf(pools["1"]!)}`);
      cy.get(".page-convene details").should("have.attr", "open");
      cy.get(".page-convene details input[type=number]").should("have.value", String(pityOf(pools["1"]!)));
      cy.title().should("eq", "Convene odds — Wuthering Waves Calculator & Optimizer");
    });
  });

  it("holds an amount past what the odds can walk, keeps the amounts over a reload, and clears them", () => {
    interceptNews([]);
    cy.visit("/convene", v3());
    // 160,000,000 (a few zeros too many) walked a million wishes 20,000 times on the page's own thread and never came back
    cy.get("[data-test-convene-astrite]").clear().type("160000000", { delay: 0 }).should("have.value", "999999");
    cy.get("[data-test-convene-odds-limit]").should("contain.text", "0 to 999,999");
    cy.get("[data-test-convene-astrite]").clear().type("32000", { delay: 0 });
    cy.get("[data-test-convene-odds-limit]").should("not.exist");
    cy.get("[data-test-convene-days]").clear().type("21", { delay: 0 });
    cy.contains(".page-convene button", "Add event").click();
    cy.get("[data-test-convene-event-name]").type("Anniversary", { delay: 0 });
    cy.get("[data-test-convene-event-astrite]").clear().type("800", { delay: 0 });
    cy.window().should((win) => expect(win.localStorage.getItem("wtplus:convene:odds")).to.contain('"astrite":800'));
    cy.reload();
    cy.get("[data-test-convene-astrite]").should("have.value", "32000");
    cy.get("[data-test-convene-days]").should("have.value", "21");
    cy.get("[data-test-convene-event-astrite]").should("have.value", "800");
    cy.get("[data-test-convene-odds-clear]").click();
    cy.get("[data-test-convene-astrite]").should("have.value", "0");
    cy.get("[data-test-convene-event-astrite]").should("not.exist");
    cy.window().should((win) => expect(win.localStorage.getItem("wtplus:convene:odds")).to.equal(null));
  });

  it("says plainly when the link has expired and stops asking", () => {
    let calls = 0;
    cy.intercept("POST", GACHA_API, (req) => {
      calls += 1;
      req.reply({ statusCode: 200, headers: { "access-control-allow-origin": "*" }, body: { code: -1, message: "", data: null } });
    }).as("gacha");
    interceptNews([]);
    cy.visit("/convene?tab=pulls", v3());
    cy.get("[data-test-convene-link]").type(LINK, { delay: 0 });
    cy.get("[data-test-convene-import-link]").click();
    cy.get("[data-test-convene-import-message]", { timeout: 20000 }).should("have.attr", "data-kind", "error").and("contain.text", "expired");
    cy.then(() => expect(calls, "requests after an expired answer").to.equal(1));
    cy.get("[data-test-convene-summary]").should("not.exist");
    cy.window().then((win) => expect(win.localStorage.getItem("wtplus:convene:history")).to.equal(null));
    // a link that isn't one never leaves the page
    cy.get("[data-test-convene-link]").type("https://example.com/not-a-convene-link", { delay: 0 });
    cy.get("[data-test-convene-import-link]").click();
    cy.get("[data-test-convene-import-message]").should("contain.text", "doesn't look like a Convene History link");
    cy.then(() => expect(calls).to.equal(1));
  });

  it("lists the running banners from Kuro's news, with countdowns, rerun gaps and the history", () => {
    interceptNews();
    cy.visit("/convene?tab=banners", v3());
    cy.wait("@menu");
    cy.wait("@article");
    cy.get("[data-test-convene-live-banner]").should("have.length", 4);
    cy.get('[data-test-convene-live-banner="Lucilla"]').within(() => {
      cy.contains("Rerun");
      cy.get("[data-test-convene-countdown]").should("contain.text", "left");
    });
    cy.get("[data-test-convene-reruns] [data-test-convene-rerun]").should("have.length.at.least", 5);
    cy.get("[data-test-convene-history-search]").type("Chisa");
    cy.get("[data-test-convene-version]").first().should("contain.text", "Chisa");
    cy.get("[data-test-convene-version='3.6']").should("not.exist");
    // the server clock is a preference (pick another server first: the select shows the time zone's guess, and on a UTC
    // runner that guess is already Europe, so choosing it again would fire no change)
    cy.get("[data-test-convene-server]").select("asia");
    cy.get("[data-test-convene-server]").select("europe");
    cy.window().its("localStorage").invoke("getItem", "wtplus:convene:prefs").should("contain", '"server":"europe"');
  });

  it("keeps every tab inside a 412 px phone at 130 % text", () => {
    cy.viewport(412, 915);
    cy.fixture("convene/gachaRecords.json").then(({ pools }: { pools: Record<string, ApiRecord[]> }) => {
      interceptGacha(pools);
      interceptNews();
      const seed = v3();
      const bigText = {
        ...seed,
        onLoad(win: Window) {
          const style = win.document.createElement("style");
          style.textContent = "html { font-size: 130%; }";
          win.document.head.appendChild(style);
        },
      };
      cy.visit("/convene?tab=pulls", bigText);
      // the link field keeps its full height in the phone's column (flex-1 in a flex-col once collapsed it to 22 px)
      cy.get("[data-test-convene-link]").then(($i) => {
        expect($i[0].getBoundingClientRect().height, "link field height").to.be.at.least(40);
      });
      importFromLink();
      expectNoHorizontalScroll("my pulls");
      cy.get("[data-test-convene-tabs] [data-test-seg-option='banners']").click();
      cy.get("[data-test-convene-live-banner]").should("have.length", 4);
      expectNoHorizontalScroll("banners");
      cy.get("[data-test-convene-tabs] [data-test-seg-option='advisor']").click();
      cy.get("[data-test-convene-advisor-row]", { timeout: 60000 }).should("have.length", 4);
      expectNoHorizontalScroll("advisor");
      cy.get("[data-test-convene-tabs] [data-test-seg-option='simulator']").click();
      cy.get("[data-test-convene-sim-fill='1']").should("be.visible");
      expectNoHorizontalScroll("simulator");
      // a 360 px page at 130 % (Electron's 15 px scrollbar comes off a 375 px window): the Server select is as wide as
      // "HMT (TW / HK / MO) (UTC+8)" and used to push the page to 398 px; the history search keeps a row of its own
      cy.viewport(375, 812);
      cy.visit("/convene?tab=banners", bigText);
      cy.get("[data-test-convene-live-banner]").should("have.length", 4);
      expectNoHorizontalScroll("banners at 360");
      cy.get("[data-test-convene-server]").then(($s) => {
        expect($s[0].getBoundingClientRect().right, "server select inside the viewport").to.be.at.most($s[0].ownerDocument.documentElement.clientWidth);
      });
      cy.get("[data-test-convene-history-search]").then(($i) => {
        expect($i[0].getBoundingClientRect().width, "history search width").to.be.greaterThan(200);
      });
    });
  });
});

describe("pull advisor", () => {
  it("between banners: says so, and one button leads to who would add most; the method waits in its fold", () => {
    // 2026-12-22 08:00 UTC+8: 3.8's second phase ended the day before on every server, 4.0 opens two hours later. (Until
    // 4.0's banners were in, this ran on the real date and passed because the shipped banners had all ended.)
    cy.clock(Date.UTC(2026, 11, 22, 0, 0), ["Date"]);
    interceptNews([]);
    cy.visit("/convene?tab=advisor", v3());
    cy.get("[data-test-convene-advisor-none]", { timeout: 30000 }).should("contain.text", "no running banner");
    cy.get("[data-test-convene-advisor-none] [data-test-convene-advisor-roster-value]").should("have.attr", "href", "/roster-value").and("contain.text", "See who would add most to your account");
    cy.get("[data-test-convene-advisor-inputs]").should("not.exist"); // no pity to type with nothing to spend it on
    cy.get("[data-test-convene-advisor-assumptions]").should("not.have.attr", "open");
  });

  it("scores the featured resonator and their signature on the account's own build, and leaves out what it doesn't own", () => {
    cy.clock(CARTETHYIA_RUN, ["Date"]);
    interceptNews([]);
    const seed = v3((win) => {
      win.localStorage.setItem("character", configOptimizer.data.character);
      win.localStorage.setItem("inventory", configOptimizer.data.inventory);
    });
    cy.visit("/convene?tab=advisor", seed);
    cy.title().should("eq", "Pull advisor — Wuthering Waves Calculator & Optimizer");
    cy.get('[data-test-convene-advisor-row="Cartethyia"]', { timeout: 90000 }).should("have.attr", "data-status", "ok");
    // the start and the end are said to a screen reader, not each of the counts between
    cy.get("[data-test-convene-advisor] [data-test-work-status]").first().should("have.text", "The banners are scored");
    cy.get('[data-test-convene-advisor-row="Cartethyia"]').within(() => {
      cy.contains("Cartethyia S3");
      cy.contains("you have S2");
      cy.get("[data-test-convene-advisor-gain]").invoke("text").should("match", /^\+\d+\.\d%$/);
      cy.get("[data-test-convene-advisor-per1k]").invoke("text").should("match", /^\d+\.\d\d%$/);
      // whose damage the % is, and what it is per rotation
      cy.contains("of Cartethyia's own damage");
      cy.get("[data-test-convene-advisor-abs]").invoke("text").should("match", /That is \+[\d.]+[KM]? damage per rotation for Cartethyia/);
    });
    cy.get(`[data-test-convene-advisor-row="Defier's Thorn"]`).should("have.attr", "data-status", "ok").and("contain.text", "Defier's Thorn R2 on Cartethyia");
    cy.get('[data-test-convene-advisor-row="Lucilla"]').should("have.attr", "data-status", "not-owned");
    cy.get('[data-test-convene-advisor-row="Lucilla"] [data-test-convene-advisor-rankings]').should("have.attr", "href", "/rankings");
    cy.get("[data-test-convene-advisor-summary]").should("contain.text", "Most damage per Astrite right now");
    // the ladder to S6, then the odds of S3 in upstream's simulator
    cy.get('[data-test-convene-advisor-ladder-toggle="Cartethyia"]').click();
    cy.get('[data-test-convene-advisor-ladder="Cartethyia"] tbody tr').should("have.length", 4);
    cy.get("[data-test-convene-advisor-pity-input]").first().clear().type("70").blur();
    // the amount counts while it is typed (day-09), and goes along into the simulator (day-02)
    cy.get("[data-test-convene-advisor-budget]").type("32000");
    cy.get("[data-test-convene-plan-sum]").should("contain.text", "32,000 Astrite and Lunite you have");
    cy.get('[data-test-convene-advisor-simulate="Cartethyia"]').click();
    cy.get("[data-test-convene-prefill-note]").should("contain.text", "Cartethyia S3").and("contain.text", "pity 70").and("contain.text", "Taken over from the Advisor: 32,000 Astrite and Lunite you have").and("be.visible");
    cy.window().its("scrollY").should("be.lessThan", 5);
    cy.get("[data-test-convene-astrite]").invoke("val").should((v) => expect(Number(v)).to.be.at.least(32000));
    cy.get(".page-convene .results-content strong").first().invoke("text").should("match", /^\d/);
    cy.get(".page-convene details input[type=number]").should("have.value", "70");
    cy.get(".page-convene details").should("contain.text", "S2 (3 featured pulls so far)");
    // Back returns to the advisor with its fields as they were (day-03)
    cy.go("back");
    cy.location("search").should("eq", "?tab=advisor");
    cy.get("[data-test-convene-advisor-budget]").should("have.value", "32000");
    cy.get("[data-test-convene-advisor-pity-input]").first().should("have.value", "70");
  });

  it("the pull plan: pulls by a day, wishes in order, kept over a reload, and a budget typed before is what the player has", () => {
    cy.viewport(360, 780);
    // 4.0 Phase I runs until Jan 14, 09:59 on the server
    cy.clock(Date.UTC(2026, 11, 24, 4, 0), ["Date"]);
    interceptNews([]);
    const big = (win: Window) => {
      const style = win.document.createElement("style");
      style.textContent = "html { font-size: 130%; }";
      win.document.head.appendChild(style);
    };
    cy.visit("/convene?tab=advisor", {
      ...v3((win) => win.localStorage.setItem("wtplus:convene:prefs", JSON.stringify({ v: 1, tab: "advisor", server: "asia", budgetAstrite: 3200, manualPity: {} }))),
      onLoad: big,
    });
    cy.get("[data-test-convene-plan-pulls]", { timeout: 30000 }).should("have.text", "38"); // 3,200 + 2,940
    cy.get("[data-test-convene-plan-answer]").should("contain.text", "by Jan\u00a014");
    cy.get("[data-test-convene-plan-add] option").should("have.length.at.least", 3);
    for (const name of ["Anna", "Nightmare's Desire"])
      cy.get("[data-test-convene-plan-add]").then(($s) => {
        const value = $s.find("option").toArray().find((o) => o.textContent!.startsWith(name))!.getAttribute("value")!;
        cy.get("[data-test-convene-plan-add]").select(value);
        cy.get(`[data-test-convene-plan-target="${name}"]`).should("contain.text", "by Jan 14");
      });
    cy.get("[data-test-convene-plan-subscription]").check();
    cy.get("[data-test-convene-plan-pulls]").should("have.text", "50");
    cy.get("[data-test-convene-plan-income] > summary").click();
    expectNoHorizontalScroll("the pull plan");
    cy.get("[data-test-convene-plan-up]").eq(1).click();
    cy.get("[data-test-convene-plan-target]").first().should("have.attr", "data-test-convene-plan-target", "Nightmare's Desire");
    cy.reload();
    cy.get("[data-test-convene-plan-pulls]", { timeout: 30000 }).should("have.text", "50");
    cy.get("[data-test-convene-plan-target]").should("have.length", 2).first().should("have.attr", "data-test-convene-plan-target", "Nightmare's Desire");
  });
});

describe("released content only", () => {
  // Kuro posts a version's Convene notice the day before release; its banners open with the version's patch notes
  // (the shipped seed carries 3.7's: 2026-09-30 10:00 CST). Asia server clock, so 3.6 Phase II ends 09-29 11:59 CST.
  const asia = v3((win) =>
    win.localStorage.setItem("wtplus:convene:prefs", JSON.stringify({ v: 1, tab: "banners", server: "asia", budgetAstrite: null, manualPity: {} })),
  );

  it("shows nothing running in the gap before a version update, and no banner of the coming version", () => {
    cy.clock(Date.UTC(2026, 8, 29, 12, 0), ["Date"]); // 20:00 CST, the evening before 3.7
    interceptNews([]);
    cy.visit("/convene?tab=banners", asia);
    cy.get("[data-test-convene-none-live]").should("be.visible");
    cy.get("[data-test-convene-version='3.6']").should("exist");
    cy.get("[data-test-convene-version='3.7']").should("not.exist");
    cy.get("[data-test-convene-live-chip]").should("not.exist");
  });

  it("opens the coming version's banners with its patch notes", () => {
    cy.clock(Date.UTC(2026, 8, 30, 2, 30), ["Date"]); // 10:30 CST on release day
    interceptNews([]);
    cy.visit("/convene?tab=banners", asia);
    cy.get("[data-test-convene-live-banner]").should("have.length", 4);
    cy.get('[data-test-convene-live-banner="Chisa"]').should("contain.text", "(version update)");
    cy.get("[data-test-convene-live-chip]").should("contain.text", "3.7 Phase I");
  });

  // The shipped data alone (the menu answers empty): Kuro's notice 5754 and 3.8's patch notes entry, 2026-11-12 10:00
  // CST, plus the two banners Kuro announced in an image only (post 5736, hand-entered): Lily's and Lullaby's.
  const IN_3_8 = Date.UTC(2026, 10, 17, 3, 0); // 2026-11-16 21:00 US Central, five days into 3.8

  it("lists version 3.8's first phase as Kuro's notice states it", () => {
    cy.clock(IN_3_8, ["Date"]);
    interceptNews([]);
    cy.visit("/convene?tab=banners", asia);
    cy.get("[data-test-convene-live-banner]").should("have.length", 6);
    // the new resonator and their weapon come first in their kind, under the banner's own title, and link to the image post
    cy.get("[data-test-convene-live-banner]").first().should("have.attr", "data-test-convene-live-banner", "Lily").and("contain.text", "Bloom of Yesterday's Dreamsoil");
    cy.get('[data-test-convene-live-banner="Lily"] a').should("have.attr", "href", "https://wutheringwaves.kurogames.com/en/main/news/detail/5736");
    cy.get('[data-test-convene-live-banner="Sigrika"] a').should("have.attr", "href", "https://wutheringwaves.kurogames.com/en/main/news/detail/5754");
    for (const name of ["Lily", "Lullaby", "Sigrika", "Qiuyuan", "Solsworn Ciphers", "Emerald Sentence"]) {
      cy.get(`[data-test-convene-live-banner="${name}"]`).should("contain.text", "Nov 12, 10:00 (version update) – Dec 3, 09:59");
      cy.get(`[data-test-convene-live-banner="${name}"] [data-test-convene-countdown]`).should("have.text", "15d 22h left");
    }
    cy.get("[data-test-convene-live-chip]").should("contain.text", "3.8 Phase I");
    cy.get("[data-test-convene-version='3.8']").should("exist");
    // 3.7's second phase ended on Nov 11
    cy.get('[data-test-convene-live-banner="Lucilla"]').should("not.exist");
  });

  it("calls no rerun a first run, and says the list is what Kuro's news holds", () => {
    cy.clock(IN_3_8, ["Date"]);
    interceptNews([]);
    cy.visit("/convene?tab=banners", asia);
    cy.get("[data-test-convene-live-banner]").should("have.length.at.least", 4);
    // Sigrika first ran in 3.2's first phase (that version's patch notes), a phase Kuro's news has no notice for: with
    // no earlier banner in the feed their rerun read "First run". The card says what the feed holds instead
    cy.get("[data-test-convene-live]").should("not.contain.text", "First run");
    cy.get('[data-test-convene-live-banner="Sigrika"] [data-test-convene-run-badge]').should("not.exist");
    cy.get('[data-test-convene-live-banner="Sigrika"] [data-test-convene-run-detail]').should("have.text", "No earlier run in Kuro's news, which misses some banners.");
    cy.get('[data-test-convene-live-banner="Solsworn Ciphers"] [data-test-convene-run-badge]').should("not.exist");
    // a rerun the feed does hold keeps its badge, and says where the earlier run comes from
    cy.get('[data-test-convene-live-banner="Qiuyuan"] [data-test-convene-run-badge]').should("have.text", "Rerun");
    cy.get('[data-test-convene-live-banner="Qiuyuan"] [data-test-convene-run-detail]').should("contain.text", "Last run in Kuro's news:");
    // 3.8's new resonator and weapon have no notice of their own, so the list is shorter than the game's: say so
    cy.get("[data-test-convene-live-note]").should("be.visible").and("contain.text", "the game's Convene page may show more");
    cy.get("[data-test-convene-history]").should("contain.text", "Kuro's news feed does not carry every banner");
    // the advisor scores those same banners, and says a banner without a notice is not among them
    cy.get("[data-test-convene-tabs] [data-test-seg-option='advisor']").click();
    cy.get("[data-test-convene-advisor-source]").should("be.visible").and("contain.text", "is then not scored here");
  });

  // small muted lines: /70 and below measured 3.0 to 4.4 against the cards on the dark and nord themes
  for (const theme of ["light", "dark", "nord"]) {
    it(`reads the lines about Kuro's news at AA on the ${theme} theme`, () => {
      cy.clock(IN_3_8, ["Date"]);
      interceptNews([]);
      const themed = v3((win) => {
        win.localStorage.setItem("wtplus:convene:prefs", JSON.stringify({ v: 1, tab: "banners", server: "asia", budgetAstrite: null, manualPity: {} }));
        const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
        settings.config = { ...settings.config, theme };
        win.localStorage.setItem("settings", JSON.stringify(settings));
      });
      cy.visit("/convene?tab=banners", themed);
      cy.get("html").should("have.attr", "data-theme", theme);
      cy.get("[data-test-convene-live-banner]").should("have.length.at.least", 4);
      for (const sel of ["[data-test-convene-live-note]", "[data-test-convene-run-detail]", "[data-test-convene-history-note]"]) {
        cy.get(sel).each(($el) => expect(contrastOf($el[0]!), `${sel} on ${theme}`).to.be.at.least(4.5));
      }
      cy.get("[data-test-convene-tabs] [data-test-seg-option='advisor']").click();
      cy.get("[data-test-convene-advisor-source]").then(($el) => expect(contrastOf($el[0]!), `advisor source line on ${theme}`).to.be.at.least(4.5));
    });
  }

  // ryan-rest-09: the phone said "Odds · Pulls · Banners · Advisor", the desktop "Simulator · My pulls · Banners · Pull advisor"
  it("names the four views the same at every width, one Tab stop with the arrow keys between them", () => {
    const names = ["Odds", "My pulls", "Banners", "Advisor"];
    for (const [w, h] of [[1440, 900], [360, 780]] as const) {
      cy.viewport(w, h);
      cy.visit("/convene", v3());
      cy.get("[data-test-convene-tabs] [role=radio]").should(($b) => {
        expect([...$b].map((b) => b.textContent?.trim()), `names at ${w}`).to.deep.eq(names);
        [...$b].forEach((b) => expect(b.getBoundingClientRect().right, `${b.textContent} inside at ${w}`).to.be.at.most(w));
      });
    }
    cy.get("[data-test-convene-tabs] [data-test-seg-option='simulator']").should("have.attr", "aria-checked", "true").focus();
    cy.press(Cypress.Keyboard.Keys.RIGHT);
    cy.get("[data-test-convene-tabs] [data-test-seg-option='pulls']").should("have.attr", "aria-checked", "true").and("have.focus");
    cy.location("search").should("contain", "tab=pulls");
  });

  // ryan-rest-02: the odds tab's empty-budget warning was text-warning at 1.28 : 1 on nord, the chart placeholder 2.68 : 1,
  // the helper lines under each input 4.34 : 1 on dark (src/sim/ui/screens/convene.css)
  for (const theme of ["light", "dark", "nord", "pastel"]) {
    it(`reads the odds tab's warning, placeholder and helper lines at AA on the ${theme} theme`, () => {
      const themed = v3((win) => {
        win.localStorage.setItem("wtplus:convene:prefs", JSON.stringify({ v: 1, tab: "simulator", server: "asia", budgetAstrite: null, manualPity: {} }));
        const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
        settings.config = { ...settings.config, theme };
        win.localStorage.setItem("settings", JSON.stringify(settings));
      });
      cy.visit("/convene", themed);
      cy.get("html").should("have.attr", "data-theme", theme);
      cy.contains(".page-convene p.text-warning", "Add Astrite, Lunite, or wishes").should("be.visible");
      for (const sel of [".page-convene p.text-warning", ".page-convene p.opacity-50", ".page-convene p.text-xs.opacity-70", "[data-test-convene-sim-import]"]) {
        cy.get(sel).should(($els) => {
          expect($els.length, sel).to.be.greaterThan(0);
          $els.each((_, el) => void expect(contrastOf(el), `${sel} "${el.textContent?.trim().slice(0, 30)}" on ${theme}`).to.be.at.least(4.5));
        });
      }
    });
  }

  it("shows nothing running between 3.7's last banner and the 3.8 update, and no 3.8 banner before its patch notes", () => {
    cy.clock(Date.UTC(2026, 10, 11, 12, 0), ["Date"]); // 2026-11-11 20:00 CST: 3.7 Phase II ended at 11:59, 3.8's notice is up
    interceptNews([]);
    cy.visit("/convene?tab=banners", asia);
    cy.get("[data-test-convene-none-live]").should("be.visible");
    cy.get("[data-test-convene-version='3.7']").should("exist");
    cy.get("[data-test-convene-version='3.8']").should("not.exist");
  });
});
