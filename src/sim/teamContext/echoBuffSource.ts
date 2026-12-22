// Wuthering Tools+ — which Sonata Effect, or which main echo, an echo team buff of the calculator comes from
// (`allEchoBuffs`, src/buffs/index.ts), and whether a build wears it. The team derivation, the calculator's Real team
// buffs card, Build my team, the set lab and the Buff finder ask the same question; this is their one answer.
//
// Until version 4.0 all five read it off the buff's picture: the address held "/echoes/sets/" for a set, and the file
// was named by the set's or the echo's key. The 4.0 pictures sit on another host under the game's own file names
// (Vow for Tomorrow is "T_IconElementAttriCureA1"), so those buffs reached nobody. Reminiscence: Denia's picture is
// spelled "ReminiscenseDenia", and that echo's buff never had. The definition's own key says it in every one of these;
// the picture stays the fallback, for a set that holds two buffs under two keys ("FlowerofTingedYearningUnison").
import { resolveCharacterEchoes } from "../../calculator/buildCharacterContext";
import { mainEchoesData } from "../../echoes/index";
import { echoSetLabelMap } from "../../echoes/stats";

export interface EchoBuffLike {
  key: string;
  imageUrl?: string;
}

export type EchoBuffSource = { kind: "set"; key: string } | { kind: "main"; key: string };

const compact = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const pictureName = (url: string | undefined): string => (url ?? "").split("/").pop()?.replace(/\.[a-z0-9]+$/i, "") ?? "";

/** The set or the main echo a buff belongs to; null when neither its key nor its picture names one. */
export function echoBuffSource(def: EchoBuffLike): EchoBuffSource | null {
  if (def.key in echoSetLabelMap) return { kind: "set", key: def.key };
  if (def.key in mainEchoesData) return { kind: "main", key: def.key };
  const picture = pictureName(def.imageUrl);
  if (!picture) return null;
  return (def.imageUrl ?? "").includes("/echoes/sets/") ? { kind: "set", key: picture } : { kind: "main", key: picture };
}

/** Does this build bring the buff: five pieces of its set, or its main echo. */
export function wearsEchoBuff(def: EchoBuffLike, record: Record<string, any> | null | undefined, inventoryEchoes: any[]): boolean {
  const source = echoBuffSource(def);
  if (!source) return false;
  if (source.kind === "set") return resolveCharacterEchoes(record?.echoes ?? {}, inventoryEchoes).filter((echo: any) => echo?.echoSet === source.key).length >= 5;
  const main: string | null = record?.mainEcho?.echo ?? null;
  return Boolean(main) && (main === source.key || compact(main as string) === compact(source.key));
}
