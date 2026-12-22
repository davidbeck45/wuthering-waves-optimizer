// Wuthering Tools+ — the next thing that ends on /today: the running events and the endgame cycles in one list, soonest
// first. The tile at the top of the page and the strip on My account both read it. Pure.
export interface Ending {
  name: string;
  endMs: number;
}
export function endingsOf(events: readonly { name: string; endMs: number }[], cycles: readonly { rule: { name: string }; window: { nextMs: number } | null }[], now: number): Ending[] {
  return [
    ...events.map((e) => ({ name: e.name, endMs: e.endMs })),
    ...cycles.flatMap((c) => (c.window ? [{ name: c.rule.name, endMs: c.window.nextMs }] : [])),
  ]
    .filter((e) => e.endMs > now)
    .sort((a, b) => a.endMs - b.endMs);
}
