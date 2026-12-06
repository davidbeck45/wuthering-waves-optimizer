// Wuthering Tools+ — the loading frame holds until the first page is on screen, and the page column does not move at
// the hand-over (src/sim/perf/BootHold.vue and the inline CSS of src/sim/perf/appShell.ts; batch 21).
//
// Every route is its own chunk and each page draws the nav itself, so between Vue's mount and the first page's arrival
// the layout was bare: no header, no rail, no bottom bar (4 s on a throttled phone, production build). The page's own
// module is held back here for three seconds, as a slow connection holds a chunk, and the chrome is sampled every
// 10 ms from the document's start: what the test reads is the whole sequence, whenever cy.visit's load event came.
// A timer, not requestAnimationFrame (it does not fire in every headless run) and not a MutationObserver (it would
// see the moment between the page's flush and the frame's removal, which no frame shows).
type Frame = { hold: boolean; nav: boolean; top: number; left: number; welcome: boolean; barLift: string; pill: boolean };

function visitHeld(path: string, seed: (win: Window) => void = () => {}) {
  cy.intercept({ pathname: "/src/sim/whatsNew/WhatsNewView.vue" }, (req) => {
    req.continue((res) => {
      res.setDelay(3000);
    });
  });
  cy.visit(path, {
    onBeforeLoad(win: Window) {
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false };
      win.localStorage.setItem("settings", JSON.stringify(settings));
      seed(win);
      const frames: Frame[] = [];
      (win as unknown as { __frames: Frame[] }).__frames = frames;
      const tick = () => {
        const column = win.document.querySelector(".contain");
        if (column) {
          const r = column.getBoundingClientRect();
          frames.push({
            hold: !!win.document.querySelector("[data-test-boot-hold]"),
            nav: !!win.document.querySelector("#navbar-container > *"),
            top: Math.round(r.top),
            left: Math.round(r.left),
            welcome: !!win.document.querySelector("[data-test-welcome]"),
            barLift: win.document.documentElement.style.getPropertyValue("--plus-bar-h"),
            pill: !!win.document.querySelector(".wt-ask-button"),
          });
        }
      };
      win.setInterval(tick, 10);
    },
  });
}

function readFrames(check: (frames: Frame[]) => void) {
  cy.get("[data-test-whats-new]", { timeout: 60000 }).should("exist");
  cy.get("[data-test-boot-hold]").should("not.exist");
  cy.window().then((win) => check((win as unknown as { __frames: Frame[] }).__frames));
}

/** How many sampled frames make "the page at rest": the nav in and the loading frame gone for about a second. */
const SETTLED_FRAMES = 100;

/**
 * The page at rest. readFrames reads at the moment the page arrives; the sampler runs on, so this waits for a second's
 * worth of frames of the settled page and asks that none of them, and none before, drew the floating Ask button.
 */
function expectNoFloatingAskAtRest(navAsk: "data-test-ai-open-header" | "data-test-ai-open-rail") {
  cy.window({ timeout: 30000 }).should((win) => {
    const frames = (win as unknown as { __frames: Frame[] }).__frames;
    expect(frames.filter((f) => f.nav && !f.hold).length, "frames of the settled page").to.be.greaterThan(SETTLED_FRAMES);
    expect(frames.filter((f) => f.pill).length, "frames with the floating Ask button, the settled page's included").to.eq(0);
  });
  cy.get("[data-test-ai-open]").should("have.length", 1).and("have.attr", navAsk);
}

describe("the loading frame", () => {
  it("on a phone: stays up until the first page has arrived, with no frame of a bare layout, and the page column starts under the header's place", () => {
    cy.viewport(412, 915);
    visitHeld("/whats-new");
    readFrames((frames) => {
      expect(frames.filter((f) => f.hold).length, "frames with the loading frame up while the page's code was held").to.be.greaterThan(5);
      expect(frames.filter((f) => !f.hold && !f.nav).length, "frames with neither the loading frame nor the nav").to.eq(0);
      expect(frames.filter((f) => f.hold && f.nav).length, "frames with the loading frame over the real nav").to.eq(0);
      const first = frames[0]!;
      const last = frames[frames.length - 1]!;
      expect(last.top, "the phone header's height").to.be.greaterThan(40);
      expect([first.top, first.left], "the page column starts where it ends").to.deep.eq([last.top, last.left]);
      expect(frames.filter((f) => f.pill).length, "frames with the floating Ask button, which the header's Ask replaces").to.eq(0);
    });
    cy.get(".nav-phone-header").should("be.visible");
    cy.get("[data-test-ai-open]").should("have.length", 1).and("have.attr", "data-test-ai-open-header");
    expectNoFloatingAskAtRest("data-test-ai-open-header");
  });

  // In the v3 screens the floating Ask button waits for the first page (PlusShell.vue): v3's nav carries Ask and each
  // page draws the nav itself, so the floating button stood over this frame and left again when the header or the rail
  // arrived, on every page with its own chunk, and on "/" too once the calculator became one (for 0.03 to 0.3 s on
  // this machine, 0.3 to 0.7 s on a CPU four times slower; measured after the push of batch 21). The case that stood
  // here asked for exactly that, in the v3 screens ("the Ask button is not under it"). The v3 cases above and below
  // count its frames, the settled page's too: none. The classic screens have no Ask in the nav: there it is up at
  // once, and not under the frame.
  it("in the classic screens leaves the floating Ask button usable while it is up: it is not under it", () => {
    cy.viewport(412, 915);
    visitHeld("/whats-new", (win) => {
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: true };
      win.localStorage.setItem("settings", JSON.stringify(settings));
    });
    cy.get("[data-test-boot-hold]", { timeout: 30000 }).should("exist");
    cy.get("[data-test-ai-open]").should("have.length", 1).and("be.visible").then(($ask) => {
      const r = $ask[0]!.getBoundingClientRect();
      const hit = $ask[0]!.ownerDocument.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      expect(hit?.closest("[data-test-ai-open]"), "the Ask button is what a press lands on").to.not.eq(null);
      expect($ask[0]!.ownerDocument.querySelector("[data-test-boot-hold]"), "the loading frame is still up").to.not.eq(null);
    });
    cy.get("[data-test-whats-new]", { timeout: 60000 }).should("exist");
    cy.get(".wt-ask-button").should("be.visible");
  });

  it("on a desktop: the same, and the page column starts beside the rail's place", () => {
    cy.viewport(1440, 900);
    visitHeld("/whats-new");
    readFrames((frames) => {
      expect(frames.filter((f) => f.hold).length, "frames with the loading frame up while the page's code was held").to.be.greaterThan(5);
      expect(frames.filter((f) => !f.hold && !f.nav).length, "frames with neither the loading frame nor the nav").to.eq(0);
      const first = frames[0]!;
      const last = frames[frames.length - 1]!;
      expect([last.top, last.left], "no top bar, a 64 px rail").to.deep.eq([0, 64]);
      expect([first.top, first.left], "the page column starts where it ends").to.deep.eq([last.top, last.left]);
      expect(frames.filter((f) => f.pill).length, "frames with the floating Ask button, which the rail's Ask replaces").to.eq(0);
    });
    cy.get("[data-test-ai-open]").should("have.length", 1).and("have.attr", "data-test-ai-open-rail");
    expectNoFloatingAskAtRest("data-test-ai-open-rail");
  });

  // A v3 window under 720 px tall: the rail has no room for one more item (askDock.ts, RAIL_ASK_MIN_HEIGHT), so the
  // floating button is the Ask there. It comes with the page, not over the loading frame, and it stays.
  it("in a short v3 window the floating Ask button comes with the page, not over the loading frame, and stays", () => {
    cy.viewport(1366, 657);
    visitHeld("/whats-new");
    readFrames((frames) => {
      expect(frames.filter((f) => f.hold).length, "frames with the loading frame up while the page's code was held").to.be.greaterThan(5);
      expect(frames.filter((f) => f.pill && f.hold).length, "frames with the floating Ask button over the loading frame").to.eq(0);
      expect(frames.filter((f) => f.pill && !f.nav).length, "frames with the floating Ask button before the nav").to.eq(0);
    });
    cy.get("[data-test-ai-open-rail]").should("not.exist");
    cy.window({ timeout: 30000 }).should((win) => {
      const settled = (win as unknown as { __frames: Frame[] }).__frames.filter((f) => f.nav && !f.hold);
      expect(settled.length, "frames of the settled page").to.be.greaterThan(SETTLED_FRAMES);
      expect(settled.slice(-50).filter((f) => !f.pill).length, "of the last fifty frames, those without the floating Ask button").to.eq(0);
    });
    cy.get("[data-test-ai-open]").should("have.length", 1).and("have.class", "wt-ask-button").and("be.visible");
  });

  // Found by the second read of this fix (review-join #1). Until the first navigation ends the router's route is its
  // start location, whose path is "/": the welcome card (the calculator's, for a browser with nothing of its own)
  // mounted on every first address, under the frame: its links in the Tab order, and the Ask button lifted over it.
  it("a new visitor on another page's address: the calculator's welcome card is never mounted under the frame", () => {
    cy.viewport(412, 915);
    visitHeld("/whats-new", (win) => {
      win.localStorage.removeItem("character");
      win.localStorage.removeItem("inventory");
      win.localStorage.removeItem("wtplus:welcome:dismissed");
      win.localStorage.setItem("wtplus:welcome:e2e", "1");
    });
    readFrames((frames) => {
      expect(frames.filter((f) => f.hold).length, "frames with the loading frame up while the page's code was held").to.be.greaterThan(5);
      expect(frames.filter((f) => f.welcome).length, "frames with the welcome card in the page on /whats-new").to.eq(0);
      expect(frames.filter((f) => f.barLift && f.barLift !== "0px").map((f) => f.barLift), "the Ask button is never lifted over a card").to.deep.eq([]);
    });
    cy.get("[data-test-welcome]").should("not.exist");
  });
});
