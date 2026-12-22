// Wuthering Tools+ — whose turn it is on the thread the page draws on (batch 31, perf-06). The investment plan
// (/account) and the weapon values (/weapons) score there, in slices of about 12 ms. Since they go on when their page is
// left (backgroundRun.ts), two of them could run at once, and each would take twice as long. The one whose page is on
// screen goes first. One that was left behind waits for it, and goes on alone when nothing on screen is working.
//
// One turn per kind of work, kept in the module: `watch()` while its page shows the run, `mayWork()` between two slices.

export interface MainThreadTurn {
  /** this work's page is on screen and shows it; call what comes back when it no longer does */
  watch(): () => void;
  /** false while other work is watched and this one is not */
  mayWork(): boolean;
}

const turns = new Set<{ watching: number }>();

export function mainThreadTurn(): MainThreadTurn {
  const mine = { watching: 0 };
  turns.add(mine);
  return {
    watch() {
      mine.watching += 1;
      let over = false;
      return () => {
        if (over) return;
        over = true;
        mine.watching -= 1;
      };
    },
    mayWork: () => mine.watching > 0 || ![...turns].some((t) => t.watching > 0),
  };
}
