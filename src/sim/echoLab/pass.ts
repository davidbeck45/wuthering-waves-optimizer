// Wuthering Tools+ Echo Lab — one whole-account pass (best owner + verdict for every inventory echo, Tune or
// Feed for the ones still being tuned, optionally the benchmark score of every built character), and the job
// dispatcher the worker host runs. Pure/async, worker-safe.
import { bestOwners, type BestOwnerOptions, type BestOwnerResult } from "./bestOwner";
import { benchmarkScore, type BenchmarkOptions, type BenchmarkResult } from "./benchmarkScore";
import { builtCharacterIds, isCancelled, makePacer, type LabSession, type RunControl } from "./core";
import { echoPotential, type EchoPotentialResult, type PotentialOptions, type PotentialTarget } from "./echoPotential";
import { engineView, type EngineViewOptions, type EngineViewResult } from "./engineView";
import { farmNext, farmTeam, type FarmNextResult, type FarmOptions, type FarmTeamResult } from "./farmNext";
import { rerollAdvice, type RerollAdviceResult, type RerollOptions } from "./rerollAdvice";
import { rerollOutcome, type RerollOutcomeResult } from "./rerollOutcome";
import { spareReroll, spareRerollFor, type SpareForResult, type SpareRerollResult, type SpareTarget } from "./spareTransducers";
import { rollQuality, type RollQualityOptions, type RollQualityResult, type RollQualityTarget } from "./rollQuality";
import { rollRatings, type RollRatingItem, type RollRatingOptions, type RollRatingsResult } from "./rollRatings";
import { setLab, setLabTeam, type SetLabOptions, type SetLabResult, type SetLabTeamResult } from "./setLab";
import { tuneCost, tuneSlot, type SlotCost, type TuneSlotResult } from "./tuneSlot";
import { tunerCandidates, type TunerCandidatesResult, type TunerPlanOptions } from "./tunerPlan";

export interface BenchmarkBatchResult {
  results: BenchmarkResult[];
  /** characters that could not be benchmarked, and why */
  errors: Array<{ id: string; reason: string }>;
}

export interface EchoLabPassOptions extends BestOwnerOptions {
  /** also benchmark every built character (true) or these ones (default false) */
  benchmark?: boolean | string[];
  benchmarkOptions?: BenchmarkOptions;
}

export interface EchoLabPassResult {
  fingerprint: string;
  computedAt: string;
  ms: number;
  scorings: number;
  bestOwner: BestOwnerResult;
  benchmarks: BenchmarkBatchResult | null;
}

/** The jobs the worker runs (and the main-thread fallback). */
export type EchoLabJob =
  | { kind: "pass"; options?: EchoLabPassOptions }
  | { kind: "bestOwner"; options?: BestOwnerOptions }
  | { kind: "benchmark"; characterIds?: string[]; options?: BenchmarkOptions }
  | { kind: "potential"; echoId: string; target: PotentialTarget; options?: PotentialOptions }
  | { kind: "reroll"; characterId: string; slot: number; options?: RerollOptions }
  | { kind: "spareReroll"; echoId: string; target: SpareTarget; options?: RerollOptions }
  | { kind: "spareRerollFor"; echoId: string; characterId: string; options?: RerollOptions }
  | { kind: "rerollOutcome"; characterId: string; slot: number; lines: Array<{ key: string; value: number }>; erNeed?: number | null }
  | { kind: "engineView"; characterId: string; options?: EngineViewOptions }
  | { kind: "tuneSlot"; characterId: string; slot: number }
  | { kind: "tuneCost"; characterId: string; slot: number }
  | { kind: "tunerPlan"; options?: TunerPlanOptions }
  | { kind: "rollQuality"; echoId: string; target?: RollQualityTarget | null; options?: RollQualityOptions }
  | { kind: "rollRatings"; items: RollRatingItem[]; options?: RollRatingOptions }
  | { kind: "farmNext"; options?: FarmOptions }
  | { kind: "farmTeam"; characterId: string; slot: number; options?: FarmOptions }
  | { kind: "setLab"; characterId: string; options?: SetLabOptions }
  | { kind: "setLabTeam"; characterId: string; keys: string[]; options?: SetLabOptions };

export interface EchoLabResultMap {
  pass: EchoLabPassResult;
  bestOwner: BestOwnerResult;
  benchmark: BenchmarkBatchResult;
  potential: EchoPotentialResult;
  reroll: RerollAdviceResult;
  spareReroll: SpareRerollResult;
  spareRerollFor: SpareForResult;
  rerollOutcome: RerollOutcomeResult;
  engineView: EngineViewResult;
  tuneSlot: TuneSlotResult;
  tuneCost: SlotCost;
  tunerPlan: TunerCandidatesResult;
  rollQuality: RollQualityResult;
  rollRatings: RollRatingsResult;
  farmNext: FarmNextResult;
  farmTeam: FarmTeamResult;
  setLab: SetLabResult;
  setLabTeam: SetLabTeamResult;
}

export type EchoLabResult<J extends EchoLabJob> = EchoLabResultMap[J["kind"]];

const now = (): number => (typeof performance !== "undefined" ? performance.now() : Date.now());

export async function benchmarkMany(session: LabSession, ids: string[], options: BenchmarkOptions = {}, control: RunControl = {}): Promise<BenchmarkBatchResult> {
  const pace = makePacer(control);
  const results: BenchmarkResult[] = [];
  const errors: Array<{ id: string; reason: string }> = [];
  for (let i = 0; i < ids.length; i++) {
    try {
      // per-character progress inside would reset the bar every character; report per character instead
      results.push(await benchmarkScore(session, ids[i], options, { shouldCancel: control.shouldCancel, yieldMs: control.yieldMs }));
    } catch (err) {
      if (isCancelled(err)) throw err;
      errors.push({ id: ids[i], reason: err instanceof Error ? err.message : String(err) });
    }
    await pace({ phase: "benchmark", done: i + 1, total: ids.length, label: ids[i] });
  }
  return { results, errors };
}

export async function runEchoLabPass(session: LabSession, options: EchoLabPassOptions = {}, control: RunControl = {}): Promise<EchoLabPassResult> {
  const started = now();
  const startScorings = session.scorings;
  const bestOwner = await bestOwners(session, options, control);
  let benchmarks: BenchmarkBatchResult | null = null;
  if (options.benchmark) {
    const ids = Array.isArray(options.benchmark) ? options.benchmark : bestOwner.characters.map((c) => c.id);
    benchmarks = await benchmarkMany(session, ids, options.benchmarkOptions, control);
  }
  return {
    fingerprint: session.fingerprint,
    computedAt: new Date().toISOString(),
    ms: now() - started,
    scorings: session.scorings - startScorings,
    bestOwner,
    benchmarks,
  };
}

/** Runs one job on a session. */
export async function runJob(session: LabSession, job: EchoLabJob, control: RunControl = {}): Promise<EchoLabResultMap[EchoLabJob["kind"]]> {
  switch (job.kind) {
    case "pass":
      return runEchoLabPass(session, job.options, control);
    case "bestOwner":
      return bestOwners(session, job.options, control);
    case "benchmark":
      return benchmarkMany(session, job.characterIds ?? builtCharacterIds(session.account), job.options, control);
    case "potential":
      return echoPotential(session, job.echoId, job.target, job.options, control);
    case "reroll":
      return rerollAdvice(session, job.characterId, job.slot, job.options, control);
    case "spareReroll":
      return spareReroll(session, job.echoId, job.target, job.options, control);
    case "spareRerollFor":
      return spareRerollFor(session, job.echoId, job.characterId, job.options, control);
    case "rerollOutcome":
      return rerollOutcome(session, job.characterId, job.slot, job.lines, control, { erNeed: job.erNeed });
    case "engineView":
      return engineView(session, job.characterId, job.options, control);
    case "tuneSlot":
      return tuneSlot(session, job.characterId, job.slot, control);
    case "tuneCost":
      return tuneCost(session, job.characterId, job.slot, control);
    case "tunerPlan":
      return tunerCandidates(session, job.options, control);
    case "rollQuality":
      return rollQuality(session, job.echoId, job.target ?? null, job.options, control);
    case "rollRatings":
      return rollRatings(session, job.items, job.options, control);
    case "farmNext":
      return farmNext(session, job.options, control);
    case "farmTeam":
      return farmTeam(session, job.characterId, job.slot, job.options, control);
    case "setLab":
      return setLab(session, job.characterId, job.options, control);
    case "setLabTeam":
      return setLabTeam(session, job.characterId, job.keys, job.options, control);
    default:
      throw new Error(`Unknown Echo Lab job ${(job as { kind?: string }).kind}`);
  }
}
