// Wuthering Tools+ Echo Lab — where a Sonata's echoes come from, and how often an echo drops with a given main stat.
// Pure data with its sources; "Farm next" prints it beside a target. Released content only.
//
// Places: the Wuthering Waves Wiki, pages "Tacet Suppression" (edited 2026-11-11) and "Nightmare Purification", read
// 2026-12-24; the fields new in 3.3, 3.5, 3.7 and 4.0 also stand in Kuro's patch notes. The Lawless Zone (4.0) and its
// two Sonatas are in the 4.0 notes, but no list yet says that the one gives the others: `check` until the wiki does.
// Main stats: the players' drop log "Wuthering Waves Data Gathering", tab ECHO SUMMARY (versions 2.0 to 2.4), read
// 2026-12-24. How many of a field's echoes are Cost 3 and how many Cost 1 is in no source, so no "days to an echo".
import { YIELDS } from "../materials/farmTime";

export interface EchoPlace {
  /** as the game writes it */
  name: string;
  /** null for a Nightmare Nest */
  region: string | null;
  /** a Tacet Field costs Waveplates to claim, a Nightmare Nest does not */
  kind: "field" | "nest";
  sets: readonly string[];
  /** that these Sonatas drop here is likely, not confirmed */
  check?: true;
}

const field = (region: string, name: string, ...sets: string[]): EchoPlace => ({ name, region, kind: "field", sets });
const nest = (name: string, set: string): EchoPlace => ({ name, region: null, kind: "nest", sets: [set] });

export const ECHO_PLACES: readonly EchoPlace[] = [
  field("Jinzhou", "Central Plains", "LingeringTunes", "RejuvenatingGlow"),
  field("Jinzhou", "Desorock Highland I", "SierraGale", "FreezingFrost"),
  field("Jinzhou", "Desorock Highland II", "VoidThunder", "MoltenRift"),
  field("Jinzhou", "Dim Forest", "HavocEclipse", "MoonlitClouds"),
  field("Jinzhou", "Port City of Guixu", "MoltenRift", "RejuvenatingGlow"),
  field("Jinzhou", "Tiger's Maw", "FreezingFrost", "VoidThunder"),
  field("Jinzhou", "Whining Aix's Mire", "CelestialLight", "LingeringTunes"),
  field("Rinascita", "Beohr Waters", "GustsofWelkin", "MidnightVeil"),
  field("Rinascita", "Fagaceae Peninsula", "FrostyResolve", "EternalRadiance"),
  field("Rinascita", "Mournfell Canyon", "WindwardPilgrimage", "FlamingClawprint"),
  field("Rinascita", "Penitent's End", "EmpyreanAnthem", "MidnightVeil"),
  field("Rinascita", "Riccioli Islands", "EternalRadiance", "TidebreakingCourage"),
  field("Lahai-Roi", "Frostlands Transit Port", "TrailblazingStar", "SoundofTrueName"),
  field("Lahai-Roi", "Mawburrow Desert", "RiteofGildedRevelation", "PactofNeonlightLeap"),
  field("Lahai-Roi", "Mount Gjallar", "TrailblazingStar", "ChromaticFoam"),
  field("Lahai-Roi", "Solisia Landing", "WishesofQuietSnowfall", "ReelofSplicedMemories"),
  field("Lahai-Roi", "Stagnant Run", "RiteofGildedRevelation", "HaloofStarryRadiance"),
  field("Mengzhou", "Eastern Xuan Peaks", "SongofFeatheredTrace", "HeartofEvilsPurge"),
  field("Mengzhou", "Western Fang Peaks", "SongofFeatheredTrace", "LampofNetherRoad"),
  field("Mengzhou", "Heart of Flames", "HeartofSwornVigil", "FlashofElectricReflection"),
  field("Mengzhou", "Heart of Stillness", "HeartofSwornVigil", "FlowerofTingedYearning"),
  { ...field("New Federation", "Lawless Zone", "VowforTomorrow", "ThornsofAmbition"), check: true },
  nest("Fallen Grave", "DreamoftheLost"),
  nest("Honami City", "ThreadofSeveredFate"),
  nest("The Wastelands", "CrownofValor"),
  nest("Three Heroes' Crest", "FlamewingsShadow"),
  nest("Tideline Verge", "LawofHarmony"),
];

/** the Sonatas nobody has written a place down for: Farm next names none */
export const NO_PLACE_KNOWN: readonly string[] = ["ShadowofShatteredDreams"];

export const placesOf = (set: string | null | undefined): EchoPlace[] => (set ? ECHO_PLACES.filter((p) => p.sets.includes(set)) : []);

const KIND_NAME: Record<EchoPlace["kind"], string> = { field: "Tacet Field", nest: "Nightmare Nest" };

/** "Riccioli Islands Tacet Field", "Fallen Grave Nightmare Nest" */
export const placeName = (place: Pick<EchoPlace, "name" | "kind">): string => `${place.name} ${KIND_NAME[place.kind]}`;

/** What one place asks for: "60 Waveplates a claim", or nothing at a nest. */
export const placeCost = (place: Pick<EchoPlace, "kind">): string => (place.kind === "field" ? `${YIELDS.tacet.waveplates} Waveplates a claim` : "no Waveplates");

/** Where to get a Sonata's echoes: "Central Plains or Port City of Guixu Tacet Field", and what a visit costs. Null when
 *  no source names a place. */
export function whereOf(set: string | null | undefined): { text: string; cost: string } | null {
  const places = placesOf(set);
  if (!places.length) return null;
  const names = [...places.slice(0, -1).map((p) => p.name), placeName(places[places.length - 1])];
  return { text: `${names.join(" or ")}${places.some((p) => p.check) ? " (check in game)" : ""}`, cost: placeCost(places[0]) };
}

/** The six elements share one figure, their average: the log's differences between them (11.6 % to 13.8 %) are noise. */
const ELEMENT_SHARE = 0.127;
const MAIN_SHARE: Record<number, { logged: number; shares: Record<string, number> }> = {
  4: { logged: 2245, shares: { CritRate: 0.197, CritDMG: 0.196, HP: 0.17, ATK: 0.167, DEF: 0.152, HealingBonus: 0.119 } },
  3: {
    logged: 2689,
    shares: { Glacio: ELEMENT_SHARE, Fusion: ELEMENT_SHARE, Electro: ELEMENT_SHARE, Aero: ELEMENT_SHARE, Spectro: ELEMENT_SHARE, Havoc: ELEMENT_SHARE, DEF: 0.063, EnergyRegen: 0.061, HP: 0.059, ATK: 0.058 },
  },
  1: { logged: 1581, shares: { HP: 0.337, ATK: 0.335, DEF: 0.328 } },
};

/** How often an echo of a cost drops with a main stat, 0 to 1; null for one that cost cannot roll. */
export const mainShare = (cost: number, main: string): number | null => MAIN_SHARE[cost]?.shares[main] ?? null;

/** "about 1 Cost 3 echo in 16 drops with Energy Regen"; `label` = the main stat as the page writes it */
export function mainShareText(cost: number, main: string, label: string): string | null {
  const share = mainShare(cost, main);
  return share ? `about 1 Cost ${cost} echo in ${Math.round(1 / share)} drops with ${label}` : null;
}

export const PLACES_SOURCE = { name: "Wuthering Waves Wiki", url: "https://wutheringwaves.fandom.com/wiki/Tacet_Suppression", date: "2026-12-24" } as const;
export const MAIN_STATS_SOURCE = {
  name: "Wuthering Waves Data Gathering",
  url: "https://docs.google.com/spreadsheets/d/1DTM0dzTnKdeGyvkgJdPyyp19K_GmOFdovfB1mwN69Es",
  /** echoes logged, all three costs */
  logged: Object.values(MAIN_SHARE).reduce((n, c) => n + c.logged, 0),
} as const;
