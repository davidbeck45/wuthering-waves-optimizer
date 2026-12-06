// Wuthering Tools+ — every plus tool that takes one character in its address, as one list (batch 21, ideas-06): the
// /account drawer's "Tools for <name>" row and the brief's "Do something about it" both read it, so the two cannot
// drift. A tool that has nothing for the character is left out: Weapon value, Echo Lab's re-roll, Cost to max and the
// team tools need them set up (a weapon equipped); the Buff finder lists what anyone can receive. The team tools need a
// full team of three to carry. Addresses come from the team-links seam (src/sim/teamLinks/) where it has one.
import { buffsLinkOf, buildTeamLinkOf, teamCharsOf } from "../teamLinks/teamLinks";
import { rotationPath } from "../rotation/hash";

export type CharacterLinkId = "build" | "rotation" | "cost" | "weapons" | "echo-lab" | "buffs";

export interface CharacterLink {
  id: CharacterLinkId;
  label: string;
  /** one line on what the page does for this character */
  why: string;
  to: string;
}

export interface CharacterLinkOptions {
  /** the team they play (three app keys): Build my team re-gears them in it, the cue card plays it */
  team?: ReadonlyArray<string | null | undefined> | null;
  /** links the page already shows elsewhere, left out */
  omit?: ReadonlyArray<CharacterLinkId>;
}

/** The order both pages show them in. */
export const CHARACTER_LINK_IDS: readonly CharacterLinkId[] = ["build", "rotation", "cost", "weapons", "echo-lab", "buffs"];

/** The plus tools for one character (`key`, the app's key), `owned` = set up with a weapon on this account. */
export function characterLinks(key: string, owned: boolean, opts: CharacterLinkOptions = {}): CharacterLink[] {
  const enc = encodeURIComponent;
  const team = opts.team ? teamCharsOf(opts.team) : null;
  const playable = owned ? team : null;
  const all: CharacterLink[] = [];
  if (playable) {
    all.push({ id: "build", label: "Build from your echoes", why: "new echoes for them from your inventory, teammates keeping theirs", to: buildTeamLinkOf(playable, { only: key }) });
    all.push({ id: "rotation", label: "Rotation cue card", why: "this team's rotation one swap per line, at your account", to: rotationPath({ kind: "chars", chars: [...playable] }) });
  }
  if (owned) {
    all.push({ id: "cost", label: "Cost to max", why: "every material left for the character, the weapon and the skills", to: `/account?focus=${enc(key)}&section=cost` });
    all.push({ id: "weapons", label: "Weapon value", why: "what the signature and each refinement add on your build", to: `/weapons?focus=${enc(key)}` });
    all.push({ id: "echo-lab", label: "Re-roll advisor", why: "which of their echoes to tune further, from Echo Lab", to: `/echo-lab?tab=reroll&character=${enc(key)}` });
  }
  all.push({ id: "buffs", label: "Buff finder", why: "every buff they can receive, and who in the game gives it", to: buffsLinkOf(key) });
  const omit = new Set(opts.omit ?? []);
  return all.filter((l) => !omit.has(l.id));
}
