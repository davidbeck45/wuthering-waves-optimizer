// Wuthering Tools+ — a ranking hands over 26 resonators and 130 teams one at a time, and redrawing the whole list for
// each took longer than the scoring (batch 31 audit, perf-01: 28.8 s with, 18.7 s without, on a phone's speed). This
// collects what lands and draws it at most once every 300 ms: the first at once, the rest together, nothing left behind.
export interface PaintBatch<T> {
  add(item: T): void;
  /** draw what waits now */
  flush(): void;
  /** forget what waits (the run is over, or somebody else's) */
  drop(): void;
}

export const PAINT_EVERY_MS = 300;

export function paintBatch<T>(paint: (items: T[]) => void, everyMs = PAINT_EVERY_MS): PaintBatch<T> {
  let waiting: T[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;
  let last = -Infinity;
  const flush = (): void => {
    if (timer) clearTimeout(timer);
    timer = null;
    if (!waiting.length) return;
    const items = waiting;
    waiting = [];
    last = Date.now();
    paint(items);
  };
  return {
    add(item) {
      waiting.push(item);
      const due = last + everyMs - Date.now();
      if (due <= 0) flush();
      else timer ??= setTimeout(flush, due);
    },
    flush,
    drop() {
      if (timer) clearTimeout(timer);
      timer = null;
      waiting = [];
    },
  };
}
