// Wuthering Tools+ — the partners' line of an Advisor row, on made-up accounts and the shipped kit tables (batch 36).
import { describe, expect, it } from "vitest";
import kitsFile from "../kits/data/kits.json";
import { KIT_INDEX_ENTRIES } from "../kits/load";
import type { KitsFile } from "../kits/kits";
import { onAccountOf, type AccountSide } from "../kits/onAccount";
import { accountCharacterOf } from "../account/accountState";
import { isRosterCharacter } from "../display/names";
import { playsWith } from "./playsWith";

const file = kitsFile as unknown as KitsFile;
const lines = (name: string, owned: string[]) => {
  const characters = Object.fromEntries(owned.map((k) => [k, { weapon: "RedSpring", weapons: {} }]));
  const side = (key: string): AccountSide | null => (characters[key] ? accountCharacterOf(key, characters[key]) : null);
  return playsWith(onAccountOf({ file, kit: file.kits[name]!, index: KIT_INDEX_ENTRIES, inApp: isRosterCharacter, characters, side, rankedTeams: null }), name);
};

describe("who a featured resonator plays with", () => {
  it("nobody owned: the strongest team, both partners unticked unless everyone has them", () => {
    const [best] = lines("Anna", []);
    expect(best!.lead).toBe("Strongest team: with");
    expect(best!.mates).toHaveLength(2);
    expect(best!.mates.every((m) => m.key !== "Anna")).toBe(true);
    expect(best!.mates.some((m) => !m.owned)).toBe(true);
  });

  it("with exactly those two: both ticked, and no second line", () => {
    const mates = lines("Anna", [])[0]!.mates.map((m) => m.key);
    const mine = lines("Anna", mates);
    expect(mine).toEqual([{ lead: "Strongest team: with", mates: mates.map((key) => ({ key, owned: true })) }]);
  });

  it("without one of the strongest team: a second line with two the player has", () => {
    const everyone = KIT_INDEX_ENTRIES.map((k) => k.appKey).filter((k) => k !== "Anna");
    const first = lines("Anna", [])[0]!.mates.map((m) => m.key);
    const mine = lines("Anna", everyone.filter((k) => k !== first[0]));
    expect(mine[0]!.mates.find((m) => m.key === first[0])!.owned).toBe(false);
    expect(mine[1]!.lead).toBe("With who you have:");
    expect(mine[1]!.mates.every((m) => m.owned)).toBe(true);
  });

  it("owned: the strongest team the account can field", () => {
    const everyone = KIT_INDEX_ENTRIES.map((k) => k.appKey);
    expect(lines("Anna", everyone)).toMatchObject([{ lead: "Strongest team you can field: with", mates: [{ owned: true }, { owned: true }] }]);
  });
});
