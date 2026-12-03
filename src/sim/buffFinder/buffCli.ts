// Wuthering Tools+ — `cli -- buffs`: the Team buffs page (/buffs) from an export, for a terminal or an agent. The same
// index, the same fit against a resonator's brief and the same reading of the account as the page; this file only
// resolves the names typed and prints.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { ExportFile } from "../cli/exportShape";
import { characterShortName, isRosterCharacter, weaponDisplayName } from "../display/names";
import { sonataName } from "../echoPlan/catalog";
import { findKit, kitsInApp, type KitsFile } from "../kits/kits";
import { KIT_INDEX_ENTRIES } from "../kits/load";
import { accountKeyOf, roverTwinOf, sameKit } from "../rankings/rileyNames";
import { accountHasOf } from "./buffAccount";
import { EFFECT_GROUPS, buildBuffIndex, effectText, fitOf, fitText, matches, ownedOf, profileOf, rangeNote, sortBuffs, worthOf, type EffectGroup, type FinderBuff, type FinderKind, type OwnedState } from "./buffIndex";

export interface BuffsOptions {
  /** a resonator to hold the list against: a name or a brief's slug */
  for?: string;
  /** one of EFFECT_GROUPS' ids */
  group?: string;
  /** resonator | weapon | set | echo */
  from?: string;
  element?: string;
  mine?: boolean;
  query?: string;
  /** with --for: the buffs reaching less than this share of their damage are counted, not listed */
  minFit?: number;
}

export interface BuffRow {
  id: string;
  kind: FinderKind;
  provider: string;
  name: string;
  group: EffectGroup;
  effects: string[];
  needs: string[];
  owned: OwnedState;
  ownedNote: string;
  /** with --for: the share of their damage the widest effect reaches; null = not known */
  coverage: number | null;
  fit: string | null;
}

export interface BuffsResult {
  for: null | { name: string; element: string; mix: Array<[string, number]>; basis: string };
  total: number;
  rows: BuffRow[];
  /** with --for: buffs that fit by the letter, under the least share */
  faint: number;
}

const KINDS: readonly FinderKind[] = ["resonator", "weapon", "set", "echo"];
const KIND_WORD: Record<FinderKind, string> = { resonator: "kit", weapon: "weapon", set: "5pc set", echo: "echo" };
const OWN_WORD: Record<OwnedState, string> = { have: "have", short: "not yet", none: "-" };

const readKits = (): KitsFile => JSON.parse(readFileSync(fileURLToPath(new URL("../kits/data/kits.json", import.meta.url)), "utf8")) as KitsFile;

export function buffsOf(exp: ExportFile, options: BuffsOptions = {}): BuffsResult {
  const group = options.group ? EFFECT_GROUPS.find((g) => g.id === options.group || g.label.toLowerCase() === options.group!.toLowerCase())?.id : null;
  if (options.group && !group) throw new Error(`--group must be one of ${EFFECT_GROUPS.map((g) => g.id).join(", ")}`);
  const kind = options.from ? KINDS.find((k) => k === options.from) : null;
  if (options.from && !kind) throw new Error(`--from must be one of ${KINDS.join(", ")}`);

  const characters = exp.characters ?? {};
  const accountKey = (key: string): string => accountKeyOf(key, characters);
  const index = buildBuffIndex({ inRoster: isRosterCharacter, twinOf: roverTwinOf });
  const has = accountHasOf(characters, exp.inventory?.echoes, roverTwinOf);

  let who: null | { label: string; profile: ReturnType<typeof profileOf>; out: NonNullable<BuffsResult["for"]> } = null;
  if (options.for) {
    const kits = kitsInApp(KIT_INDEX_ENTRIES, isRosterCharacter);
    const wanted = options.for.trim().toLowerCase();
    const entry = findKit(kits, wanted) ?? kits.find((k) => characterShortName(accountKey(k.appKey)).toLowerCase() === wanted || k.appKey.toLowerCase() === wanted) ?? null;
    if (!entry) throw new Error(`no brief for "${options.for}": --for takes a resonator's name as /kit lists it (xuanling, "xiangli yao")`);
    const file = readKits();
    const mix = file.kits[entry.name]?.mix ?? null;
    const label = characterShortName(accountKey(entry.appKey));
    who = {
      label,
      profile: profileOf(entry.appKey, entry.element, mix),
      out: { name: label, element: entry.element, mix: mix?.types ?? [], basis: `their own hits in their best wuwa_calc team at S6 with R5 weapons, wuwa_calc ${file._meta.wuwaCalcCommit}` },
    };
  }

  const providerName = (b: FinderBuff): string =>
    b.kind === "resonator" ? characterShortName(accountKey(b.providerKey)) : b.kind === "weapon" ? weaponDisplayName(b.providerKey) || b.name : b.kind === "set" ? sonataName(b.providerKey) : b.name;
  const minFit = options.minFit ?? 0.05;
  let faint = 0;
  const kept = index.flatMap((buff) => {
    const provider = providerName(buff);
    if (!matches(buff, { group: group ?? null, element: who ? null : options.element ?? null, kind: kind ?? null, query: options.query ?? "" }, provider)) return [];
    const owned = ownedOf(buff, has, { character: (k) => characterShortName(k) });
    if (options.mine && owned.state !== "have") return [];
    const fit = who ? fitOf(buff, who.profile, sameKit) : null;
    if (who && !fit) return [];
    if (fit && fit.coverage != null && fit.coverage < minFit) {
      faint++;
      return [];
    }
    return [{ buff, provider, owned, fit, worth: worthOf(buff, who?.profile ?? null) }];
  });

  const rows: BuffRow[] = sortBuffs(kept).map(({ buff, provider, owned, fit }) => ({
    id: buff.id,
    kind: buff.kind,
    provider,
    name: buff.name,
    group: group ?? fit?.effect.group ?? EFFECT_GROUPS.find((g) => buff.effects.some((e) => e.group === g.id))?.id ?? "other",
    effects: buff.effects.map((e) => {
      const note = rangeNote(buff, e);
      const only = e.only ? ` · only for ${[...new Set(e.only.map((k) => characterShortName(accountKey(k)) || k))].join(", ")}` : "";
      return `${effectText(e)}${note ? ` (${note})` : ""}${only}`;
    }),
    needs: [buff.sequence ? `S${buff.sequence}` : "", buff.handoff ? "next resonator only" : "", buff.mode ? `${buff.mode} mode` : "", buff.weaponType ? `${buff.weaponType.toLowerCase()} wielder` : ""].filter(Boolean),
    owned: owned.state,
    ownedNote: owned.note,
    coverage: fit ? fit.coverage : null,
    fit: fit && who ? fitText(fit, who.label) : null,
  }));
  return { for: who?.out ?? null, total: index.length, rows, faint };
}

const clip = (s: string, n: number): string => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export function printBuffs(result: BuffsResult, table: (rows: string[][]) => string): void {
  if (result.for) {
    const mix = result.for.mix.map(([t, p]) => `${t} ${p} %`).join(", ");
    console.log(`Team buffs that fit ${result.for.name} (${result.for.element}${mix ? `; their own damage: ${mix}` : ""})`);
    console.log(`  ${result.for.basis}. Their own kit's buffs are left out.`);
  } else console.log(`Team buffs: ${result.rows.length} of ${result.total}`);
  if (!result.rows.length) console.log("  none matches");
  for (const g of EFFECT_GROUPS) {
    const rows = result.rows.filter((r) => r.group === g.id);
    if (!rows.length) continue;
    console.log(`\n${g.label} (${rows.length})`);
    console.log(
      table(
        rows.map((r) => [
          `  ${OWN_WORD[r.owned]}`,
          `${r.provider} (${KIND_WORD[r.kind]})`,
          // a kit has several buffs: which one this is
          r.kind === "resonator" ? clip(r.name.replace(/^(?:Outro Skill|Outro|Inherent Skill|Sequence Node \d|S\d): /, (m) => (/^S|^Seq/.test(m) ? "" : m.startsWith("Outro") ? "Outro: " : "")), 50) : "",
          r.effects.join("; "),
          r.needs.join(", "),
          r.coverage == null ? (result.for ? "reach not known" : "") : r.coverage >= 0.995 ? "all of it" : `${Math.round(r.coverage * 100)} % of it`,
        ]),
      ),
    );
  }
  if (result.faint) console.log(`\n${result.faint} more reach under 5 % of ${result.for?.name ?? "their"} damage (not listed).`);
  console.log("\nhave = on your account (a kit at the sequence it needs, a weapon somebody holds, 5 pieces of a set, an echo). Ordered within a group by what your account has, then by size; an order, not a damage estimate.");
}
