// Wuthering Tools+: Riley's rotation log on a phone, its pinned Action column (2026-12-07). His Action column is as wide
// as its longest name (423 px at a phone's 130 % text), and pinned beside Member the two covered a 412 px screen whole:
// Time, the damage and every gauge slid under them and never showed. controller.ts `stickyLogPass` caps the column at
// a share of the screen and skittle-theme.css wraps its names. His grid's tracks are fixed lengths in the columns' order
// on screen (page/detailrows.ts `colWidth`), so the cap is one track of his `--cols` rewritten.

/** A phone's share of the screen the pinned Action column may take: at 0.4 Avg dmg stood 2 px past a 412 px screen. */
export const ACTION_SHARE = 0.38;

/** A grid's `--cols` as its tracks: split at the spaces outside any `calc(…)`. */
export function trackList(cols: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let at = "";
  for (const ch of cols.trim()) {
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (/\s/.test(ch) && depth === 0) {
      if (at) out.push(at);
      at = "";
    } else at += ch;
  }
  if (at) out.push(at);
  return out;
}

/** His `--cols` with track `at` set to `cap` px; null where his tracks do not read as one a column (`count` of them),
 *  and the log is then left as he draws it. */
export function capTrack(cols: string, at: number, count: number, cap: number): string | null {
  const tracks = trackList(cols);
  if (at < 0 || at >= tracks.length || tracks.length !== count) return null;
  tracks[at] = `${cap}px`;
  return tracks.join(" ");
}
