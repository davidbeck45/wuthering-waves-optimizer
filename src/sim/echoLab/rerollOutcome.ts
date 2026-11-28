// Wuthering Tools+ Echo Lab — what a logged re-roll did (batch 8, lane `reroll-log`): an equipped echo's lines before
// and after a Transducer, scored by the engine on its wearer's build. STUB: the lane replaces this file; the job kind
// `rerollOutcome` in pass.ts already routes here.
import type { LabSession, RunControl } from "./core";

export interface RerollOutcomeResult {
  characterId: string;
  slot: number;
  /** the build's rotation damage with the lines it has now, and with the given lines in that echo's place */
  base: number;
  score: number;
  /** score / base − 1 */
  change: number;
}

export async function rerollOutcome(session: LabSession, characterId: string, slot: number, lines: ReadonlyArray<{ key: string; value: number }>, control: RunControl = {}): Promise<RerollOutcomeResult> {
  void [session, characterId, slot, lines, control]; // a stub: the lane's signature
  throw new Error("The re-roll log is not built yet");
}
