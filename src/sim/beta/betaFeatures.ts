// Wuthering Tools+: the beta features. Parts of Tools+ that work and may still change, off until the player turns them
// on under Settings, Labs (PlusBetaLabs.vue). Data only, so a test and wuwa-tools' `repos.py` can read it.
//
// A switch stands in Ryan's own Labs store (`settings.labs["plus:<id>"]`), so it needs no storage name of its own,
// travels in an export like every other setting, and "Delete your data" already knows it.
//
// How a feature ends: before `until` it either becomes a part of the site for everyone (delete the row and its
// `isBetaOn` / `useBeta` calls: a switch left in someone's settings is simply not read any more) or it goes, and
// What's new says which. `repos.py status` in wuwa-tools counts the days.

export interface BetaFeature {
  id: string;
  /** what it is, a few words */
  title: string;
  /** what changes when it is on, and what it writes, if anything */
  details: string;
  /** what does not work yet, said before a player finds it */
  gaps?: string;
  /** where to try it: the address and the words on the link */
  to: string;
  toLabel: string;
  /** YYYY-MM-DD: offered since, and decided by */
  since: string;
  until: string;
}

export const BETA_FEATURES = [
  {
    id: "liveLink",
    title: "Live team damage in the calculator",
    details: "Change an echo, a weapon or a sequence, and a line says at once what it does to one of your saved teams over its whole rotation, with Undo. It writes nothing by itself.",
    gaps: "It follows one team, the one you looked at last or else your strongest, and wuwa_calc does not read the levels of a resonator, a weapon or a skill. The line and its Undo go when you leave the calculator; the change stays.",
    to: "/?screen=echoes",
    toLabel: "Open the calculator",
    since: "2026-12-24",
    until: "2027-02-02",
  },
  {
    id: "followTeams",
    title: "Saved teams keep up by themselves",
    details: "Teams from Team rankings are brought up to date after an update of the site or a change to your account. For the teams you already had it asks first, with a tick for each. A team you edit from now on is never touched. A copy is kept: Undo is on the team's card, also after you turn this off, but the teams already brought up to date stay as they are until you press it.",
    gaps: "It works while Teams or My account is open, not on other pages. A name Team rankings gave a team is kept in step without a word; a name you typed stays. The rotations saved on your resonators are not renewed, and only the newest change of a team can be undone.",
    to: "/teams",
    toLabel: "Open Teams",
    since: "2026-12-24",
    until: "2027-02-02",
  },
  {
    id: "newEchoes",
    title: "New since the last import",
    details: "After you import an account, the inventory and Echo Lab get a New filter: the echoes that were not there before the import, each with its verdict. It reads the backup made before the import and writes nothing.",
    gaps: "The list starts at an import that replaces the account; echoes you add after it, by hand, from screenshots or a WaveScan file, are in it too. When most of the inventory is new, there is no filter.",
    to: "/inventory",
    toLabel: "Open the inventory",
    since: "2026-12-24",
    until: "2027-02-02",
  },
  {
    id: "compareNew",
    title: "Compare new resonators on the banners",
    details: "When two or more resonators on the running banners are not on your account, the Pull advisor shows them side by side: their best team with yours, what they do to a team you have, and what they cost. It writes nothing.",
    gaps: "Each is counted as one copy at S0 on standard gear without a signature weapon.",
    to: "/convene?tab=advisor",
    toLabel: "Open the Pull advisor",
    since: "2026-12-24",
    until: "2027-02-02",
  },
  {
    id: "phonePulls",
    title: "Import your pulls without a PC",
    details: "My pulls shows steps to copy the Convene History link on an Android phone, a PlayStation or an Xbox. It only adds text and writes nothing.",
    gaps: "The steps come from other pull trackers and we have not tried them ourselves. There are none for an iPhone or iPad.",
    to: "/convene?tab=pulls",
    toLabel: "Open My pulls",
    since: "2026-12-24",
    until: "2027-02-02",
  },
] as const satisfies readonly BetaFeature[];

export type BetaId = (typeof BETA_FEATURES)[number]["id"];

/** The feature's key among Ryan's Labs switches: the prefix keeps it apart from every key of Ryan's. */
export const betaKey = (id: string): string => `plus:${id}`;
