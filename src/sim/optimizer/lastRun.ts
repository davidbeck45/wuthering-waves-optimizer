// Wuthering Tools+: what the calculator's last optimizer run was given, kept so that an empty result can be looked into
// (emptyRepair.ts). Calculator.vue starts its runs through here. A reference, not a copy: it costs nothing.
import { runOptimizerWorkers as run, type OptimizerRunCallbacks, type OptimizerRunHandle, type OptimizerRunInput } from "../../workers/optimizerRun";
import type { OptimizerLoadoutFormat } from "../../calculator/optimizer";
import { appliedStatFloors } from "./statFloors";

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface LastRun {
  input: OptimizerRunInput;
  /** the resonator's record as the run found it (`setupKey`) */
  setup: string;
}

/** what both optimizer screens send with a press of their Run button */
export type OptimizeArgs = [
  setFilters: string[],
  mainEchoes: string[],
  minStats: unknown[],
  echoSetDataByLabel: Record<string, Record<string, number>>,
  mainEchoStats: Record<string, Record<string, number>>,
  optimizationTarget: unknown,
  damageType: string,
  ignoreOtherResonantorEchoes: boolean,
  loadoutFormat: OptimizerLoadoutFormat,
];

let last: LastRun | null = null;

export const lastRun = (): LastRun | null => last;

/** A resonator's record as text, for "is this still what ran?". The optimizer's settings are read as the run reads them:
 *  the setup screen writes its defaults out when it opens, which changes the record and not the run. */
export function setupKey(record: any): string {
  const { optimizer: o = {}, ...rest } = record ?? {};
  return JSON.stringify([
    rest, o?.echoSets ?? [], o?.mainEchoes ?? [], appliedStatFloors(o?.minStats as any[]).map((r: any) => [r.stat, Number(r.minValue)]),
    o?.optimizationTarget ?? null, o?.damageType ?? "Average", !!o?.ignoreOtherResonantorEchoes, o?.loadoutFormat ?? "Any", o?.echoSetPassives ?? {}, o?.mainEchoBuffs ?? {},
  ]);
}

export function runOptimizerWorkers(input: OptimizerRunInput, callbacks: OptimizerRunCallbacks): OptimizerRunHandle {
  last = { input, setup: setupKey(input.context?.characters?.[input.context.character]) };
  return run(input, callbacks);
}
