// Wuthering Tools+ — the one wording for the figures every plus page shows (src/sim/README.md, "The shared page
// pieces"). The same number was "Avg DMG / rotation", "avg damage per rotation", "Team avg DMG per rotation",
// "Average damage per rotation", "DPR" and "Account DPR" on six pages (batch 21 audit, copy-01). A label, a column
// heading or a sentence that names one of these imports it from here, so the next page cannot drift.

/** In running text and as a label under a figure: "8.11M damage per rotation". */
export const DMG_ROT = "damage per rotation";
/** A column heading or a tile's label, where the line is short. */
export const DMG_ROT_HEAD = "Damage / rotation";
/** Said once per page, where the figure is first explained. */
export const DMG_ROT_LONG = "average damage per rotation";
/** Under a figure on a card too narrow for DMG_ROT: "8.11M / rotation". */
export const DMG_ROT_UNIT = "/ rotation";
/** A team's figure. */
export const TEAM_DMG_ROT = "team damage per rotation";

/** After the page has said DPS_LONG once. */
export const DPS = "DPS";
export const DPS_LONG = "damage per second (DPS)";
export const TEAM_DPS = "team DPS";

/** The two engines, as the pages name them. First mention on a page: RILEY_ENGINE_FIRST, then RILEY_ENGINE. */
export const OWN_ENGINE = "this app's calculator";
export const RILEY_ENGINE = "wuwa_calc";
export const RILEY_ENGINE_FIRST = "Riley31415's wuwa_calc";

/** Bringing back an account that was saved before, and where that is done: the Backups page's "Restore from a file",
 *  which takes a backup from here as well as an export from Settings and asks before it replaces anything. One name
 *  and one destination on every empty page. (A new player has no export: it is the LAST of the first steps.) */
export const RESTORE_BACKUP = "Restore your backup";
export const RESTORE_BACKUP_TO = "/backups#restore-file";

/** The action that runs a page's scoring again. */
export const SCORE_AGAIN = "Score again";
