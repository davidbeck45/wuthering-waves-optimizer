// Wuthering Tools+: maps wuwa_calc's EXECUTED casts (Riley's engine output) to
// this app's rotation actions. A faithful TypeScript port of
// ~/Projects/wuwa-tools/rotation-port/map_rotations.py (validated against the
// app's own damage engine); the matching cascade per cast is
//   override · exact MV (±0.06, tie-break by group / prefix hint / stage / name)
//   · aggregate (cast.mv × count == app row) · per-hit (cast == app row × N)
//   · ratio (a kit multiplier the app models as a buff) · tick (the app row is
//   an N-tick aggregate) · name-only · unmatched.
// Tune Breaks, 0-MV utility casts and cancelled echo forms are not actions in
// this app and are skipped (reported instead); a negative-status tick becomes
// the app's own per-tick negative-status action at the tick's stack count, and
// `enemyConfigOf` reads the team enemy settings a loop ran under (2026-09-14).

export interface AppRow {
  group: string;
  key: string;
  label: string | null;
  mv: number | null;
  echoKey?: string;
  /** the row's MV formula as the app writes it ("10.20%+0.37%*19"), where `landedRepeats` needs it */
  expr?: string | null;
}

export interface EchoRows {
  name: string;
  rows: AppRow[];
}

export interface Cast {
  name: string;
  /** the kit's own motion value (Riley's `action.mv`) — what the app's rows carry. Never the run's value: a
   *  sequence's "+100% multiplier" or a buff on the next two casts doubles that, and read as hits it doubled
   *  Aemeath's Finale in every import until 2026-09-14; the app applies those through its own chains and buffs */
  mv: number | null;
  /** the value the run applied after those multipliers, for the record */
  mvRun?: number | null;
  /** a press cut at its cancel frame lands only the hits before it (Riley's frame-accurate engine): the whole
   *  press's own motion value, which the cut one is matched as and pressed a share of */
  mvFull?: number | null;
  count: number;
  cast: string | null;
  node: string | null;
  queued?: boolean;
  /** fired by a hook rather than pressed (a coordinated / follow-up hit) — never the incoming resonator's first press */
  triggered?: boolean;
  by?: string | null;
  /** the enemy debuffs the engine held while this cast ran, by stack count (a traced run's `heldEnemy`, parsed by
   *  `enemyStacksOf` / the exporter): Havoc Bane, Tune Strain - Interfered, Electro Rage, and the tick statuses */
  held?: EnemySeen;
}

/** stack counts read off a traced hit's `heldEnemy` roster ("Havoc Bane x9" → havocBane: 9) */
export type EnemySeen = Partial<Record<"havocBane" | "strain" | "electroRage" | "electroFlare" | "aeroErosion" | "glacioChafe" | "spectroFrazzle" | "fusionBurst" | "glacioBite", number>>;

export interface MappedAction {
  order: number;
  key: string;
  type: string;
  count: number;
  /** action-level buffs the app applies to this press (a Duet burst's run multiplier) */
  buffs: Array<{ modifier: string; modifierValue: number }>;
  /** per-action overrides of the character's own toggles (the app's RotationAdvancedConfig shape) */
  advancedConfig?: { buffs: Record<string, { isEnabled: boolean }> };
  excludeTeamBuffs: boolean;
  excludeWeaponBuffs: boolean;
  isDisabled: boolean;
  mainEcho?: string;
  mainEchoRank?: number;
  /** a negative-status tick: the stack count the tick ran at (the app's per-action `negativeStatusStacks`) */
  negativeStatusStacks?: number;
  /** an Electro Flare tick: the Electro Rage stacks held at that moment */
  electroRageStacks?: number;
}

/** the app's team enemy settings (`TeamEnemyConfig` stack fields) */
export type EnemyStacks = Record<"spectroFrazzleStacks" | "aeroErosionStacks" | "havocBaneStacks" | "fusionBurstStacks" | "electroFlareStacks" | "electroRageStacks" | "glacioChafeStacks" | "strainStacks", number>;

export interface MapReport {
  methods: Record<string, number>;
  unmatched: string[];
  review: string[];
  skipped: string[];
  status: string[];
  multipliers: string[];
  /** hand-mapped casts whose motion value is other data on the two sides (see `DIFFERS`), "cast 74.28% → key 63.62%" */
  differs?: string[];
}

export type Overrides = Record<string, string | null>;

/** A resonator's reason why its hand-mapped casts carry other motion values than the app's rows: the two sides hold
 *  different data for the same press (a beta kit against the released one). Such a cast is pressed at the app's own
 *  value and reported under `differs`, never as a kit multiplier. No cast has this name. Mirrors map_rotations.DIFFERS. */
export const DIFFERS = "_differs";

// Riley-name ⇄ app-key aliases live in rileyNames.ts (dependency-free) so the presets / account code that only needs
// rileyNameOf does not pull this whole mapper into the entry chunk; re-exported here for the existing importers.
import { ALIAS, appKeyOf, rileyNameOf } from "./rileyNames";
export { ALIAS, appKeyOf, rileyNameOf };

/** Hand-checked corrections (wuwa-tools/rotation-port/overrides.json); null drops the cast. */
export const OVERRIDES: Record<string, Overrides> = {
  // the Mech chain shares motion values with her own (Mech 2 = Charged I 92.83, Mech 4 = Aemeath 4, Mech Charged II = Aemeath Charged II)
  Aemeath: {
    "Basic - Mech 1": "BasicAttackMechStage1DMG", "Basic - Mech 2": "BasicAttackMechStage2DMG",
    "Basic - Mech 3": "BasicAttackMechStage3DMG", "Basic - Mech 4": "BasicAttackMechStage4DMG",
    "Heavy - Mech: Charged I": "HeavyAttackMechChargedIDMG", "Heavy - Mech: Charged II": "HeavyAttackMechChargedIIDMG",
    "Heavy - Aemeath: Charged I": "HeavyAttackAemeathChargedIDMG", "Heavy - Aemeath: Charged II": "HeavyAttackAemeathChargedIIDMG",
  },
  Brant: { "Forte - Returned from Ashes (S6 Blast)": "S6AlltheWorldsaCaptainsCarnevaleBlastDMG" },
  // Beneath the Sea = Flowing Suffocation × 4.7: wuwa_calc folds her S3 into the MV, the app applies it through the chain
  Cantarella: { "Basic - Dreamweaver": null, "Liberation - Beneath the Sea": "FlowingSuffocationDMG" },
  // × 2.75: Heart Sword Intent doubling + the chain's bonus, both kit buffs in the app
  Qingxiao: { "Forte Heavy - Heaven's Reckoning": "HeavenSReckoningEphemeralTranscendenceDMG" },
  // wuwa_calc and the app disagree on which MV belongs to which of Yang Font's / Yin Vessel's holds: the names win
  Jingran: { "Skill - Afterlife's Guide": "AfterlifeSGuideDMG", "Skill - Netherworld Traverse": "NetherworldTraverseDMG" },
  // 64.42 % × 2 in wuwa_calc vs 64.12 % × 2 in the app: a typo on one side, the same-named row rather than Sanguine Pulse 2
  Danjin: { "Skill - Crimson Erosion 1": "CrimsonErosion1" },
  // a fixed 666-point hit, flat in the app's table (no MV to match on); Riley's c37c7f4 names the dodge a Dash
  Galbrena: { "Dodge - Hellstride": "HellstrideDMG", "Dash - Hellstride": "HellstrideDMG" },
  // S6 The Ultimatum: two Phantoms off each Death Messenger, 100 % each, which the app holds as one row (100 % × 2)
  Calcharo: { "Forte Heavy - Death Messenger (S6 Phantom)": "SequenceNode6TheUltimatum" },
  // Riley's 2aeccb8 splits Death Snip in three so Spread can come between: the head (29.81 %), Spread (its own row) and
  // "Death Snip (End)", which plays itself (14.91 + 104.34 = 119.25 %). The app's Death Snip row holds the head's and
  // the end's hits (149.06 %) and the head already presses it (one fifth of the row, the tick rule), so the end is
  // dropped: by motion value it landed on Hanging Finality (119.30 %), a press Chisa never makes, in every Chisa loop
  Chisa: { "Basic - Death Snip (End)": null },
  // × 3.49: her S3 Confession Starflash, which the app applies through the chain (+249%); the Ring's extra Starflash
  // is too far from the row's name for the ratio rule
  Phoebe: { "Forte Heavy - Starflash (Ring of Mirrors, S3 Confession)": "HeavyAttackStarflashDMG" },
  // his "Echo - Mech Abomination" is the Strike alone (48.64 %; Mech Waste is a cast of its own), and the app wrote the
  // Strike's rank-5 value without its percent sign ("48.64") until Ryan's 1fd42999 (2026-12-15), so no motion value matched
  // it and the name alone picked Mech Waste. The row reads "48.64%" now and matches by its figure; the override stays as a guard
  // Lion Awakens: the game's level-10 table holds 99.41 % per hit (99.41%*2) before Lion's Pride's +50 %; Riley's kit holds
  // 66.27 % and adds the inherent on top (198.81 % in his run), so his figure for the Intro is two thirds of the game's.
  // Pressed at the app's row, with Lion's Pride left to the kit's buff; the description and the brief say so (2026-11-23)
  Lingyang: {
    [DIFFERS]: "the game's level-10 skill table holds Lion Awakens at 99.41 % per hit before Lion's Pride, his kit 66.27 % with Lion's Pride's +50 % on top, so his engine counts this hit at two thirds of the game's; in the app keep Lion's Pride on, it adds the 50 %",
    "Echo - Mech Abomination": "MechAbominationStrike",
    "Intro - Lion Awakens": "LionAwakensDMG",
  },
  // Reminiscence: Suhsin as Hsin casts it: Ryan's 1fd42999 (2026-12-15) brought the app's Hsin Cast row to the game's
  // current table, 8.20%*5 + 232.56% at rank 5 (it was 13.68%*5); Riley's kit (hsin.ts, SUHSIN_HSIN) still runs
  // 1368 × 5 + 23256, though his own note in mengzhou.ts names 8.20. No motion value matched and the cast fell to
  // three presses of Hsin's Outro (100 % each). Pressed at the app's row; the description says the two differ (2026-12-16)
  Hsin: {
    [DIFFERS]: "the game's echo table holds Reminiscence: Suhsin's cast in Hsin's hands at 8.20 % × 5 + 232.56 % at rank 5 (273.56 %), his kit 13.68 % × 5 + 232.56 % (300.96 %), so his engine counts this cast a tenth above the game's",
    "Echo - Reminiscence: Suhsin (Hsin)": "HsinCastDMG",
  },
};

/** a set's own damage, pressed in the app as an echo-set attack (Midnight Veil 5pc: 480% Havoc DMG on the Outro) */
const SET_ATTACKS: Record<string, string> = { "Outro - Midnight Veil": "MidnightVeilDMG" };

/** wuwa_calc casts named after an echo's passive rather than the echo: the app echo they belong to */
/** cast names that are not the echo's own; since Riley's frame-accurate engine (2026-10-02) a rotation-placed echo cast
 *  carries no queuing gear (`by`), so his cast names are all there is to go on */
const ECHO_ALIASES: Record<string, string> = {
  coreofcollapse: "Reminiscence: Threnodian - Leviathan",
  reminiscenceleviathan: "Reminiscence: Threnodian - Leviathan",
  trickster: "Reminiscence: Denia",
};

const NODE_PREF: Record<string, string[]> = { Forte: ["forteCircuit"], Liberation: ["liberation"], Intro: ["intro"], Skill: ["skill", "forteCircuit"], Normal: ["basic", "forteCircuit"] };
const CAST_PREF: Record<string, string[]> = { Outro: ["outro"], Echo: ["echoAttacks"], TuneBreak: ["tuneBreak"], Intro: ["intro"], Liberation: ["liberation"], Skill: ["skill"], Basic: ["basic"], Heavy: ["basic", "forteCircuit"] };
const PREFIX_HINT: Array<[string, string]> = [
  ["Dodge Counter", "dodgecounter"], ["Mid-air", "midair"], ["Forte Heavy", "heavyattack"], ["Forte Basic", "basicattack"],
  ["Forte Mid-air", "midair"], ["Heavy", "heavyattack"], ["Basic", "basicattack"], ["Skill", "skill"], ["Liberation", "liberation"], ["Intro", "intro"], ["Outro", "outro"],
];
const STATUS_RE = /(^|: )(Glacio Chafe|Glacio Bite|Fusion Burst|Electro Flare|Electro Rage|Aero Erosion|Spectro Frazzle|Havoc Bane|Tune Rupture|Tune Strain|Tune Hack)( - \d+ Stacks?)?$/i;
/** a kit's own cast named after a status ("Forte - Seraphic Duet: Tune Rupture" is Aemeath's Forte damage, an app row)
 *  is not a status tick: only a bare status name ("Fusion Burst - 10 Stacks", "Glacio Bite - Fine Snow") is the enemy's */
const KIT_RE = /^(Forte|Mid-air|Dodge Counter|Basic|Heavy|Skill|Liberation|Intro|Outro|Enhanced)\b/;
const isStatus = (name: string): boolean => STATUS_RE.test(name) && !KIT_RE.test(name);
/** a status tick the app has an action for: `ElementalEffect<Sub>` of type `negativeStatus`, per-tick stack count */
const TICK_RE = /^(Spectro Frazzle|Aero Erosion|Fusion Burst|Electro Flare|Glacio Chafe) - (\d+) Stacks?$/;
const TICK_SUB: Record<string, string> = { "Spectro Frazzle": "SpectroFrazzle", "Aero Erosion": "AeroErosion", "Fusion Burst": "FusionBurst", "Electro Flare": "ElectroFlare", "Glacio Chafe": "GlacioChafe" };
/** the app's stack→motion-value tables end at 13 (Aero Erosion at 12, Electro Flare at 16 since Ryan's 3.7); Riley's
 *  engine climbs past that (Glacio Chafe x16) */
const tickCap = (sub: string): number => (sub === "AeroErosion" ? 12 : sub === "ElectroFlare" ? 16 : 13);
const RAGE_RE = /^Electro Rage - (\d+) Stacks?$/;
/** Aemeath's "Forte - Seraphic Duet: Fusion Burst": the status calculated at the target's cap rung without spending
 *  the stacks, multiplied by her Fusion Trail / Stardust Resonance / S2 (Riley: `mv: 0` + AddMv from the ladder +
 *  MulMv from her buffs, so `mvRun` = cap rung × (1 + multiplier)). The app presses the same thing as her
 *  ElementalEffectFusionBurst at the cap with the run's multiplier as an action-level talentModifierMultiply, and her
 *  own two multiplier buffs switched off on every Fusion Burst row she presses (per-Duet in the game and in Riley's
 *  model; on the status's own tick they would inflate it). The ladder is calculator.ts's Fusion Burst MV table. */
const DUET_BURST = "Forte - Seraphic Duet: Fusion Burst";
const FUSION_BURST_MV = [0, 84.0, 152.29, 220.58, 288.88, 357.17, 425.46, 493.75, 562.04, 630.34, 698.63, 931.5, 1164.38, 1397.26];
const DUET_BURST_BUFFS = ["SeraphicDuetFusionBurst", "StardustResonance"];
const duetBurstOff = (): { buffs: Record<string, { isEnabled: boolean }> } => ({ buffs: Object.fromEntries(DUET_BURST_BUFFS.map((k) => [k, { isEnabled: false }])) });
const FB_TICK_RE = /^Fusion Burst - (\d+) Stacks?$/;
/** The Fusion Burst cap a loop ran at: the highest rung its own ticks fired (10, or 13 beside Denia); 10 when none. */
export function fusionBurstCapOf(casts: Cast[]): number {
  let cap = 0;
  for (const c of casts) { const m = FB_TICK_RE.exec(c.name); if (m) cap = Math.max(cap, Number(m[1])); }
  return cap ? Math.min(cap, 13) : 10;
}
/** The multiplier a Duet burst ran at, off its run MV against the cap rung; null when the cast carries no run MV. */
export function duetBurstOf(cast: Cast, cap: number): { cap: number; mult: number } | null {
  const run = cast.mvRun ?? 0;
  if (run <= 0) return null;
  return { cap, mult: Math.round((run / FUSION_BURST_MV[cap] - 1) * 10000) / 10000 };
}
/** the team-wide enemy settings the app holds, with the enemy panel's slider caps */
export const ENEMY_CAP: EnemyStacks = { spectroFrazzleStacks: 13, aeroErosionStacks: 12, havocBaneStacks: 9, fusionBurstStacks: 13, electroFlareStacks: 16, electroRageStacks: 13, glacioChafeStacks: 13, strainStacks: 9 };
const HELD_RE = /^(Havoc Bane|Tune Strain - Interfered|Electro Rage|Electro Flare|Aero Erosion|Glacio Chafe|Spectro Frazzle|Fusion Burst|Glacio Bite) x(\d+)/;
const HELD_KEY: Record<string, keyof EnemySeen> = { "Havoc Bane": "havocBane", "Tune Strain - Interfered": "strain", "Electro Rage": "electroRage", "Electro Flare": "electroFlare", "Aero Erosion": "aeroErosion", "Glacio Chafe": "glacioChafe", "Spectro Frazzle": "spectroFrazzle", "Fusion Burst": "fusionBurst", "Glacio Bite": "glacioBite" };

/** The enemy debuff stacks a traced hit ran under, off its `heldEnemy` roster (mirrors the exporter's `enemyOf`). */
export function enemyStacksOf(heldEnemy: Array<{ name: string }> | null | undefined): EnemySeen | undefined {
  let out: EnemySeen | undefined;
  for (const b of heldEnemy ?? []) {
    const m = HELD_RE.exec(b.name);
    if (m) (out ??= {})[HELD_KEY[m[1]]] = Number(m[2]);
  }
  return out;
}

/** The team-wide enemy settings one loop ran under (mirrors map_rotations.enemy_config_of): every tick status at the
 *  highest stack count its ticks reached in the loop, Electro Rage likewise (its own ticks, or the count held under an
 *  Electro Flare tick), and the debuffs the engine held rather than ticked — Havoc Bane, Tune Strain - Interfered — at
 *  the count in force on most of the loop's damage casts (ties to the higher count). Clamped to the panel's caps. */
export function enemyConfigOf(casts: Cast[]): EnemyStacks {
  const out: EnemyStacks = { spectroFrazzleStacks: 0, aeroErosionStacks: 0, havocBaneStacks: 0, fusionBurstStacks: 0, electroFlareStacks: 0, electroRageStacks: 0, glacioChafeStacks: 0, strainStacks: 0 };
  const held: Record<"havocBaneStacks" | "strainStacks", Map<number, number>> = { havocBaneStacks: new Map(), strainStacks: new Map() };
  for (const c of attachRage(casts)) {
    const nm = c.name;
    const n = c.count || 1;
    const enemy = c.held ?? {};
    const t = isStatus(nm) ? TICK_RE.exec(nm) : null;
    if (t) {
      const sub = TICK_SUB[t[1]];
      const key = (sub[0].toLowerCase() + sub.slice(1) + "Stacks") as keyof EnemyStacks;
      out[key] = Math.max(out[key], Number(t[2]));
      if (t[1] === "Electro Flare") out.electroRageStacks = Math.max(out.electroRageStacks, enemy.electroRage ?? 0);
      continue;
    }
    const r = isStatus(nm) ? RAGE_RE.exec(nm) : null;
    if (r) { out.electroRageStacks = Math.max(out.electroRageStacks, Number(r[1])); continue; }
    if (!c.mv) continue;
    held.havocBaneStacks.set(enemy.havocBane ?? 0, (held.havocBaneStacks.get(enemy.havocBane ?? 0) ?? 0) + n);
    held.strainStacks.set(enemy.strain ?? 0, (held.strainStacks.get(enemy.strain ?? 0) ?? 0) + n);
  }
  for (const key of ["havocBaneStacks", "strainStacks"] as const) {
    let best: [number, number] | null = null;
    for (const [stacks, hits] of held[key]) if (!best || hits > best[1] || (hits === best[1] && stacks > best[0])) best = [stacks, hits];
    if (best) out[key] = best[0];
  }
  for (const key of Object.keys(out) as Array<keyof EnemyStacks>) out[key] = Math.min(out[key], ENEMY_CAP[key]);
  return out;
}
const KEY_PREFIX_RE = /^(ResonanceSkill|ResonanceLiberation|ForteCircuit|BasicAttack|HeavyAttack|MidAirAttack|MidairAttack|DodgeCounter|IntroSkill|OutroSkill)/i;

/** The enemy's Tune Break row of his run (`TUNE_BREAK`, "Tune Break (Auto Generated)", and every kit's form of it, which
 *  keeps its name), as against a member's response to it (cast TuneBreak as well since his c37c7f4). */
export const isBreakItself = (name: string): boolean => /^Tune Break\b/.test(name);

export const norm = (s: string | null | undefined): string =>
  (s ?? "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

export function stripPrefix(name: string): string {
  let n = name.replace(/^(Forte |Mid-air |Dodge Counter |Basic |Heavy |Skill |Liberation |Intro |Outro |Echo |Utility |Tune Break)[- ]*/, "");
  n = n.replace(/\((S\d|Charged|Hold|Follow-Up|Swap|Mid-Air|Cancelled|Enhanced|green|red|blue)\)/g, "");
  n = n.replace(/\s+x\d+$/, "");
  n = n.trim().replace(/\b(\d)$/, "Stage$1"); // "… 2" -> "… Stage2" like the app keys
  return n.trim();
}
const hitsSuffix = (name: string): number | null => {
  const m = /\s+x(\d+)$/.exec(name);
  return m ? Number(m[1]) : null;
};
const hintOf = (name: string): string | null => {
  for (const [pre, h] of PREFIX_HINT) if (name.startsWith(`${pre} `) || name.startsWith(`${pre}:`)) return h;
  return null;
};

/** Python difflib's SequenceMatcher.ratio() (Ratcliff/Obershelp): 2 × matched / total. */
export function ratio(a: string, b: string): number {
  if (!a.length && !b.length) return 1;
  const matches = (x: string, y: string): number => {
    if (!x.length || !y.length) return 0;
    let bi = 0, bj = 0, best = 0;
    for (let i = 0; i < x.length; i++) {
      for (let j = 0; j < y.length; j++) {
        let k = 0;
        while (i + k < x.length && j + k < y.length && x[i + k] === y[j + k]) k++;
        if (k > best) { best = k; bi = i; bj = j; }
      }
    }
    if (!best) return 0;
    return best + matches(x.slice(0, bi), y.slice(0, bj)) + matches(x.slice(bi + best), y.slice(bj + best));
  };
  return (2 * matches(a, b)) / (a.length + b.length);
}

/** '37.88%*4+117.83%*3' -> 505.01 (null when the expression has no percent terms or is not a sum of them) */
export function mvOf(expr: unknown): number | null {
  if (!expr) return null;
  let total = 0;
  for (const term of String(expr).replace(/\s/g, "").split("+")) {
    if (!term) continue;
    const m = /^([\d.]+)%(?:\*(\d+))?$/.exec(term);
    if (m) total += Number(m[1]) * Number(m[2] ?? 1);
    else if (/^[\d.]+(\*\d+)?$/.test(term)) continue; // flat term
    else return null;
  }
  return total ? Math.round(total * 100) / 100 : null;
}

export function sim(castName: string, row: AppRow): number {
  const core = norm(stripPrefix(castName));
  const key = row.key.replace(/(DMG|Healing|Shield)$/, "");
  return Math.max(ratio(core, norm(stripPrefix(row.label ?? ""))), ratio(core, norm(key)), ratio(core, norm(key.replace(KEY_PREFIX_RE, ""))));
}

const stageOf = (cast: Cast): string | null => {
  const m = /\s(\d)$/.exec(cast.name.split("(")[0].trim());
  return m && (cast.cast === "Basic" || cast.cast === "Heavy" || cast.cast === null) ? m[1] : null;
};

type Score = [boolean, boolean, boolean, boolean, number];
// eslint-disable-next-line no-unused-vars -- the parameter of a function type
function rankRows(cast: Cast, cands: AppRow[]): { ordered: AppRow[]; score: (r: AppRow) => Score } {
  const pref = NODE_PREF[cast.node ?? ""] ?? CAST_PREF[cast.cast ?? ""] ?? [];
  const hint = hintOf(cast.name);
  const stage = stageOf(cast);
  const score = (r: AppRow): Score => {
    const k = norm(r.key);
    const stageOk = stage !== null && new RegExp(`stage${stage}(?!\\d)`).test(k);
    const stageBad = stage !== null && /stage\d/.test(k) && !stageOk;
    return [pref.includes(r.group), stageOk, !stageBad, hint !== null && k.includes(hint), sim(cast.name, r)];
  };
  const cmp = (x: Score, y: Score): number => {
    for (let i = 0; i < 5; i++) {
      const a = Number(x[i]), b = Number(y[i]);
      if (a !== b) return b - a;
    }
    return 0;
  };
  const ordered = [...cands].sort((a, b) => cmp(score(a), score(b)));
  return { ordered, score };
}
const sameScore = (a: Score, b: Score): boolean => a.every((v, i) => v === b[i]);

/** A cast the app splits into two rows (an echo's Blast + Crash, Jué's Thunderbolt + Spiral): `matchCast` returns
 *  both under "sum2" and `toActions` presses both. */
export type MatchHit = AppRow | AppRow[] | null;

export function matchCast(cast: Cast, rows: AppRow[], overrides: Overrides): [MatchHit, string, number] {
  const { name, mv: want, count } = cast;
  if (name in overrides) {
    const key = overrides[name];
    if (key === null) return [null, "override-drop", 0];
    const hit = rows.find((r) => r.key === key) ?? null;
    // the row already holds every hit the cast's count makes (Calcharo's two S6 Phantoms, 100 % each, are the app's
    // one "S6 The Ultimatum" row, 100 % × 2): pressed once
    if (hit && count > 1 && hit.mv && want && Math.abs(hit.mv - want * count) < 0.06 * count) return [hit, "override-aggregate", 1];
    return hit ? [hit, "override", count] : [null, `override key ${key} missing`, 0];
  }
  if (!want) return [null, "no-mv", 0];
  const tol = 0.06;
  // 1. exact, within rounding: 0.06 points, or 0.02 % of a large value (map_rotations.match). Phoebe's Outro is 528.48
  //    in Riley's kit and 528.41 % in the app's row: it fell to a name-only match, which the stock presets' pooled kit
  //    ratio 5.80 took over as PlungingAttackDMG × 5.80 while this importer, with one team's ratios, pressed
  //    AttentiveHeartDMG, so six Zani stock teams read two ways (2026-11-30)
  const exact = Math.max(tol, want * 0.0002);
  let cands = rows.filter((r) => r.mv && Math.abs(r.mv - want) < exact);
  // a row that holds the cast's figure to the hundredth beats rows that are only within rounding: Reminiscence: Suhsin
  // has Cast DMG at 273.60 % and, since Ryan's 1fd42999, Hsin Cast DMG at 273.56 % (it was 300.96 %); by name the Hsin
  // row won for every resonator's 273.60 cast. Mirrors map_rotations.match (2026-12-16)
  const same = cands.filter((r) => Math.abs((r.mv as number) - want) < 0.005);
  if (same.length) cands = same;
  if (cands.length) {
    const { ordered, score } = rankRows(cast, cands);
    if (cands.length === 1) return [ordered[0], "mv", count];
    return [ordered[0], sameScore(score(ordered[0]), score(ordered[1])) ? "mv-ambiguous" : "mv+name", count];
  }
  // 2. aggregate: the app row already holds all `count` ticks — name-gated (2026-09-15): the tolerance grows with the
  //    count, and 10 Diffusion ticks used to snap onto a basic-attack row by coincidence; without a resemblance the
  //    tick rule below (4b) is the right reading
  if (count > 1) {
    cands = rows.filter((r) => r.mv && Math.abs(r.mv - want * count) < tol * count && sim(name, r) >= 0.6);
    if (cands.length) return [rankRows(cast, cands).ordered[0], "aggregate", 1];
  }
  // 3. per-hit: the app row is one hit, the cast is N hits — every candidate ranked, not the first in table order
  //    (Rebecca's "1st Enhancement x5" is 5 × the enhanced row, not 10 × the base one); a row in the cast's own
  //    group needs less of a name (Buling's skill = 2 Thunder Talismans)
  const nHint = hitsSuffix(name);
  const pref = NODE_PREF[cast.node ?? ""] ?? CAST_PREF[cast.cast ?? ""] ?? [];
  const perHit: Array<[AppRow, number]> = [];
  // an echo cast that is a whole number of hits of exactly one of its echo's rows: Riley folds a summon's coordinated
  // hits into one cast since his frame-accurate engine (Jué's "Blessing of Time" = 15 × Coordinated DMG 16%)
  const divides = rows.filter((r) => r.mv && r.mv <= want + tol && Math.abs(want / r.mv - Math.round(want / r.mv)) < 0.01 && Math.round(want / r.mv) >= 2 && Math.round(want / r.mv) <= 40);
  const echoOne = name.startsWith("Echo - ") && divides.length === 1;
  for (const r of rows) {
    if (!r.mv || r.mv > want + tol) continue;
    const q = want / r.mv;
    const n = Math.round(q);
    // an echo with a single damage row (Hecate's Crescent Servants) needs no name resemblance
    if (Math.abs(q - n) < 0.01 && n >= 2 && n <= 40 && (nHint === null || n % nHint === 0 || nHint % n === 0)
      && (sim(name, r) >= 0.5 || rows.filter((x) => x.mv).length === 1 || (echoOne && r === divides[0])
        || (pref.includes(r.group) && n <= 4 && sim(name, r) >= 0.3))) {
      perHit.push([r, n]);
    }
  }
  if (perHit.length) {
    const best = rankRows(cast, perHit.map(([r]) => r)).ordered[0];
    const n = perHit.find(([r]) => r === best)![1];
    return [best, `per-hit×${n}`, count * n];
  }
  // 3b. a pair of rows: a cast the app splits in two (an echo's Blast + Crash, Jué's Thunderbolt + Spiral, Danjin's
  //     Crimson Bloom Continuous + Scarlet Burst) — both rows are pressed; one of them has to resemble the cast
  const damage = rows.filter((r) => r.mv && !/(Healing|Shield)$/.test(r.key));
  const pairs: Array<[AppRow, AppRow]> = [];
  for (let i = 0; i < damage.length; i++) for (let j = i + 1; j < damage.length; j++) {
    const a = damage[i], b = damage[j];
    // ...or both rows sit in the cast's own group: Riley's Liberation that carries its 20 Tonic hits as one press since his
    // frame-accurate engine (Ciaccona's Singer's Triple Cadenza = Improvised Symphonic Poem + Symphonic Poem: Tonic)
    if (Math.abs((a.mv as number) + (b.mv as number) - want) < tol
      && (Math.max(sim(name, a), sim(name, b)) >= 0.5 || (pref.length > 0 && a.group === pref[0] && b.group === pref[0]))) pairs.push([a, b]);
  }
  if (pairs.length === 1) return [pairs[0], "sum2", count];
  // 4. ratio: same action, a multiplier the app models elsewhere — never a healing / shield row
  const stage = stageOf(cast);
  const hint = hintOf(name);
  const named = rows.filter((r) => r.mv && !/(Healing|Shield)$/.test(r.key) && (sim(name, r) >= 0.55 || (stage && new RegExp(`stage${stage}(?!\\d)`).test(norm(r.key)) && (hint === null || norm(r.key).includes(hint)))));
  const ordered = named.length ? rankRows(cast, named).ordered : [];
  for (const r of ordered.slice(0, 3)) {
    const q = want / (r.mv as number);
    if (q >= 1.05 && q <= 10) return [r, `mv×${q.toFixed(2)}`, count];
  }
  // 4b. fraction: the app row is an N-tick aggregate and this cast is ONE tick
  const fractionCands = rows.filter((r) => r.mv && sim(name, r) >= 0.6).sort((a, b) => sim(name, b) - sim(name, a)).slice(0, 3);
  for (const r of fractionCands) {
    const n = (r.mv as number) / want;
    if (Math.abs(n - Math.round(n)) < 0.02 && Math.round(n) >= 2 && Math.round(n) <= 40) return [r, `tick/${Math.round(n)}`, count];
  }
  // 5. name only
  const scored = rows.filter((r) => r.mv).sort((a, b) => sim(name, b) - sim(name, a));
  if (scored.length && sim(name, scored[0]) >= 0.7) return [scored[0], "name-only", count];
  return [null, "unmatched", 0];
}

/** Multipliers this kit folds into its MVs, from casts whose name match is strong (pass every loop's casts at once). */
export function knownRatios(casts: Cast[], rows: AppRow[], overrides: Overrides): Set<number> {
  const strong = new Map<number, number>();
  const names = new Map<number, Set<string>>();
  for (const c of casts) {
    if (!c.mv || isStatus(c.name) || c.name.startsWith("Echo - ")) continue;
    const [hit, how] = matchCast(c, rows, overrides);
    if (hit && !Array.isArray(hit) && how.startsWith("mv×")) {
      const r = Math.round(Number(how.slice(3)) * 100) / 100;
      if (!names.has(r)) names.set(r, new Set());
      names.get(r)!.add(c.name);
      if (sim(c.name, hit) >= 0.75) strong.set(r, (strong.get(r) ?? 0) + 1);
    }
  }
  const out = new Set<number>();
  for (const [r, set] of names) if ((strong.get(r) ?? 0) >= 1 || set.size >= 2) out.add(r);
  return out;
}

/** A Basic / Heavy stage cast that is one hit of its stage's N-hit app row: Riley's own single-hit form of a press he
 *  cuts after its first hit (Cantarella's "Basic - Illusion Collapse 3" at 72.57 beside the app's 72.57%*2 Stage 3). */
export function stageFraction(cast: Cast, rows: AppRow[]): [AppRow, number] | null {
  const stage = stageOf(cast);
  const want = cast.mv;
  if (!stage || !want) return null;
  for (const r of rows) {
    if (!r.mv || !new RegExp(`stage${stage}(?!\\d)`).test(norm(r.key))) continue;
    const n = r.mv / want;
    if (Math.round(n) >= 2 && Math.round(n) <= 6 && Math.abs(n - Math.round(n)) < 0.01) return [r, Math.round(n)];
  }
  return null;
}

/** An echo cast landing its lead hit and only some of the repeats the app row counts in full: a row written
 *  `A%+B%*N` cast at A + B×k for k < N (Myriad Snare's "10.20%+0.37%*19", the text's "up to 19" crushes, which
 *  Riley lands as the impact and five crushes, 12.05 — 2026-10-20). Mirrors map_rotations.py's `landed_repeats`. */
export function landedRepeats(cast: Cast, rows: AppRow[]): [AppRow, number, number] | null {
  const want = cast.mv;
  if (!want) return null;
  for (const r of rows) {
    const m = /^([\d.]+)%\+([\d.]+)%\*(\d+)$/.exec(String(r.expr ?? "").replace(/\s/g, ""));
    if (!m || !r.mv) continue;
    const [a, b, n] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const k = Math.round((want - a) / b);
    if (k >= 0 && k < n && Math.abs(a + b * k - want) <= 0.06) return [r, k, n];
  }
  return null;
}

/** One stage of an echo Riley presses in stages, "X 1" .. "X N", where the app has one row for the whole transform
 *  written as its stages' hits ("200.16%*2 + 266.88%": Lampylumen Myriad, his 2026-11-22 kits). -> [row, hits] or null:
 *  the stage is pressed as that row at its share (its MV over the row's), so the N stages add up to one press.
 *  Mirrors map_rotations.py's `echo_stage`. */
export function echoStage(cast: Cast, rows: AppRow[]): [AppRow, number] | null {
  const want = cast.mv;
  if (!want || !/\s\d$/.test(cast.name)) return null;
  for (const r of rows) {
    if (!r.mv) continue;
    const terms = [...String(r.expr ?? "").replace(/\s/g, "").matchAll(/([\d.]+)%(?:\*(\d+))?/g)];
    // the row's hits in order; a stage is one hit or a run of them (Crownless 3 = 100.56 × 2, Thundering Mephis 6 = 189.44 + 31.57)
    const each = terms.flatMap((t) => Array<number>(Number(t[2] ?? 1)).fill(Number(t[1])));
    const runs = each.flatMap((_, i) => each.slice(i).map((__, j) => each.slice(i, i + j + 1).reduce((a, b) => a + b, 0)));
    if (each.length >= 2 && runs.some((v) => Math.abs(v - want) <= 0.06)) return [r, each.length];
  }
  return null;
}

function matchWithRatios(cast: Cast, rows: AppRow[], ratios: Set<number>): [AppRow | null, string | null] {
  const want = cast.mv as number;
  const cands: Array<[AppRow, number]> = [];
  for (const r of rows) {
    if (!r.mv) continue;
    for (const k of ratios) if (Math.abs(r.mv * k - want) < 0.02 * want) cands.push([r, k]);
  }
  if (!cands.length) return [null, null];
  const { ordered } = rankRows(cast, cands.map(([r]) => r));
  const k = cands.find(([r]) => r === ordered[0])![1];
  return [ordered[0], `mv×${k.toFixed(2)}`];
}

/** The app echo an "Echo - X" cast belongs to: by the queuing gear's name (the echo itself) or the cast name. */
export function findEcho(name: string, by: string | null | undefined, echoRows: Record<string, EchoRows>): string | null {
  const base = stripPrefix(name);
  // "Reminiscence: Suhsin (Hsin)", "False Sovereign (Intro)": a form of the one echo
  const cands = [by ?? "", (by ?? "").split(":")[0], base, base.split(":")[0], base.replace(/\s*(Outro|Swap)$/, ""), base.replace(/\s*\([^)]*\)$/, ""),
    // "Lampylumen Myriad 1" .. "3" (2026-11-22): the stages of one transform echo, one app row
    base.replace(/\s*Stage\d$/, "")];
  const keys = new Map<string, string>();
  for (const [k, v] of Object.entries(echoRows)) keys.set(norm(v.name), k);
  for (const k of Object.keys(echoRows)) keys.set(norm(k), k);
  for (const c of cands) {
    let n = norm(c);
    if (!n) continue;
    if (ECHO_ALIASES[n]) n = norm(ECHO_ALIASES[n]);
    const exact = keys.get(n);
    if (exact) return exact;
    const close = new Set<string>();
    for (const [nk, k] of keys) if (n === nk || n.endsWith(nk) || nk.endsWith(n) || (n.length >= 8 && nk.startsWith(n))) close.add(k);
    if (close.size === 1) return [...close][0];
    let best: [string, number] | null = null;
    for (const [nk, k] of keys) {
      const r = ratio(n, nk);
      if (r >= 0.85 && (!best || r > best[1])) best = [k, r];
    }
    if (best) return best[0];
  }
  return null;
}

/** Who each member hands off to in a loop: after a member's Outro, the first cast another member *presses* (not a
 *  triggered or queued follow-up) names the incoming resonator — the one an "incoming Resonator" buff is for. Keyed
 *  by app character key; a member with no Outro in the loop has no entry. 99 % of Riley's loops agree with "the next
 *  Intro"; the rest are quick-swaps where the pressed cast is the right reading. */
export function handoffsOf(hits: Array<{ member: string; enemy: boolean; cast: Cast }>): Record<string, string[]> {
  const loop = hits.filter((h) => !h.enemy);
  const n = loop.length;
  const out: Record<string, Set<string>> = {};
  for (let i = 0; i < n; i++) {
    const c = loop[i].cast;
    if (!(c.cast === "Outro" || /^Outro\b/.test(c.name))) continue;
    for (let k = 1; k < n; k++) {
      const h = loop[(i + k) % n];
      if (h.member === loop[i].member || h.cast.triggered || h.cast.queued) continue;
      (out[appKeyOf(loop[i].member)] ??= new Set()).add(appKeyOf(h.member));
      break;
    }
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, [...v]]));
}

/** Riley revokes Electro Rage in the same hook that fires an Electro Flare tick, so a Flare tick's `held` roster never
 *  carries it — the count is on the "Electro Rage - N Stacks" tick that immediately follows. Copy it onto the Flare
 *  tick (fresh objects; the caller's casts stay as they were). Mirrors map_rotations.attach_rage. */
export function attachRage(casts: Cast[]): Cast[] {
  const out = casts.map((c) => ({ ...c }));
  for (let i = 0; i < out.length; i++) {
    if (!out[i].name.startsWith("Electro Flare - ")) continue;
    const m = i + 1 < out.length ? RAGE_RE.exec(out[i + 1].name) : null;
    if (m) out[i].held = { ...(out[i].held ?? {}), electroRage: Number(m[1]) };
  }
  return out;
}

export const emptyReport = (): MapReport => ({ methods: {}, unmatched: [], review: [], skipped: [], status: [], multipliers: [] });

/** The tick rows one mapping accumulates: per app key, how many single ticks were seen and how many ticks the app's
 *  row stands for. Local to one `toActions` call unless the caller hands one in — the team path maps a loop one hit
 *  at a time and keeps one per member across those calls, then settles it with `finishTicks` (map_rotations.py's
 *  `defer_ticks` / `finish_ticks`); without that, 31 single Diffusion ticks became 31 full rows instead of ≈ 1. */
export type TickState = Map<string, { ticks: number; n: number; action: MappedAction }>;

/** Settle the tick rows: every N ticks of an app row that is an N-tick aggregate become one press of it. */
export function finishTicks(ticks: TickState, report: MapReport): void {
  for (const [key, t] of ticks) {
    t.action.count = Math.max(1, Math.round(t.ticks / t.n));
    report.skipped.push(`${t.ticks} ticks of ${key} -> ${t.action.count}x the app's ${t.n}-hit row`);
  }
  ticks.clear();
}

/** The action-level buff a cut press carries (map_rotations.CUT_MODIFIER): the calculator multiplies an action's
 *  TotalDamageEndgame in as its own factor, (1 + Total DMG) × (1 + Endgame Total DMG), so the landed share holds
 *  whatever multiplier buffs the kit stacks on the row. A talentModifierMultiply adds to those: Galbrena's Seraphic
 *  Execution 2 (Hellfire Absolution + S6 on it, +145 %) cut to 0.40 dealt 0.76 of the whole press (2026-11-30). */
export const CUT_MODIFIER = "TotalDamageEndgame";

/** Executed casts -> app rotation actions (order 1..n). Mirrors map_rotations.to_actions. With `tickState` the tick
 *  rows are left unsettled in it for the caller's `finishTicks`. */
export function toActions(casts: Cast[], rows: AppRow[], echoRows: Record<string, EchoRows>, overrides: Overrides, report: MapReport, ratios?: Set<number>, tickState?: TickState, fusionBurstCap?: number): MappedAction[] {
  const actions: MappedAction[] = [];
  let order = 0;
  const kitRatios = ratios ?? knownRatios(casts, rows, overrides);
  const ticks: TickState = tickState ?? new Map();
  casts = attachRage(casts); // a whole loop: a Flare tick reads its Rage count off the tick that follows
  const aemeath = rows.some((r) => r.key === "SeraphicDuetBonusDMGPerInstance"); // her rows: Duet-burst handling applies
  // the cap her Duet burst fires at comes from the loop's own ticks; a caller mapping one hit at a time passes it in
  const fbCap = fusionBurstCap ?? fusionBurstCapOf(casts);
  const bump = (how: string): void => {
    const m = how.startsWith("mv×") ? "ratio" : how.startsWith("tick/") ? "tick" : how.startsWith("per-hit") ? "per-hit" : how.startsWith("repeats") ? "repeats" : how;
    report.methods[m] = (report.methods[m] ?? 0) + 1;
  };
  for (const c of casts) {
    const nm = c.name;
    // the break itself is the enemy's ("Tune Break (Auto Generated)", every kit's form of it keeps the name): no app
    // row. A Tune Rupture / Hack / Concord response is cast TuneBreak too since Riley's c37c7f4, but it is a member's
    // own attack the app has a row for (Aemeath's Starburst, Lynae's Spectral Analysis, Mornye's Particle Jet): mapped
    // like any cast, as before c37c7f4
    if (isBreakItself(nm)) { report.skipped.push("Tune Break (enemy row)"); continue; }
    if (nm === DUET_BURST && aemeath) {
      const d = duetBurstOf(c, fbCap);
      if (!d) { report.skipped.push(`${nm} (no run MV)`); continue; }
      order += 1;
      actions.push({
        order, key: "ElementalEffectFusionBurst", type: "negativeStatus", count: c.count,
        buffs: [{ modifier: "talentModifierMultiply", modifierValue: Math.round(d.mult * 10000) / 100 }],
        excludeTeamBuffs: false, excludeWeaponBuffs: false, isDisabled: false, negativeStatusStacks: d.cap, advancedConfig: duetBurstOff(),
      });
      bump("duet-burst");
      report.multipliers.push(`${nm} = ElementalEffectFusionBurst @${d.cap} × ${(1 + d.mult).toFixed(2)} (Fusion Trail / Stardust from the run)`);
      continue;
    }
    if (isStatus(nm)) {
      report.status.push(`${c.count}x ${nm}`);
      const t = TICK_RE.exec(nm);
      if (!t) continue; // Electro Rage ticks, bare status names: nothing to press in the app
      const sub = TICK_SUB[t[1]];
      const stacks = Math.min(Number(t[2]), tickCap(sub));
      // a kit that converts the status has its own row for the tick (Hiyuki's Glacio Bite DMG, a forte row that reads
      // the stack count the same way); everyone else presses the app's generic negative-status action
      const own = rows.find((r) => r.key === `ElementalEffect${sub === "GlacioChafe" ? "GlacioBite" : sub}`) ?? null;
      order += 1;
      const a: MappedAction = { order, key: own?.key ?? `ElementalEffect${sub}`, type: own?.group ?? "negativeStatus", count: c.count, buffs: [], excludeTeamBuffs: false, excludeWeaponBuffs: false, isDisabled: false, negativeStatusStacks: stacks };
      if (sub === "ElectroFlare") a.electroRageStacks = Math.min(c.held?.electroRage ?? 0, 13);
      // Aemeath's own multiplier buffs are per-Duet: keep them off the status's own tick when she presses it
      if (aemeath && sub === "FusionBurst") a.advancedConfig = duetBurstOff();
      bump("status");
      actions.push(a);
      continue;
    }
    if (!c.mv) { report.skipped.push(`${nm} (0 MV)`); continue; }
    // "Echo - Stay tuned" is an unreleased 4-cost echo the app has no entry for; Riley names its forms "Stay tuned 4c" / "Stay tuned 4c (Hsin)" since 2026-09-17
    if (nm.includes("(Cancelled)") || nm.startsWith("Echo - Stay tuned") || nm.startsWith("Utility - ")) { report.skipped.push(nm); continue; }
    if (SET_ATTACKS[nm]) {
      order += 1;
      actions.push({ order, key: SET_ATTACKS[nm], type: "echoSetAttacks", count: c.count, buffs: [], excludeTeamBuffs: false, excludeWeaponBuffs: false, isDisabled: false });
      bump("set");
      continue;
    }
    // a press cut at its cancel frame lands only the hits before it: matched as the whole press (`mvFull`), pressed at
    // the share it landed through an action-level CUT_MODIFIER (a factor of its own; see there)
    let cut = c.mvFull && c.mvFull > c.mv ? c.mv / c.mvFull : null;
    const cm: Cast = cut ? { ...c, mv: c.mvFull! } : c;
    let hit: MatchHit = null;
    let how = "";
    let count = c.count;
    let why = "cut at its cancel frame";
    if (c.cast === "Echo" || nm.startsWith("Echo - ")) {
      const ekey = findEcho(nm, c.by, echoRows);
      if (ekey) {
        [hit, how, count] = matchCast(cm, echoRows[ekey].rows, overrides);
        const lr = hit === null && !cut ? landedRepeats(c, echoRows[ekey].rows) : null;
        if (lr) {
          [hit, how, count, cut] = [lr[0], `repeats${lr[1]}/${lr[2]}`, c.count, c.mv / lr[0].mv!];
          why = `${lr[1]} of its ${lr[2]} repeat hits landed`;
        }
        // a stage that is a whole fraction of the row (Crownless 1 = 1/5, Thundering Mephis 6 = 1/4) reads as a tick first
        const es = (hit === null || how === "name-only" || String(how).startsWith("tick/")) && !cut ? echoStage(c, echoRows[ekey].rows) : null;
        if (es) {
          [hit, how, count, cut] = [es[0], "echo-stage", c.count, c.mv / es[0].mv!];
          why = `one stage of its ${es[1]}-hit transform`;
        }
        if (Array.isArray(hit)) hit = hit.map((r) => ({ ...r, echoKey: ekey }));
        else if (hit) hit = { ...hit, echoKey: ekey };
      } else if (nm.startsWith("Echo - ")) {
        report.unmatched.push(`${nm} (echo not found in app registry)`);
        bump("unmatched");
        continue;
      }
      // else: the resonator's own cast that wuwa_calc types as an Echo cast (Lucilla's "Forte Echo - Oblivion") — the kit's rows
    }
    if (hit === null) {
      [hit, how, count] = matchCast(cm, rows, overrides);
      const sf = hit === null && !cut ? stageFraction(c, rows) : null;
      if (sf) [hit, how, count, cut] = [sf[0], `cut1/${sf[1]}`, c.count, 1 / sf[1]];
      if (kitRatios.size && (hit === null || how === "name-only" || how === "mv-ambiguous" || (how.startsWith("mv×") && !Array.isArray(hit) && !kitRatios.has(Math.round(Number(how.slice(3)) * 100) / 100) && sim(nm, hit) < 0.75))) {
        const [h2, how2] = matchWithRatios(cm, rows, kitRatios);
        if (h2 !== null && how2 !== null) { hit = h2; how = how2; count = c.count; }
      }
    }
    if (Array.isArray(hit)) {
      // two app rows for one cast: press both
      bump("sum2");
      for (const r of hit) {
        order += 1;
        const a: MappedAction = { order, key: r.key, type: r.group, count, buffs: [], excludeTeamBuffs: false, excludeWeaponBuffs: false, isDisabled: false };
        if (r.echoKey) { a.mainEcho = r.echoKey; a.mainEchoRank = 5; }
        actions.push(a);
      }
      continue;
    }
    bump(how);
    if (how === "override-drop") continue;
    if (hit === null) { report.unmatched.push(`${nm} (mv ${c.mv}, ${c.cast}/${c.node}, ${how})`); continue; }
    if (how === "name-only" || how === "mv-ambiguous" || (how.startsWith("mv×") && sim(nm, hit) < 0.75)) report.review.push(`${nm} -> ${hit.key} [${how}]`);
    if (how.startsWith("mv×")) report.multipliers.push(`${nm} = ${hit.key} × ${how.slice(3)}`);
    if (how === "override" && hit.mv && c.mv && Math.abs(c.mv / hit.mv - 1) > 0.01) {
      // the two sides hold other data for this press: the app's row as it is, no multiplier …
      if (overrides[DIFFERS]) (report.differs ??= []).push(`${nm} ${c.mv.toFixed(2)}% → ${hit.key} ${hit.mv.toFixed(2)}%`);
      // … or a hand-mapped cast whose MV the kit multiplies
      else report.multipliers.push(`${nm} = ${hit.key} × ${(c.mv / hit.mv).toFixed(2)}`);
    }
    if (how.startsWith("tick/")) {
      const n = Number(how.split("/")[1]);
      const slot = ticks.get(hit.key);
      if (slot) { slot.ticks += count; continue; }
      order += 1;
      const a: MappedAction = { order, key: hit.key, type: hit.group, count: 1, buffs: [], excludeTeamBuffs: false, excludeWeaponBuffs: false, isDisabled: false };
      ticks.set(hit.key, { ticks: count, n, action: a });
      actions.push(a);
      continue;
    }
    order += 1;
    const a: MappedAction = { order, key: hit.key, type: hit.group, count, buffs: [], excludeTeamBuffs: false, excludeWeaponBuffs: false, isDisabled: false };
    if (hit.echoKey) { a.mainEcho = hit.echoKey; a.mainEchoRank = 5; }
    if (cut) {
      a.buffs = [{ modifier: CUT_MODIFIER, modifierValue: Math.round((cut - 1) * 10000) / 100 }];
      bump("cut");
      report.multipliers.push(`${nm} = ${hit.key} × ${cut.toFixed(2)} (${why})`);
    }
    actions.push(a);
  }
  if (!tickState) finishTicks(ticks, report);
  return actions;
}

// ------------------------------------------------------------- app rows from this app's data

const GROUPS: Record<string, string> = { basicAttacks: "basic", skillAttacks: "skill", liberationAttacks: "liberation", forteCircuitAttacks: "forteCircuit", introAttacks: "intro", outroAttacks: "outro", tuneBreakAttacks: "tuneBreak" };

/** The attack rows of one character, from `getCharByName()`'s data (same walk as the tool's dump). */
export function appRowsOf(charData: Record<string, unknown>): AppRow[] {
  const rows: AppRow[] = [];
  const walk = (node: unknown, group: string): void => {
    if (Array.isArray(node)) { node.forEach((x) => walk(x, group)); return; }
    if (node && typeof node === "object") {
      const n = node as Record<string, unknown>;
      if (typeof n.key === "string" && (n.talents || typeof n.talent === "string")) {
        const lv10 = (n.talents as Record<string, unknown> | undefined)?.["10"] ?? n.talent ?? null;
        rows.push({ group, key: n.key, label: (n.label as string | undefined) ?? (n.name as string | undefined) ?? null, mv: mvOf(lv10) });
        return;
      }
      for (const v of Object.values(n)) walk(v, group);
    }
  };
  for (const [prop, group] of Object.entries(GROUPS)) if (charData[prop]) walk(charData[prop], group);
  return rows;
}

/** Every echo's action rows, from `mainEchoesData`. */
export function echoRowsOf(mainEchoes: Record<string, { name: string; actions?: Array<Record<string, unknown>> }>): Record<string, EchoRows> {
  const out: Record<string, EchoRows> = {};
  for (const [key, e] of Object.entries(mainEchoes)) {
    out[key] = {
      name: e.name,
      rows: (e.actions ?? []).map((a) => {
        const talents = a.talents as Record<string, unknown> | undefined;
        const expr = talents?.["10"] ?? talents?.["5"] ?? null;
        return { group: "echoAttacks", key: String(a.key), label: (a.label as string | undefined) ?? null, mv: mvOf(expr), echoKey: key, expr: expr == null ? null : String(expr) };
      }),
    };
  }
  return out;
}
