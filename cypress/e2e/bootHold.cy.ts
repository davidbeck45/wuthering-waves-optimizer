// Wuthering Tools+ — the loading frame holds until the first page is on screen, and the page column does not move at
// the hand-over (src/sim/perf/BootHold.vue and the inline CSS of src/sim/perf/appShell.ts; batch 21).
//
// Every route is its own chunk and each page draws the nav itself, so between Vue's mount and the first page's arrival
// the layout was bare: no header, no rail, no bottom bar (4 s on a throttled phone, production build). The page's own
// module is held back here for three seconds, as a slow connection holds a chunk, and the chrome is sampled every
// 10 ms from the document's start: what the test reads is the whole sequence, whenever cy.visit's load event came.
// A timer, not requestAnimationFrame (it does not fire in every headless run) and not a MutationObserver (it would
// see the moment between the page's flush and the frame's removal, which no frame shows).
type Frame = { hold: boolean; nav: boolean; top: number; left: number };

function visitHeld(path: string) {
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
    });
    cy.get(".nav-phone-header").should("be.visible");
  });

  it("leaves what the shell has ready usable while it is up: the Ask button is not under it", () => {
    cy.viewport(412, 915);
    visitHeld("/whats-new");
    cy.get("[data-test-boot-hold]", { timeout: 30000 }).should("exist");
    cy.get("[data-test-ai-open]").should("be.visible").then(($ask) => {
      const r = $ask[0]!.getBoundingClientRect();
      const hit = $ask[0]!.ownerDocument.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      expect(hit?.closest("[data-test-ai-open]"), "the Ask button is what a press lands on").to.not.eq(null);
    });
    cy.get("[data-test-whats-new]", { timeout: 60000 }).should("exist");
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
    });
  });
});
