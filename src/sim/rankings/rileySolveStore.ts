/**
 * Wuthering Tools+: Riley's `page/solvestore.ts` (the shipped solves, and those kept between visits) as the app runs it:
 * the same exports, with the reads taking turns. Riley's `loadShipped(f)` marks a filter state's file as fetched before it
 * has arrived. A second pass that wants the same file while it is still on its way is told there is nothing to wait for,
 * finds no solve in hand and works out every team here. Two presses did it on the Tier list, Team Cost and then Matrix
 * (with Matrix on it needs the plain solves too): 1,210 teams, some 17 s on a desktop, for answers that arrive a moment later.
 *
 * Here a pass waits for the reads begun before it, then asks Riley's: the file has arrived by then, or this read fetches it.
 * A read that hangs holds nobody for good: past WAIT_MS the pass goes on, and works out what it lacks, as Riley's does. A
 * file whose download failed is not asked for again in the visit; that is Riley's rule still.
 *
 * Riley's page modules reach this through `skittlePageShims()` (vitePlugin.ts), the two page controllers by name.
 */
import { loadShipped as readShipped, loadSolves as readSolves } from "@skittle/page/solvestore";

export * from "@skittle/page/solvestore";
// by name for the app's own code: Riley's modules have no types here (skittle-modules.d.ts), and `export *` passes no names on
export { solveFits, storeSolved } from "@skittle/page/solvestore";

/** The longest a pass waits for the reads before it. A state's file is under 200 KB: four seconds on slow 3G. */
export const WAIT_MS = 10_000;

/** The last read in line, null while none is under way. */
let line: Promise<void> | null = null;

const ended = (before: Promise<void>): Promise<void> => new Promise((resolve) => {
  const timer = setTimeout(resolve, WAIT_MS);
  void before.then(() => {
    clearTimeout(timer);
    resolve();
  });
});

function inTurn(read: () => Promise<void>): Promise<void> {
  const mine = line ? ended(line).then(read) : read();
  const last: Promise<void> = mine.catch(() => {}).then(() => {
    if (line === last) line = null;
  });
  line = last;
  return mine;
}

/** The shipped solves of one filter state, in hand when this resolves (or not shipped, or not arrived in time). */
export const loadShipped = (f: unknown): Promise<void> => inTurn(() => readShipped(f));
/** What a page reads before its first pass: the index, the state it opens on, and the solves kept from last time. */
export const loadSolves = (): Promise<void> => inTurn(() => readSolves());
