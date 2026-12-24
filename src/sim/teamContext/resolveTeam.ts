// Wuthering Tools+ — team-aware context resolution for team rotations.
//
// Upstream computes each team slot from that character's stored build, including the *Team Buffs
// panel* selection saved on the character — two teammates picked on the Calculator page, which
// need not be the team's actual members. This resolver rewrites each member's team buffs for the
// team they are actually in:
//   • a panel that already names exactly these teammates is kept verbatim (the user curated it);
//   • otherwise the buffs are derived from what each teammate's own build really provides —
//     their outro / inherent / skill team buffs, sequence-node buffs only when that node is enabled
//     on their build, their weapon's team buff only if they hold that weapon, 5-piece set and
//     main-echo buffs only if equipped — at realistic stacks, with stat-scaled buffs (Shorekeeper's
//     Energy Regen …) fed from the teammate's real stats instead of a typed guess.
// Builds: an explicit per-slot pin wins; else a saved build whose name mentions both teammates is
// used ("Moonlit (Lupa + Galbrena)"); else the active build. A teammate with no build in the account
// still counts as a teammate: their outro / inherent buffs are provided, sequence-node buffs assume S6
// for a 4-star and S0 for a 5-star, and nothing gear-based. Per-action advanced overrides still
// apply on top inside the engine, and `auto: false` is a strict passthrough (upstream behaviour).
// Three rules added 2026-09-15 after the rotation-import audit (every one over-buffed a support):
//   • a provider with Resonance Modes (Aemeath, Denia, Lucilla, Lynae) brings only the mode they are
//     in — a buff bound to another mode by its `stance` or its key suffix (…FusionBurst, …TuneStrain2)
//     is skipped;
//   • a buff worded for "the incoming Resonator" / "the next character" is an outro handoff: when the
//     team's actions say who follows the provider's block in the loop, only that character receives
//     it (a team with no actions keeps the old everyone-gets-it behaviour);
//   • a sequence-node buff is recognised by "Sequence Node N:" or "SN:" in its name (Suisui's
//     "S2: Clouds Pour…" used to leak at S0).
// One more (2026-10-12): a mode's add-on tier — "increased to 20% for Resonators who inflict <the mode's status>"
// (Aemeath's Silent Protection …TuneRuptureShifting / …FusionBurstAppliers) — reaches only a member who inflicts that
// status, i.e. who is in the same status mode themselves (Lynae in Tune Rupture lays Tune Rupture - Shifting, Denia in
// Fusion Burst lays Fusion Burst); everyone else keeps the base tier.
// Two more with version 3.8 (2026-11-16), when Lily's kit, her pistol and her set brought the first of each:
//   • a buff worded for a Resonator who "can trigger Unison Response", "gains Unison or triggers Unison Response",
//     gains it "when they gain Unison" or holds it "while having Unison Boon" reaches only a member whose own kit has
//     that (Hsin in Unison mode, Suoming; Jinhsi gains Unison and answers none). Lily's Silvered Dream ATK, Lullaby's
//     ATK and Flower of Tinged Yearning's Unison rider went to every teammate: up to +59 % ATK nobody could have;
//   • a stack count the team's loop decides is read off the team, not off the buff's cap: Dream Aroma is one stack for
//     each teammate's Intro between Lily's visits (two from her S1, and her own Intro clears them), and Silvered Dream
//     counts the Unison Boon the receiver can hold. Dream Aroma's "Removed when Lily is the incoming Resonator" says
//     when it ends, so it is no Outro handoff: it reaches both teammates.
// Three with version 4.0 (2026-12-22):
//   • Anna's two Resonance Modes, which the calculator does not list (modes.ts): the mode is read off the team's own
//     loop, and Anna's buffs follow it. A buff that starts when its receiver inflicts that mode's Shifting reaches only a
//     member who does;
//   • a set's or a main echo's buff is found by its key, not by its picture (echoBuffSource.ts), and one that grows with
//     a stat (Vow for Tomorrow, Energy Regen) reads the wearer's own, as a kit's and a weapon's already did;
//   • a buff that grows with Off-Tune Buildup Rate over 100% counts what the team's members raise it by: only Mornye
//     does. Denia's Etched Colors had been handed out as if every team held Mornye.
// Pure/async; no Vue. Consumers: Team Rotations pages, /my-rankings, the CLI.
import { CALCULATOR_BASE } from "./calculatorBase";
import { echoBuffSource, wearsEchoBuff } from "./echoBuffSource";
import { ASKS_MODE_SHIFTING, GIVER_SHIFTING, MODE_OF_BUFF, OFF_TUNE_RATE, RECEIVER_SHIFTING, hasUnlistedModes, modesOfKit, shiftingsOf, unlistedModeOnTeam } from "./modes";
import { isTypicalPanel } from "./typicalPanel";
import { teamForAccount } from "../buildTeam/teamForAccount";
import { allEchoBuffs, allWeaponTeamBuffs, buffsByCharacter } from "../../buffs/index";
import {
  buildCharacterCalculationContext,
  resolveTeamEnemyConfig,
  type TeamEnemyConfig,
} from "../../calculator/buildCharacterContext";
import { resolveCharactersForBuild } from "../../calculator/buildOverride";
import { getCharByName, getCharacterRosterDisplayName } from "../../characters/characters";
import { getEffectiveMaxStacks, getRealisticMaxStacks } from "../../characters/effectiveBuffStacks";
import { sequenceOf } from "../account/sequence";
import { isBuffActiveForStance, resolveActiveStance } from "../../calculator/stances";

interface BuffDef {
  key: string;
  name?: string;
  details?: string;
  stance?: string;
  imageUrl?: string;
  hasStacks?: boolean;
  maxStacks?: number;
  realisticMaxStacks?: number;
  alwaysEnabled?: boolean;
  inputBase?: boolean;
  modifierBasedOn?: string | null;
  realisticBaseAttrValue?: number;
  modifiers?: Array<{ modifierValue?: unknown; modifierByRefinement?: Record<string, number> }>;
}

export interface TeamBuffEntry {
  isEnabled: boolean;
  stacks?: number;
  refinement?: string | number;
  baseAttrValue?: number;
}

export interface SkippedBuff {
  key: string;
  from: string;
  reason: string;
}

export interface SlotResolution {
  slot: number;
  characterId: string;
  buildId: string | null;
  buildName: string | null;
  buildSource: "pinned" | "named" | "active";
  teammates: string[];
  /** panel = the character's own Team Buffs selection already named these teammates and was kept */
  buffSource: "panel" | "derived" | "off";
  enabled: string[];
  skipped: SkippedBuff[];
  /** who each derived buff comes from: with two wearers of one weapon or set, the one whose copy counts */
  givenBy?: Record<string, string>;
}

export interface TeamResolution {
  characters: Record<string, any>;
  /** pins and by-name builds are baked into `characters` (each stamped as its record's `activeBuildId`), so these
   *  nulls and the team's own `buildIds` give the engine the same records */
  buildIds: Array<string | null>;
  slots: SlotResolution[];
  auto: boolean;
}

export interface ResolveTeamOptions {
  /** false = upstream behaviour: the stored builds and panels untouched */
  auto?: boolean;
  enemyConfig?: TeamEnemyConfig;
}

export interface TeamLike {
  characterIds: Array<string | null>;
  buildIds?: Array<string | null>;
  enemyConfig?: Record<string, any> | null;
  /** the team's rotation, when known: the order of its blocks says who each member hands off to */
  actions?: Array<{ slot?: number; order?: number; key?: string; type?: string; isDisabled?: boolean }> | null;
  /** who each member hands off to after their Outro, when the import recorded it (src/sim/rankings) — preferred
   *  over the block order, which off-field hits can blur */
  handoffs?: Record<string, string[]> | null;
}

/** A buff worded for the one Resonator who comes in after the provider's Outro. The plural ("incoming Resonators gain…",
 *  Suisui's Floral Epistle tiers) is a window anyone can enter — even when it goes on to hand something to "the incoming
 *  Resonator" of whoever entered (a two-hop pass the whole team ends up holding) — so it stays team-wide.
 *  "The switched-in Resonator's ATK" is Static Mist's wording for the same one member (batch 14's second check: the
 *  weapon's ATK had gone to all three). Bloodbathed is what Anna's Outro hands to that same one member, so a buff for
 *  "Resonators with Bloodbathed" is theirs, and so is the rest of an Outro that "that Resonator" earns. */
const INCOMING_RE = /incoming resonator(?!s)|next character|next resonator(?!s)|resonator switched onto|switched-in resonator(?!s)|resonators? with bloodbathed|outro effect is active, after that resonator/i;
const WINDOW_RE = /incoming resonators/i;
/** When a buff ends is not who gets it: Dream Aroma is "Removed when Lily is the incoming Resonator" and is the whole
 *  team's until then. Read as a handoff it reached only the member who follows Lily, in every imported team. */
const REMOVAL_RE = /\bremoved when [^.]*\./gi;
/** Who is healed is not who is buffed: Verina's Blossom "heals the next character … All characters on nearby teams gain
 *  15% All-Type DMG Deepen". Read as a handoff, her amplify reached only the member who follows her (found 2026-12-03,
 *  when the Team buffs page listed it as "next resonator only"). A buff granted to all in so many words is the team's. */
const ALL_GAIN_RE = /\ball (?:characters|resonators)\b[^.]*\bgain/i;
export const isHandoff = (details: string | undefined): boolean => {
  if (!details) return false;
  const text = plain(details).replace(REMOVAL_RE, "");
  return !WINDOW_RE.test(text) && !ALL_GAIN_RE.test(text) && INCOMING_RE.test(text);
};
const SEQUENCE_RE = /^(?:Sequence Node|S)\s?(\d+):/;

/** What a member's own kit can do with Unison. `gains`: a skill of theirs grants it (Jinhsi's Illuminous Epiphany,
 *  Suoming's Liberation, Hsin's Formshift). `boon`: they answer one (Unison Response) and so hold Unison Boon, which the
 *  app marks with a `UnisonBoon` buff on the kit (the marker `effectiveBuffStacks.ts` reads too). Riley's engine draws
 *  the same line: "Only a Unison Boon reactor can gain Unison Boon at all, so a Jinhsi beside Suoming never holds it". */
export interface UnisonKit {
  gains: boolean;
  boon: boolean;
  /** the Unison Boon stacks the kit holds before anything raises the cap */
  boonStacks: number;
}
const NO_UNISON: UnisonKit = { gains: false, boon: false, boonStacks: 0 };
const plain = (html: string | undefined): string => (html ?? "").replace(/<[^>]+>/g, "");
/** "Jinhsi gains Unison", "grants Hsin Unison", "When Suoming has Unison": the effect itself, not Unison Boon / Response. */
const GAINS_UNISON_RE = /\b(?:gains?|grants? \S+|has) Unison\b(?! Boon| Response)/i;
const KIT_TEXT_GROUPS = ["basicAttacks", "skillAttacks", "liberationAttacks", "forteCircuitAttacks", "introAttacks", "outroAttacks"] as const;
export function unisonKitOf(chosen: any, active: string | null): UnisonKit {
  if (!chosen) return NO_UNISON;
  // a kit with a Resonance Mode named Unison (Hsin) has all of it in that mode only
  const stances: string[] = chosen.basic?.stances ?? [];
  if (stances.includes("Unison") && active !== "Unison") return NO_UNISON;
  const boonDef = ((chosen.buffs ?? []) as BuffDef[]).find((d) => d.key === "UnisonBoon");
  const text = [
    ...KIT_TEXT_GROUPS.map((group) => chosen[group]?.description),
    ...((chosen.buffs ?? []) as BuffDef[]).map((d) => d.details),
  ].map(plain).join(" ");
  return { gains: Boolean(boonDef) || GAINS_UNISON_RE.test(text), boon: Boolean(boonDef), boonStacks: boonDef?.maxStacks ?? 0 };
}
/** The Unison a team buff asks of its receiver, by the game's wording; null for a buff anybody can hold. Only wordings
 *  whose subject is the receiver: Unspoken Rue's "Upon obtaining Unison … Resonators in the team gain" is the wielder's. */
const NEEDS_BOON_RE = /can trigger Unison Response|while having Unison Boon/i;
const NEEDS_UNISON_RE = /gains Unison or triggers Unison Response|when they gain Unison/i;
export function unisonNeed(def: Pick<BuffDef, "details">): "boon" | "unison" | null {
  const text = plain(def.details);
  if (NEEDS_BOON_RE.test(text)) return "boon";
  return NEEDS_UNISON_RE.test(text) ? "unison" : null;
}
/** A buff that counts "each stack of Unison Boon": its stacks are the receiver's, whatever its own cap says. Lily's
 *  Silvered Dream ("each stack of Unison Boon on the team"), and three of Suoming's: Sunken Seal's rider ("an additional
 *  20% for each stack of Unison Boon they have"), her S2 and her S6. A receiver who holds no Unison Boon has no stack to
 *  count: until batch 14 only a buff that also asked for a Unison Response was capped, and Calcharo beside Suoming got
 *  the rider's whole 40 % Electro DMG Bonus. */
const COUNTS_BOON_RE = /each stack of Unison Boon/i;
export const countsUnisonBoon = (def: Pick<BuffDef, "details">): boolean => COUNTS_BOON_RE.test(plain(def.details));

/** Team buffs that stack once per Intro a teammate of the provider casts, and are cleared when the provider comes back
 *  in. Lily's Dream Aroma (game text: "1 stack per Intro Skill cast by a Resonator in the team other than Lily … Removed
 *  when Lily is the incoming Resonator"; her S1 makes it 2 per Intro; her S2 pays crit per stack of it). So the member
 *  who follows her fights on one Intro's worth and the next on two: the cap of 4 is reached at S1 only. */
const INTRO_STACKED: Record<string, { keys: string[]; doubledBy: string; doubledAtSequence: number; effect: string }> = {
  Lily: {
    keys: ["DreamAroma", "SequenceNode2ListenARequiemFromTheDreamCradle"],
    doubledBy: "SequenceNode1LookWhiteFlowersFromTheRuinsOfDreams",
    doubledAtSequence: 1,
    effect: "team numbers only: each teammate's Intro gives two stacks of Dream Aroma instead of one",
  },
};

/** The sequence nodes this resolver reads although their own definition carries no number: the node that doubles an
 *  Intro-stacked buff (Lily's S1). For whoever tells a player which nodes a damage figure reflects: such a node moves
 *  the team's number and nothing on the character's own page. */
export function teamCountedNodes(characterId: string): Array<{ key: string; sequence: number; effect: string }> {
  const rule = INTRO_STACKED[characterId];
  return rule ? [{ key: rule.doubledBy, sequence: rule.doubledAtSequence, effect: rule.effect }] : [];
}

/** Who each member hands off to: the character whose actions follow the end of that member's block in the
 *  loop (cyclic) — the rotation order itself, which is what an Outro's "incoming Resonator" means. Read off the
 *  blocks rather than Outro rows because an Outro with no damage (Mornye's, Lucilla's) is no action in this app.
 *  Empty when the actions are unknown or only one member acts, so the caller keeps the old rule. */
export function outroRecipients(team: TeamLike): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  const ids = team.characterIds ?? [];
  if (team.handoffs && Object.keys(team.handoffs).length) {
    for (const [from, tos] of Object.entries(team.handoffs)) {
      const set = new Set((tos ?? []).filter((to) => to && to !== from && ids.includes(to)));
      if (set.size) out.set(from, set);
    }
    return out;
  }
  const acts = (team.actions ?? []).filter((a) => a && !a.isDisabled && a.slot != null).slice().sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  if (new Set(acts.map((a) => a.slot)).size < 2) return out;
  for (let i = 0; i < acts.length; i++) {
    const next = acts[(i + 1) % acts.length];
    if (next.slot === acts[i].slot) continue;
    const from = ids[acts[i].slot as number];
    const to = ids[next.slot as number];
    if (!from || !to || from === to) continue;
    const set = out.get(from) ?? new Set();
    set.add(to);
    out.set(from, set);
  }
  return out;
}

/** The provider's mode and the modes a buff of theirs may be bound to instead. */
interface ProviderMode {
  active: string | null;
  others: string[];
}
const modeRe = (stance: string): RegExp => new RegExp(`${compact(stance)}(\\d+|appliers?|shifting)?$`, "i");
/** The Resonance Mode a buff's key binds it to, of the modes its provider has; null for a buff of every mode. The
 *  Buff finder names a row's mode by this, the rule `boundToAnotherMode` drops a buff by. */
export function modeOfKey(key: string, stances: readonly string[]): string | null {
  const said = MODE_OF_BUFF[key];
  if (said && stances.includes(said)) return said;
  const k = key.toLowerCase();
  return stances.find((st) => modeRe(st).test(k)) ?? null;
}
/** The status a mode's add-on tier asks its receiver to inflict, read off the key alone ("…Appliers" → the mode's own
 *  status, "…Shifting" → its Shifting); null for a buff that is no add-on tier. `addOnStatus` below is this for the
 *  mode the provider is in. */
export function addOnStatusOfKey(key: string, stance: string): string | null {
  const m = addOnRe(stance).exec(key.toLowerCase());
  if (!m) return null;
  return m[1]!.startsWith("shifting") ? `${stance} - Shifting` : stance;
}
/** A mode's add-on tier: the mode's name plus "Appliers" / "Shifting" at the end of the key. Game text: "The All DMG
 *  Amplification effect is increased to 20% for Resonators who inflict Tune Rupture - Shifting / Fusion Burst" — Riley's
 *  kit upgrades a member's Silent Protection only once that member applies the status themselves
 *  (`appliedByMember(TUNE_RUPTURE_SHIFTING | FUSION_BURST, member)`, vendor/wuwa_calc aemeath.ts). */
const addOnRe = (stance: string): RegExp => new RegExp(`${compact(stance)}(appliers?|shifting)$`, "i");
/** The status a buff asks its receiver to inflict: a mode's add-on tier, or a buff whose text names the Shifting — null
 *  otherwise. A status is laid by the kits whose Resonance Mode carries its name (Tune Rupture - Shifting: Aemeath, Lynae
 *  in Tune Rupture; Fusion Burst: Aemeath, Denia in Fusion Burst — the app's kit text and Riley's engine agree), so the
 *  receiver qualifies by being in that mode, or by a kit without modes that inflicts it (modes.ts `shiftingsOf`). The team's status rows can't say it: a Fusion Burst tick is calculated on whoever is on field, and a
 *  Shifting is no damage row at all. */
function addOnStatus(def: BuffDef, mode: ProviderMode): string | null {
  if (RECEIVER_SHIFTING[def.key]) return `${RECEIVER_SHIFTING[def.key]} - Shifting`;
  if (!mode.active || def.stance) return null;
  if (ASKS_MODE_SHIFTING.has(def.key)) return `${mode.active} - Shifting`;
  const m = addOnRe(mode.active).exec(def.key.toLowerCase());
  if (!m) return null;
  return m[1].startsWith("shifting") ? `${mode.active} - Shifting` : mode.active;
}
/** True when a team buff belongs to one of the provider's modes and it is not the one they are in. */
function boundToAnotherMode(def: BuffDef, mode: ProviderMode): string | null {
  if (!mode.active) return null;
  if (def.stance) return isBuffActiveForStance(def, mode.active) ? null : def.stance;
  const bound = modeOfKey(def.key, [mode.active, ...mode.others]);
  return bound === mode.active ? null : bound;
}

const compact = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const basename = (url: string | undefined): string | null => {
  if (!url) return null;
  const file = url.split("/").pop() ?? "";
  return file.replace(/\.[a-z0-9]+$/i, "") || null;
};

/**
 * The ways a teammate can be written in a build name: the key, the roster display name, or any word of
 * the key with 4+ letters ("Yangyang" or "Xuanling" for YangyangXuanling). Case and punctuation ignored.
 */
function nameTokens(characterId: string): string[] {
  const tokens = new Set<string>([compact(characterId)]);
  const display = getCharacterRosterDisplayName(characterId);
  if (display) tokens.add(compact(display));
  for (const word of characterId.match(/[A-Z][a-z]+/g) ?? []) if (word.length >= 4) tokens.add(compact(word));
  return [...tokens].filter((t) => t.length >= 3);
}

function buildNameMentions(buildName: string, characterId: string): boolean {
  const haystack = compact(buildName);
  return nameTokens(characterId).some((token) => haystack.includes(token));
}

/** Ryan's Optimize team names its Save "<team name> optimizer" (", 2", … after it) and pins it to that team's slot
 *  (ADR 0061: saving touches that team only). A generated team is named after its members, so that name mentions both
 *  teammates, and the by-name rule handed the build to every other unpinned team of the same three: one Save moved
 *  another team's figure 573K → 1.5M (teamOptimizerOnPlus.test.ts, retired with it). Such a build is read through its pin, never by
 *  name. Build my team's "Built for …" names are made for this rule and stay in it; Whole account's "Account plan"
 *  never named teammates. A name the player gives it later is theirs and counts.
 *  Optimize team was retired 2026-11-30 with Ryan's #749; the rule stays for the builds it saved, which accounts still
 *  hold (resolveTeam.test.ts "reads a build Optimize team saved only through its pin"). */
const OPTIMIZE_TEAM_BUILD = /\soptimizer(?: \d+)?$/;

function pickBuild(
  data: Record<string, any>,
  pinned: string | null | undefined,
  teammates: string[],
): { buildId: string | null; buildName: string | null; buildSource: SlotResolution["buildSource"] } {
  const builds: Array<{ id: string; name?: string }> = Array.isArray(data?.builds) ? data.builds : [];
  const nameOf = (id: string | null) => builds.find((b) => b.id === id)?.name ?? null;
  if (pinned && builds.some((b) => b.id === pinned)) return { buildId: pinned, buildName: nameOf(pinned), buildSource: "pinned" };
  if (builds.length > 1 && teammates.length) {
    const named = builds.find((b) => b.name && !OPTIMIZE_TEAM_BUILD.test(b.name) && teammates.every((t) => buildNameMentions(b.name as string, t)));
    if (named) return { buildId: named.id, buildName: named.name ?? null, buildSource: "named" };
  }
  const activeId: string | null = data?.activeBuildId ?? null;
  return { buildId: null, buildName: nameOf(activeId), buildSource: "active" };
}

function sameSet(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((x) => b.includes(x));
}

function statFor(basedOn: string | null | undefined, finalStats: Record<string, any>): number | null {
  const pct = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v * 1000) / 10 : null);
  switch (basedOn) {
    case "Energy Regen":
      return pct(finalStats.energyRegen);
    case "Crit Rate":
      return pct(finalStats.totalCritRate);
    case "Crit DMG":
      return pct(finalStats.totalCritDMG);
    default:
      return null;
  }
}

/** Buffs that pay for Off-Tune Buildup Rate over 100%: Anna's say it as the stat they rest on, Denia's counts it in
 *  stacks (100 is nothing, 150 the cap). */
const OFF_TUNE_STAT = "Off-Tune Buildup Rate";
const OFF_TUNE_STACKS = "InherentSkillEtchedColorsOffTuneBuildupRate";
const restsOnOffTune = (def: BuffDef): boolean => def.modifierBasedOn === OFF_TUNE_STAT || def.key === OFF_TUNE_STACKS;
/** Halo of Starry Radiance pays for all of the rate: "every 1% of Off-Tune Buildup Rate grants a 0.2% ATK increase … up
 *  to 25%", so 20% on a team at 100% and the whole 25% only from 125% on. Its stacks are that rate. */
const OFF_TUNE_FROM_ZERO = "HaloofStarryRadiance";

function entryFor(
  provider: string,
  def: BuffDef,
  providerData: Record<string, any>,
  providerStats: Record<string, any> | null,
  /** the Off-Tune Buildup Rate a member of this team has, % */
  offTuneRate: number,
): TeamBuffEntry {
  const entry: TeamBuffEntry = { isEnabled: true };
  if (def.hasStacks) {
    const cap = getEffectiveMaxStacks(provider, def.key, def.maxStacks, providerData.resonanceChains);
    entry.stacks = getRealisticMaxStacks(cap, def.realisticMaxStacks);
    if (restsOnOffTune(def) || def.key === OFF_TUNE_FROM_ZERO) entry.stacks = Math.min(entry.stacks, offTuneRate);
  }
  if (def.inputBase && def.modifierBasedOn === OFF_TUNE_STAT) {
    entry.baseAttrValue = offTuneRate;
  } else if (def.inputBase) {
    entry.baseAttrValue =
      (providerStats ? statFor(def.modifierBasedOn, providerStats) : null) ?? def.realisticBaseAttrValue ?? 0;
  }
  return entry;
}

const defOfKey = new Map<string, BuffDef>([...(allWeaponTeamBuffs as BuffDef[]), ...(allEchoBuffs as BuffDef[])].map((d) => [d.key, d]));
/** What one copy of a weapon's or a set's buff is worth beside another copy of it: its value at the wearer's Rank, times
 *  its stacks and the stat it reads. "Effects of the same name cannot be stacked": of two copies the larger one counts. */
function worthOf(key: string, entry: TeamBuffEntry): number {
  const first = defOfKey.get(key)?.modifiers?.[0];
  const each = Number(first?.modifierByRefinement?.[String(entry.refinement ?? 1)] ?? first?.modifierValue ?? 1) || 1;
  return each * (entry.stacks ?? 1) * (entry.baseAttrValue ?? 1);
}

/** Everything `provider`'s build actually brings to `receiver`. */
function providedBy(
  provider: string,
  providerData: Record<string, any> | undefined,
  providerStats: Record<string, any> | null,
  inventoryEchoes: any[],
  skipped: SkippedBuff[],
  assumedSequence: number | null,
  mode: ProviderMode,
  /** who the provider's Outro hands off to; null when the team's actions don't say */
  outroTo: Set<string> | null,
  receiver: string,
  /** the receiver's own mode: a mode's add-on tier needs the receiver to inflict that mode's status */
  receiverMode: ProviderMode,
  /** what the receiver's kit can do with Unison: a buff worded for it reaches nobody else */
  receiverUnison: UnisonKit,
  /** the provider's teammates, the receiver among them: each one's Intro is a stack of an Intro-stacked buff */
  teammateCount: number,
  /** out: the keys handed over whose stacks count the receiver's Unison Boon (settled once every provider is in) */
  boonCounted: Map<string, string>,
  /** the Off-Tune Buildup Rate this team's members have, % (100 without anyone who raises it) */
  offTuneRate: number,
): Record<string, TeamBuffEntry> {
  const entries: Record<string, TeamBuffEntry> = {};
  const isSetUp = providerData !== undefined;
  providerData ??= {};
  const chains: Record<string, { isEnabled?: boolean }> = providerData.resonanceChains ?? {};
  const sequence = sequenceOf(providerData);

  const withoutUnison = (def: BuffDef): boolean => {
    const need = unisonNeed(def);
    if (!need || (need === "boon" ? receiverUnison.boon : receiverUnison.gains || receiverUnison.boon)) return false;
    skipped.push({
      key: def.key,
      from: provider,
      reason: need === "boon"
        ? `only for a Resonator who can trigger Unison Response; ${receiver} can't`
        : `only for a Resonator who gains Unison or triggers Unison Response; ${receiver} doesn't`,
    });
    return true;
  };
  const introStacked = INTRO_STACKED[provider];
  /** the Intros the receiver has heard since the provider left: their own when they are next in line, every
   *  teammate's when they are not, or when the team's order is not known (the most the loop reaches) */
  const introStacks = (): number => {
    const doubled = isSetUp ? Boolean(chains[introStacked.doubledBy]?.isEnabled) : (assumedSequence ?? 0) >= introStacked.doubledAtSequence;
    const intros = outroTo?.has(receiver) ? 1 : Math.max(1, teammateCount);
    return intros * (doubled ? 2 : 1);
  };

  for (const def of ((buffsByCharacter as Record<string, BuffDef[]>)[provider] ?? []) as BuffDef[]) {
    const other = boundToAnotherMode(def, mode);
    if (other) {
      skipped.push({ key: def.key, from: provider, reason: `${other} mode; ${provider} is in ${mode.active}` });
      continue;
    }
    const status = addOnStatus(def, mode);
    if (status && !shiftingsOf(receiver, receiverMode.active).includes(status.replace(/ - Shifting$/, ""))) {
      skipped.push({ key: def.key, from: provider, reason: `only for a member who inflicts ${status}; ${receiver} doesn't` });
      continue;
    }
    if (withoutUnison(def)) continue;
    if (offTuneRate <= 100 && restsOnOffTune(def)) {
      skipped.push({ key: def.key, from: provider, reason: "it grows with an Off-Tune Buildup Rate over 100%, and nobody on this team raises it" });
      continue;
    }
    if (outroTo && isHandoff(def.details) && !outroTo.has(receiver)) {
      skipped.push({ key: def.key, from: provider, reason: `outro handoff goes to ${[...outroTo].join(" / ")}` });
      continue;
    }
    const requirement = SEQUENCE_RE.exec(def.name ?? "");
    if (requirement) {
      const needed = Number(requirement[1]);
      const owned = !isSetUp
        ? (assumedSequence ?? 0) >= needed
        : def.key in chains
          ? Boolean(chains[def.key]?.isEnabled)
          : sequence >= needed;
      if (!owned) {
        skipped.push({ key: def.key, from: provider, reason: isSetUp ? `needs S${needed}` : `needs S${needed}, not set up (assumed S${assumedSequence ?? 0})` });
        continue;
      }
    }
    const entry = entryFor(provider, def, providerData, providerStats, offTuneRate);
    if (entry.stacks != null && introStacked?.keys.includes(def.key)) entry.stacks = Math.min(entry.stacks, introStacks());
    if (entry.stacks != null && countsUnisonBoon(def)) boonCounted.set(def.key, provider);
    entries[def.key] = entry;
  }

  const handoffElsewhere = (def: BuffDef): boolean => {
    if (!outroTo || !isHandoff(def.details) || outroTo.has(receiver)) return false;
    skipped.push({ key: def.key, from: provider, reason: `outro handoff goes to ${[...outroTo].join(" / ")}` });
    return true;
  };
  const cannotStart = (def: BuffDef, asks: readonly string[] | undefined, worn: string): boolean => {
    if (!asks || shiftingsOf(provider, mode.active).some((shifting) => asks.includes(shifting))) return false;
    skipped.push({ key: def.key, from: provider, reason: `only from a ${worn} who inflicts ${asks.map((a) => `${a} - Shifting`).join(" or ")}; ${provider} doesn't` });
    return true;
  };
  const weapon: string | null = providerData.weapon ?? null;
  for (const def of allWeaponTeamBuffs as BuffDef[]) {
    const weaponKey = basename(def.imageUrl) ?? compact(def.name ?? "");
    if (weapon && (weaponKey === weapon || compact(weaponKey) === compact(weapon))) {
      if (cannotStart(def, GIVER_SHIFTING[def.key], "wielder") || handoffElsewhere(def) || withoutUnison(def)) continue;
      entries[def.key] = {
        ...entryFor(provider, def, providerData, providerStats, offTuneRate),
        refinement: providerData.weapons?.[weapon]?.refinement ?? 1,
      };
    }
  }

  for (const def of allEchoBuffs as BuffDef[]) {
    if (!wearsEchoBuff(def, providerData, inventoryEchoes)) continue;
    if (cannotStart(def, GIVER_SHIFTING[echoBuffSource(def)?.key ?? ""], "wearer")) continue;
    if (!handoffElsewhere(def) && !withoutUnison(def)) entries[def.key] = entryFor(provider, def, providerData, providerStats, offTuneRate);
  }
  return entries;
}

function needsStats(provider: string, providerData: Record<string, any>, inventoryEchoes: any[]): boolean {
  const defs = ((buffsByCharacter as Record<string, BuffDef[]>)[provider] ?? []) as BuffDef[];
  const weapon: string | null = providerData.weapon ?? null;
  const weaponDefs = (allWeaponTeamBuffs as BuffDef[]).filter((d) => weapon && basename(d.imageUrl) === weapon);
  const fed = (d: BuffDef): boolean => Boolean(d.inputBase) && d.modifierBasedOn !== OFF_TUNE_STAT;
  return [...defs, ...weaponDefs].some(fed) || (allEchoBuffs as BuffDef[]).some((d) => fed(d) && wearsEchoBuff(d, providerData, inventoryEchoes));
}

/** The Off-Tune Buildup Rate a team's members have: 100% and what its kits raise it by (modes.ts `OFF_TUNE_RATE`). */
function offTuneRateOf(members: readonly string[], records: Record<string, any>): number {
  let rate = 100;
  for (const id of members) {
    const raises = OFF_TUNE_RATE[id];
    if (!raises) continue;
    rate += raises.rate;
    if (records[id]?.resonanceChains?.[raises.sequence.key]?.isEnabled) rate += raises.sequence.rate;
  }
  return rate;
}

/** One slot's build as a team runs it. */
export type SlotBuild = Pick<SlotResolution, "slot" | "characterId" | "buildId" | "buildName" | "buildSource">;

/**
 * The builds a team runs, baked into the records and nothing else: a slot's pin, else (team buffs on) a saved build
 * named after both teammates, else the active build. `auto: false` reads pins only, as the engine does with the team's
 * own `buildIds`. Sync, and no team buffs: what a caller needs that only asks "which build does this slot wear" — the
 * wuwa_calc account of a saved team (rileyAccountForTeam), the Energy check's ER per slot. `characters` comes back
 * as the same object when every slot runs its active build. A slot names a Rover by the form the account plays.
 */
export function resolveTeamBuilds(
  saved: Pick<TeamLike, "characterIds" | "buildIds">,
  characters: Record<string, any>,
  options: { auto?: boolean } = {},
): { characters: Record<string, any>; slots: SlotBuild[] } {
  const auto = options.auto ?? true;
  const team = teamForAccount(saved, characters);
  const ids = team.characterIds ?? [];
  const pins = team.buildIds ?? [];
  const present = ids.filter((id): id is string => Boolean(id));
  const slots: SlotBuild[] = [];
  let resolved: Record<string, any> = characters ?? {};
  for (let slot = 0; slot < ids.length; slot++) {
    const id = ids[slot];
    if (!id || !characters?.[id]) continue;
    const pick = pickBuild(characters[id], pins[slot], auto ? present.filter((m) => m !== id) : []);
    resolved = resolveCharactersForBuild(resolved, id, pick.buildId);
    // the record now *is* that build: stamped as its active one, so the engine resolving the team's own pin again
    // (calcTeamRotationDamage's buildIds) is a no-op instead of re-applying the stored build over the team buffs below
    if (pick.buildId && resolved[id]?.activeBuildId !== pick.buildId) resolved = { ...resolved, [id]: { ...resolved[id], activeBuildId: pick.buildId } };
    slots.push({ slot, characterId: id, ...pick });
  }
  return { characters: resolved, slots };
}

/**
 * Resolves a team's members for the engine: builds pinned per slot (explicit, then by name, then
 * active) and, in auto mode, each member's team buffs rewritten for the team's real composition. A Rover is found under
 * either form's key; who hands the engine a saved team's members passes `teamForAccount(team, characters)` to both.
 */
export async function resolveTeamCharacters(
  saved: TeamLike,
  characters: Record<string, any>,
  inventoryEchoes: any[],
  options: ResolveTeamOptions = {},
): Promise<TeamResolution> {
  const auto = options.auto ?? true;
  const team = teamForAccount(saved, characters);
  const ids = team.characterIds ?? [];
  const pins = team.buildIds ?? [];
  if (!auto) {
    return {
      characters,
      buildIds: ids.map((_, slot) => pins[slot] ?? null),
      slots: ids.flatMap((id, slot) =>
        id && characters[id]
          ? [{ slot, characterId: id, buildId: pins[slot] ?? null, buildName: null, buildSource: pins[slot] ? "pinned" : "active", teammates: [], buffSource: "off", enabled: [], skipped: [] } as SlotResolution]
          : [],
      ),
      auto: false,
    };
  }

  const present = ids.filter((id): id is string => Boolean(id));

  // 1. builds
  const built = resolveTeamBuilds(team, characters, { auto: true });
  const resolved: Record<string, any> = built.characters;
  const slots: SlotResolution[] = built.slots.map((s) => ({ ...s, teammates: present.filter((m) => m !== s.characterId), buffSource: "derived", enabled: [], skipped: [] }));

  // 2. team buffs, from the build-resolved records
  const enemy = options.enemyConfig ?? resolveTeamEnemyConfig(team.enemyConfig ?? {});
  const statsCache = new Map<string, Promise<Record<string, any> | null>>();
  const statsOf = (id: string): Promise<Record<string, any> | null> => {
    if (!resolved[id] || !needsStats(id, resolved[id], inventoryEchoes)) return Promise.resolve(null);
    let cached = statsCache.get(id);
    if (!cached) {
      cached = buildCharacterCalculationContext(id, resolved, enemy, inventoryEchoes)
        .then((ctx) => ctx.finalStats ?? null)
        .catch(() => null);
      statsCache.set(id, cached);
    }
    return cached;
  };

  // a teammate without a build: a 4-star is assumed S6 (everyone has them), a 5-star S0
  const assumedSequenceOf = async (id: string): Promise<number | null> => {
    if (resolved[id]) return null;
    try {
      const chosen = await getCharByName(id);
      return chosen?.basic?.rarity === 4 ? 6 : 0;
    } catch {
      return 0;
    }
  };

  // the mode each provider is in (their stored stance, else the app's default for the kit; for a kit the app lists no
  // modes for, what the team's own loop says) and their Outro handoffs
  const loopKeysOf = (id: string): string[] =>
    (team.actions ?? []).flatMap((a) => (a && !a.isDisabled && a.key && a.slot != null && ids[a.slot] === id ? [a.key] : []));
  const kitCache = new Map<string, Promise<{ mode: ProviderMode; unison: UnisonKit }>>();
  const kitOf = (id: string): Promise<{ mode: ProviderMode; unison: UnisonKit }> => {
    let cached = kitCache.get(id);
    if (!cached) {
      cached = getCharByName(id)
        .then(async (chosen: any) => {
          const stances = modesOfKit(id, chosen?.basic?.stances);
          const active = hasUnlistedModes(id) && !chosen?.basic?.stances?.length
            ? unlistedModeOnTeam(id, loopKeysOf(id), await Promise.all(present.filter((m) => m !== id && !hasUnlistedModes(m)).map(async (m) => (await modeOf(m)).active)))
            : resolveActiveStance([...stances], resolved[id]?.activeStance, resolved[id]?.buffs ?? null);
          return { mode: { active, others: stances.filter((st) => st !== active) }, unison: unisonKitOf(chosen, active) };
        })
        .catch(() => ({ mode: { active: null, others: [] }, unison: NO_UNISON }));
      kitCache.set(id, cached);
    }
    return cached;
  };
  const modeOf = (id: string): Promise<ProviderMode> => kitOf(id).then((kit) => kit.mode);
  const handoffs = outroRecipients(team);
  const offTuneRate = offTuneRateOf(present, resolved);

  const out: Record<string, any> = { ...resolved };
  for (const slotInfo of slots) {
    const data = resolved[slotInfo.characterId];
    const panel = data.teamBuffs ?? {};
    const panelPicks = [panel.selectedCharacter1, panel.selectedCharacter2].filter((x): x is string => Boolean(x));
    // a panel Recommended teams' "Use team" wrote, untouched since, is a default, not the player's (typicalPanel.ts)
    if (slotInfo.teammates.length && sameSet(panelPicks, slotInfo.teammates) && !isTypicalPanel(panel)) {
      slotInfo.buffSource = "panel";
      slotInfo.enabled = Object.entries(panel.buffs ?? {})
        .filter(([, v]) => (v as { isEnabled?: boolean })?.isEnabled)
        .map(([k]) => k);
      continue;
    }
    const buffs: Record<string, TeamBuffEntry> = {};
    const givenBy: Record<string, string> = {};
    const unison = (await kitOf(slotInfo.characterId)).unison;
    const boonCounted = new Map<string, string>();
    for (const teammate of slotInfo.teammates) {
      const given = providedBy(
        teammate, resolved[teammate], await statsOf(teammate), inventoryEchoes, slotInfo.skipped, await assumedSequenceOf(teammate),
        await modeOf(teammate), handoffs.get(teammate) ?? null, slotInfo.characterId, await modeOf(slotInfo.characterId),
        unison, present.length - 1, boonCounted, offTuneRate,
      );
      for (const [key, entry] of Object.entries(given)) {
        if (buffs[key] && worthOf(key, buffs[key]!) >= worthOf(key, entry)) continue;
        buffs[key] = entry;
        givenBy[key] = teammate;
      }
    }
    // "each stack of Unison Boon on the team": the stacks this member can hold, with what the team just handed them
    // raising the cap (Hsin's Gleaning Simple Joys, her S6) the way the calculator's own panel counts it
    if (boonCounted.size) {
      // only a kit that answers a Unison Response holds Unison Boon at all: nobody else has a stack to count
      const held = unison.boon ? getEffectiveMaxStacks(slotInfo.characterId, "UnisonBoon", unison.boonStacks, data.resonanceChains, data.buffs, buffs) : 0;
      for (const [key, provider] of boonCounted) {
        const entry = buffs[key];
        if (entry?.stacks == null) continue;
        entry.stacks = Math.min(entry.stacks, held);
        // at no stack the buff is nothing, unless the calculator gives it a base beside its stacks (Suoming's S2)
        if (entry.stacks === 0 && !CALCULATOR_BASE[key]) {
          delete buffs[key];
          slotInfo.skipped.push({ key, from: provider, reason: `counts the Unison Boon stacks its receiver holds; ${slotInfo.characterId} holds none` });
        }
      }
    }
    slotInfo.enabled = Object.keys(buffs);
    slotInfo.givenBy = givenBy;
    // one teammate's copy of a weapon or set that does not count is no news while the other teammate's does. A kit's
    // line stays: Phoebe's and Brant's Outro share a key and are two buffs
    slotInfo.skipped = slotInfo.skipped.filter((s) => !(s.key in buffs && defOfKey.has(s.key)));
    out[slotInfo.characterId] = {
      ...data,
      teamBuffs: {
        ...panel,
        selectedCharacter1: slotInfo.teammates[0] ?? null,
        selectedCharacter2: slotInfo.teammates[1] ?? null,
        buffs,
      },
    };
  }

  return { characters: out, buildIds: ids.map(() => null), slots, auto: true };
}
