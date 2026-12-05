// Wuthering Tools+: a real finger for a phone spec (2026-12-04).
//
// A spec that sets `scrollTop`, or calls cy.scrollTo, moves a box directly. It never asks the browser the question a
// finger asks: which box takes this swipe, and does a box that cannot use it hand it on to the one around it
// (`overscroll-behavior`, `touch-action`)? rankingsPhoneDpr.cy.ts read "a team's page scrolls as one page" off
// `root.scrollTop = 700` and passed for three days while no finger on the page's tables could scroll it.
//
// These touches go in through the DevTools protocol, so the browser reads them as it reads a hand: it finds the box,
// starts the scroll and chains it. Chromium browsers only (Electron, Chrome, Edge). Import it from the spec; this
// file registers nothing.

type Point = { x: number; y: number };

const protocol = (command: string, params: Record<string, unknown>): Promise<unknown> =>
  Promise.resolve(Cypress.automation("remote:debugger:protocol", { command, params }));
const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** One swipe: a finger down at `from` (the page's own coordinates), moved `by`, held `hold` ms (no fling), and lifted.
 *  `by.y` below zero is a finger moving up the screen, which scrolls the page down; a `by` of nothing is a tap, and a
 *  long `hold` a press held (echoAddPhone.cy.ts). */
export function fingerSwipe(from: Point, by: Partial<Point>, hold = 120): Cypress.Chainable<unknown> {
  const dx = by.x ?? 0;
  const dy = by.y ?? 0;
  const steps = 12;
  return cy.window({ log: false }).then({ timeout: 30000 }, async (win) => {
    // the page under test is a frame inside Cypress's own page, scaled down to fit its window; the protocol takes the
    // window's coordinates. (Cypress hides `frameElement` from the page, so the frame is looked up from the top.)
    const frame = window.top!.document.querySelector<HTMLIFrameElement>("iframe.aut-iframe")!.getBoundingClientRect();
    const scale = frame.width / win.innerWidth;
    const at = (x: number, y: number) => ({ x: Math.round(frame.left + x * scale), y: Math.round(frame.top + y * scale), id: 1 });
    Cypress.log({ name: "finger", message: `down at ${from.x}, ${from.y}, moved by ${dx}, ${dy}, held ${hold} ms` });
    await protocol("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
    try {
      await protocol("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at(from.x, from.y)] });
      for (let k = 1; k <= steps; k++) {
        await pause(16);
        await protocol("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [at(from.x + (dx * k) / steps, from.y + (dy * k) / steps)] });
      }
      await pause(hold);
      await protocol("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    } finally {
      // the next test's mouse is a mouse again
      await protocol("Emulation.setTouchEmulationEnabled", { enabled: false });
    }
  });
}
