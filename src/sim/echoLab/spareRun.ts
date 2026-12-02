// Wuthering Tools+ Echo Lab — Transducers on spare echoes, running and keeping the jobs (batch 8, lane `spare`). One
// `spareReroll` worker job at a time through the shared Echo Lab client, cancelled when the tab is left; the answers
// are kept in this module for the page load, keyed by the account fingerprint, the tab's switches, the Energy Regen
// needs and the spare and its target, so leaving the tab and coming back shows what was read and reads on from there.
// Kept apart from useEchoLab.ts on purpose (two other lanes own its functions this batch).
import { shallowReactive } from "vue";
import { erFreeOf, erNeedsOf } from "../energy/energySubstats";
import { useEnergyNeeds } from "../energy/useEnergyNeeds";
import { CANCELLED } from "./core";
import { getEchoLabClient } from "./echoLabClient";
import type { RerollOptions } from "./rerollAdvice";
import { rerollOptionsFor } from "./rerollPick";
import type { SpareForResult, SpareRerollResult, SpareTarget } from "./spareTransducers";
import { rerollExtraKey, type RerollExtra } from "./transducerView";
import { useEchoLab } from "./useEchoLab";

export type SpareAnswer = SpareRerollResult | { error: string };
/** A spare judged on one resonator (the Re-roll advisor's spare echoes): its slot is the engine's pick, or none. */
export type SpareForAnswer = SpareForResult | { error: string };

export interface SpareItem {
  echoId: string;
  target: SpareTarget;
}

/** answers by `spareKey` */
const answers = shallowReactive(new Map<string, SpareAnswer>());
/** the Re-roll advisor's answers by `spareForKey` */
const forAnswers = shallowReactive(new Map<string, SpareForAnswer>());
/** how many spares the player asked to read, by account fingerprint: the tab reads on to there when it opens again, and
 *  reads the same spares again when one of the tab's switches changes the job (as the ranking does) */
const asked = shallowReactive(new Map<string, number>());

const epochOf = (): string => {
  try {
    return String(useEnergyNeeds().needsEpoch?.value ?? "");
  } catch {
    return "";
  }
};

export const spareKey = (fingerprint: string, extra: RerollExtra | undefined, epoch: string, item: SpareItem): string =>
  `${fingerprint}|${rerollExtraKey(extra)}|${epoch}|${item.echoId}|${item.target.characterId}|${item.target.slot}`;

export const spareForKey = (fingerprint: string, epoch: string, characterId: string, echoId: string): string => `${fingerprint}|for|${epoch}|${characterId}|${echoId}`;

const isCancel = (err: unknown): boolean => err instanceof Error && (err.name === CANCELLED || err.name === "AbortError");
const errorText = (err: unknown): string => (err instanceof Error ? err.message : String(err));

/** The re-roll options of a spare's target: the Re-roll tab's (a need of the target counts; with none known the spare's
 *  own Energy Regen lines are kept), with the Transducers tab's two switches. */
export function spareOptions(needs: Readonly<Record<string, number>>, characterId: string, extra?: RerollExtra, free: readonly string[] = []): RerollOptions {
  // `free`: the energy check's answer for the target is "no need" (a saved or played team asks none of them), so the
  // swap may cost the build Energy Regen: nothing is kept for an unknown need
  const options: RerollOptions = { ...rerollOptionsFor(needs, characterId, free) };
  if (extra?.canRepeat === false) options.canRepeat = false;
  if (extra?.rerollUnknownEr) delete options.keepUnknownEr;
  return options;
}

export function useSpareRun() {
  const lab = useEchoLab();
  const askedKey = (fp: string): string => fp;

  /** the answer for one spare under the current account and switches, null when not read yet */
  function answerOf(fp: string, extra: RerollExtra | undefined, item: SpareItem): SpareAnswer | null {
    return answers.get(spareKey(fp, extra, epochOf(), item)) ?? null;
  }

  const askedOf = (fp: string): number => asked.get(askedKey(fp)) ?? 0;
  const ask = (fp: string, n: number): void => {
    asked.set(askedKey(fp), Math.max(askedOf(fp), n));
  };
  /** Stop: what is asked for becomes what is read, so the tab does not read on when it opens again */
  const stopAt = (fp: string, n: number): void => {
    asked.set(askedKey(fp), Math.max(0, n));
  };

  /** Reads the items not read yet, in order, one job at a time, keyed under `fp` (the pass's fingerprint, which the page
   *  reads its answers with). An answer that failed is asked again. */
  async function run(fp: string, items: readonly SpareItem[], signal: AbortSignal, extra?: RerollExtra): Promise<void> {
    const epoch = epochOf();
    const todo = items.filter((item) => {
      const a = answers.get(spareKey(fp, extra, epoch, item));
      return !a || "error" in a;
    });
    if (!todo.length) return;
    const { account } = lab.snapshot();
    let needs: Record<string, number> = {};
    let free: string[] = [];
    try {
      needs = await erNeedsOf(useEnergyNeeds());
      free = await erFreeOf(useEnergyNeeds());
    } catch {
      needs = {};
      free = [];
    }
    for (const item of todo) {
      if (signal.aborted) return;
      try {
        const result = await getEchoLabClient().run({ kind: "spareReroll", echoId: item.echoId, target: item.target, options: spareOptions(needs, item.target.characterId, extra, free) }, account, { signal });
        answers.set(spareKey(fp, extra, epoch, item), result);
      } catch (err) {
        if (isCancel(err) || signal.aborted) return;
        answers.set(spareKey(fp, extra, epoch, item), { error: errorText(err) });
      }
    }
  }

  /** the Re-roll advisor's answer for one spare on one resonator, null when not read yet */
  function answerFor(fp: string, characterId: string, echoId: string): SpareForAnswer | null {
    return forAnswers.get(spareForKey(fp, epochOf(), characterId, echoId)) ?? null;
  }

  /** Reads the spares not read yet on one resonator, in order, one job at a time (the Re-roll tab's options: a need of
   *  theirs counts, with none known their Energy Regen lines are kept). An answer that failed is asked again. */
  async function runFor(fp: string, characterId: string, echoIds: readonly string[], signal: AbortSignal): Promise<void> {
    const epoch = epochOf();
    const todo = echoIds.filter((id) => {
      const a = forAnswers.get(spareForKey(fp, epoch, characterId, id));
      return !a || "error" in a;
    });
    if (!todo.length) return;
    const { account } = lab.snapshot();
    let needs: Record<string, number> = {};
    let free: string[] = [];
    try {
      needs = await erNeedsOf(useEnergyNeeds());
      free = await erFreeOf(useEnergyNeeds());
    } catch {
      needs = {};
      free = [];
    }
    const options = spareOptions(needs, characterId, undefined, free);
    for (const echoId of todo) {
      if (signal.aborted) return;
      try {
        const result = await getEchoLabClient().run({ kind: "spareRerollFor", echoId, characterId, options }, account, { signal });
        forAnswers.set(spareForKey(fp, epoch, characterId, echoId), result);
      } catch (err) {
        if (isCancel(err) || signal.aborted) return;
        forAnswers.set(spareForKey(fp, epoch, characterId, echoId), { error: errorText(err) });
      }
    }
  }

  return { answerOf, askedOf, ask, stopAt, run, answerFor, runFor };
}

/** for tests: forget every answer */
export function resetSpareRun(): void {
  answers.clear();
  forAnswers.clear();
  asked.clear();
}
