// Wuthering Tools+: a saved team in a sentence: "Aemeath · Mornye + Lynae" for a name the site wrote, the whole name where
// the player typed one ("My main team, Aemeath · Mornye + Lynae (wuwa_calc)" is not "Mornye + Lynae").
import { parsePresetName } from "../presets/presetName";
import { isWrittenTeamName } from "./teamName";

export const teamTitle = (team: { name: string; characterIds?: Array<string | null> | null }): string => (isWrittenTeamName(team.name, team.characterIds) && parsePresetName(team.name).title) || team.name || "A team";
