// Wuthering Tools+ — what the calculator's own files don't say about Resonance Modes and Tune Break states, for the
// team derivation (resolveTeam.ts) and the Buff finder (kitTraits.ts). With version 4.0 Anna came without a
// `basic.stances` list: the kit has two Resonance Modes, its own damage is the same in both, so the calculator needs
// no switch for them. The kit's team buffs do: read without a mode, a teammate got both of Anna's Outro Skills at once, both
// halves of the S2, and a Tune Break Boost only somebody who inflicts that mode's Shifting can have.
//
// Pure data and small rules: no kit module is loaded here.

/** The Resonance Modes of a kit whose character module lists none. The first is the one counted when nothing says. */
const UNLISTED_MODES: Record<string, readonly string[]> = {
  Anna: ["Tune Concord", "Tune Rupture"],
};

/** Every Resonance Mode of a kit: the character module's list, else ours. */
export const modesOfKit = (characterId: string, stances: readonly string[] | null | undefined): readonly string[] =>
  stances?.length ? stances : UNLISTED_MODES[characterId] ?? [];

/** The attacks a kit can press in one of its unlisted modes only: a loop that has one says which mode it was played in. */
const MODE_ATTACKS: Record<string, Record<string, string>> = {
  Anna: { TuneConcordResponseBloomOfVoracityDMG: "Tune Concord", TuneRuptureResponseBloomOfVoracityDMG: "Tune Rupture" },
};

/** Whether a kit's mode has to be read off its team, because the calculator has no switch for it. */
export const hasUnlistedModes = (characterId: string): boolean => characterId in UNLISTED_MODES;

/**
 * The mode an unlisted kit is in on a team: the one its loop's own attacks name; else the mode of a teammate who shares
 * one that is not the first (Anna beside an Aemeath or a Lynae in Tune Rupture: Anna's Outro then pays 40%, not 15%); else
 * the first.
 */
export function unlistedModeOnTeam(characterId: string, loopKeys: Iterable<string>, teammateModes: ReadonlyArray<string | null>): string | null {
  const modes = UNLISTED_MODES[characterId];
  if (!modes) return null;
  const byAttack = MODE_ATTACKS[characterId] ?? {};
  for (const key of loopKeys) if (byAttack[key]) return byAttack[key]!;
  return modes.slice(1).find((mode) => teammateModes.includes(mode)) ?? modes[0]!;
}

/** Team buffs of one mode whose key names none ("SequenceNode2NewMoonEclipsed" is the Tune Rupture half of Anna's S2;
 *  its Tune Concord half has a key that says so). */
export const MODE_OF_BUFF: Record<string, string> = {
  SequenceNode2NewMoonEclipsed: "Tune Rupture",
};

/** Team buffs that only start once their receiver inflicts the Shifting of the provider's mode: "After a Resonator with
 *  Bloodbathed inflicts Tune Concord - Shifting or Tune Rupture - Shifting (matching Anna's Resonance Mode)". */
export const ASKS_MODE_SHIFTING: ReadonlySet<string> = new Set(["BloodbathedTuneBreakBoost", "SequenceNode2NewMoonEclipsedTuneConcord"]);

/** Sonata Effects whose team buff only starts once the wearer inflicts a Shifting: the mode the wearer must be in.
 *  Thorns of Ambition: "Inflicting Tune Concord - Shifting on an enemy grants the Resonator Compulsion", without which
 *  the Outro Skill hands over nothing. */
export const WEARER_MODE: Record<string, string> = {
  ThornsofAmbition: "Tune Concord",
};

/** What raises a team's Off-Tune Buildup Rate over its 100%, by whose kit. Mornye: "Increases the Off-Tune Buildup Rate
 *  of all nearby Resonators in the team within the Syntony Field by 50%", and by 20% more at S2. Nobody else in the
 *  game does, and no echo, set or weapon. */
export const OFF_TUNE_RATE: Record<string, { rate: number; sequence: { key: string; node: number; rate: number } }> = {
  Mornye: { rate: 50, sequence: { key: "SequenceNode2MorningStarofEntropy", node: 2, rate: 20 } },
};
