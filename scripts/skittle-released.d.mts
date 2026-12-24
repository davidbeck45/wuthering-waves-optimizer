// Types for skittle-released.mjs, which src/sim/engine/contract.test.ts reads.
export interface RosterEntry {
  id: string;
  name: string;
}
export function rosterOf(sub: string): RosterEntry[];
export function releasedOf(roster: RosterEntry[], appKeys?: Set<string>): { allows(kind: string, file: string): boolean; heldBack: RosterEntry[] };
