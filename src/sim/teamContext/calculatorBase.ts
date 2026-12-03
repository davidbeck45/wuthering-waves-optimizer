// Wuthering Tools+ — what the calculator adds to a team buff outside its definition. `src/buffs/teamBuffs.ts` sets
// these by the buff's key when it is switched on, whatever its stacks: Pact of Neonlight Leap's 15 % ATK before its
// Tune Break Boost part, the 10 % Crit DMG Suoming's S2 gives with the Outro before its Unison Boon stacks.
//
// Two readers. The Buff finder (buffFinder/buffIndex.ts) adds them to a row's figure: without them it read
// "up to +15 % ATK" where the calculator gives 15 to 30 %. The team derivation (resolveTeam.ts) keeps such a buff at
// zero stacks, since its base still lands.
//
// buffFinder/buffIndex.test.ts reads teamBuffs.ts and fails when it hardcodes a figure this table lacks.
export const CALCULATOR_BASE: Record<string, Record<string, number>> = {
  PactofNeonlightLeap: { ATK: 0.15 },
  S2BreakingThunderSlayingEvil: { CritDMG: 0.1 },
};
