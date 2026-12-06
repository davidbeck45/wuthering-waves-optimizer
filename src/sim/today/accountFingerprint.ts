// Wuthering Tools+ — the roster ranking's fingerprint of the account as it is now, built exactly as /account builds it
// (account/useAccountData.ts `fingerprint`: the investment estimates on, the team-buffs switch as set), so /today finds
// the plan /account saved under it. Hashing only: no engine. `isSetUpCharacter` is myRankings/rankRoster.ts `isSetUp`
// (that module carries the engine, so it is not imported here); a test holds the two together.
import { rankingFingerprint } from "../myRankings/rankingCache";
import { autoTeamBuffs } from "../teamContext/autoTeamBuffs";

export const isSetUpCharacter = (characterData: unknown): boolean => Boolean((characterData as { weapon?: unknown } | null | undefined)?.weapon);

export function rankingFingerprintNow(characters: Record<string, unknown>, echoes: unknown[], teams: unknown[]): string {
  return rankingFingerprint({ characters, echoes, teams, investment: true, autoTeamBuffs: autoTeamBuffs.value });
}
