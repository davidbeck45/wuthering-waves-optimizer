// Wuthering Tools+ — which set or main echo an echo team buff belongs to, for every definition the calculator has.
import { describe, expect, it } from "vitest";
import { allEchoBuffs } from "../../buffs/index";
import { mainEchoesData } from "../../echoes/index";
import { echoSetLabelMap } from "../../echoes/stats";
import { echoBuffSource, wearsEchoBuff, type EchoBuffLike } from "./echoBuffSource";

const defs = allEchoBuffs as unknown as EchoBuffLike[];
const def = (key: string): EchoBuffLike => defs.find((d) => d.key === key)!;
const echo = (set: string, i: number) => ({ echoId: `${set}-${i}`, echo: "Hurriclaw", echoSet: set, type: 3, rank: 5, stat: "ATK" });
const pieces = (set: string, n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [i, echo(set, i)]));

describe("echoBuffSource", () => {
  it("names a set or a main echo the calculator knows, for every definition", () => {
    // a picture under a new address, or a key spelled unlike its echo, once left a buff with no wearer in silence
    for (const d of defs) {
      const source = echoBuffSource(d);
      expect(source, d.key).not.toBeNull();
      expect(source!.key in (source!.kind === "set" ? echoSetLabelMap : mainEchoesData), `${d.key} → ${source!.kind} ${source!.key}`).toBe(true);
    }
  });

  it("reads the 4.0 sets by their key: their pictures say nothing about the set", () => {
    for (const key of ["VowforTomorrow", "ThornsofAmbition"]) {
      expect(def(key).imageUrl, key).not.toContain("/echoes/sets/");
      expect(echoBuffSource(def(key))).toEqual({ kind: "set", key });
    }
  });

  it("files a set's second buff, which has a key of its own, under the set its picture names", () => {
    const seconds = defs.filter((d) => !(d.key in echoSetLabelMap) && !(d.key in mainEchoesData));
    expect(seconds.map((d) => d.key)).toEqual(["FlowerofTingedYearningUnison"]);
    expect(echoBuffSource(def("FlowerofTingedYearningUnison"))).toEqual({ kind: "set", key: "FlowerofTingedYearning" });
  });

  it("a buff that names nothing belongs to nothing", () => {
    expect(echoBuffSource({ key: "Nothing" })).toBeNull();
    expect(wearsEchoBuff({ key: "Nothing" }, { echoes: pieces("MoonlitClouds", 5), mainEcho: { echo: "Hurriclaw" } }, [])).toBe(false);
  });
});

describe("wearsEchoBuff", () => {
  it("asks for five pieces of the set", () => {
    expect(wearsEchoBuff(def("ThornsofAmbition"), { echoes: pieces("ThornsofAmbition", 5) }, [])).toBe(true);
    expect(wearsEchoBuff(def("ThornsofAmbition"), { echoes: pieces("ThornsofAmbition", 4) }, [])).toBe(false);
    expect(wearsEchoBuff(def("ThornsofAmbition"), { echoes: pieces("VowforTomorrow", 5) }, [])).toBe(false);
  });

  it("asks for the main echo itself, however its picture is spelled", () => {
    // the picture is "ReminiscenseDenia"; read by it, this echo's buff had never reached anybody
    expect(wearsEchoBuff(def("ReminiscenceDenia"), { mainEcho: { echo: "ReminiscenceDenia" } }, [])).toBe(true);
    expect(wearsEchoBuff(def("Polemos"), { mainEcho: { echo: "Polemos" } }, [])).toBe(true);
    expect(wearsEchoBuff(def("Polemos"), { mainEcho: { echo: "ReminiscenceDenia" } }, [])).toBe(false);
  });

  it("an empty or missing build wears nothing", () => {
    for (const d of defs) for (const record of [null, undefined, {}, { echoes: {}, mainEcho: { echo: null } }]) expect(wearsEchoBuff(d, record, []), d.key).toBe(false);
  });
});
