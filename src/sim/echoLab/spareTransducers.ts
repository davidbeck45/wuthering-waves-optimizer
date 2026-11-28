// Wuthering Tools+ Echo Lab — Transducers on spare echoes (batch 8, lane `spare`): a fully tuned 5-star echo nobody
// wears, re-rolled with some lines kept, measured against the echo its best owner wears in that slot. STUB: the lane
// replaces this file; the job kind `spareReroll` in pass.ts already routes here.
import type { LabSession, RunControl } from "./core";
import type { RerollAdviceResult, RerollOptions } from "./rerollAdvice";

export interface SpareTarget {
  characterId: string;
  slot: number;
}

export interface SpareRerollResult {
  echoId: string;
  target: SpareTarget;
  /** the advice, on the scale of the target's build as it is (a plan's gain is against the echo worn now) */
  advice: RerollAdviceResult;
}

export async function spareReroll(session: LabSession, echoId: string, target: SpareTarget, options: RerollOptions = {}, control: RunControl = {}): Promise<SpareRerollResult> {
  void [session, echoId, target, options, control]; // a stub: the lane's signature
  throw new Error("Transducers on spare echoes are not built yet");
}
