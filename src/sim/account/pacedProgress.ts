// Wuthering Tools+ — how often a run may repaint its page. The investment plan reports every resonator it scores, and
// each report re-rendered the whole of My account: painting took part of the time the scoring needed (batch 31,
// perf-01). The first step paints at once, then at most one paint per `everyMs`, and the last step always paints.
export const PROGRESS_PAINT_MS = 300;

export function pacedProgress(everyMs = PROGRESS_PAINT_MS, clock: () => number = () => performance.now()): (done: number, total: number) => boolean {
  let last = -Infinity;
  return (done, total) => {
    const t = clock();
    if (done < total && t - last < everyMs) return false;
    last = t;
    return true;
  };
}
