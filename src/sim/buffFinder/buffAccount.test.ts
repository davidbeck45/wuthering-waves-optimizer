// Wuthering Tools+ — what the Buff finder reads off an account and off a name (buffAccount.ts): the page and
// `cli -- buffs` share these, so a name one of them takes the other takes too.
import { describe, expect, it } from "vitest";
import { roverTwinOf } from "../rankings/rileyNames";
import { accountHasOf, findKitByAnyName, indexOptions, sameResonator, traitsOf } from "./buffAccount";
import { ALL_MODES } from "./kitTraits";

const KITS = [
  { name: "Xiangli Yao", appKey: "XiangliYao" },
  { name: "Aero Rover", appKey: "RoverAeroFemale" },
  { name: "Yangyang (Xuanling)", appKey: "YangyangXuanling" },
  { name: "Verina", appKey: "Verina" },
];
const LABEL: Record<string, string> = { XiangliYao: "Xiangli Yao", RoverAeroFemale: "Rover: Aero", RoverAeroMale: "Rover: Aero", YangyangXuanling: "Xuanling", Verina: "Verina" };
const label = (k: string): string => LABEL[k] ?? k;

describe("findKitByAnyName: the brief a name means", () => {
  it("takes what /kit takes, an app key in any case, a Rover's other gender, and the name the app shows", () => {
    expect(findKitByAnyName(KITS, "verina", label)?.appKey).toBe("Verina");
    expect(findKitByAnyName(KITS, "Xiangli Yao", label)?.appKey).toBe("XiangliYao");
    expect(findKitByAnyName(KITS, "xiangliyao", label)?.appKey).toBe("XiangliYao");
    expect(findKitByAnyName(KITS, "XIANGLIYAO", label)?.appKey).toBe("XiangliYao");
    expect(findKitByAnyName(KITS, "RoverAeroMale", label)?.appKey).toBe("RoverAeroFemale");
    expect(findKitByAnyName(KITS, "roveraeromale", label)?.appKey).toBe("RoverAeroFemale");
    expect(findKitByAnyName(KITS, "rover aero", label)?.appKey).toBe("RoverAeroFemale");
    expect(findKitByAnyName(KITS, "Rover: Aero", label)?.appKey).toBe("RoverAeroFemale");
    expect(findKitByAnyName(KITS, "xuanling", label)?.appKey).toBe("YangyangXuanling");
    expect(findKitByAnyName(KITS, "  Verina  ", label)?.appKey).toBe("Verina");
  });

  it("names nobody for nothing, for a stranger, and for half a name", () => {
    expect(findKitByAnyName(KITS, "", label)).toBeNull();
    expect(findKitByAnyName(KITS, null, label)).toBeNull();
    expect(findKitByAnyName(KITS, undefined, label)).toBeNull();
    expect(findKitByAnyName(KITS, "nobody", label)).toBeNull();
    expect(findKitByAnyName(KITS, "rover", label)).toBeNull();
    expect(findKitByAnyName(KITS, "veri", label)).toBeNull();
    expect(findKitByAnyName(KITS, ".*", label)).toBeNull();
  });
});

describe("sameResonator: whose kit a buff is", () => {
  it("is the same character, a Rover's two genders, and every other Rover form", () => {
    expect(sameResonator("Verina", "Verina")).toBe(true);
    expect(sameResonator("RoverAeroFemale", "RoverAeroMale")).toBe(true);
    expect(sameResonator("RoverAeroFemale", "RoverHavocMale")).toBe(true);
    expect(sameResonator("RoverAeroFemale", "Verina")).toBe(false);
    expect(sameResonator("Verina", "Jinhsi")).toBe(false);
  });
});

describe("accountHasOf: what an account holds", () => {
  // a resonator is on the account when they hold a weapon (accountState.ts `accountCharacterOf`)
  const owned = (weapon = "Variation") => ({ weapon });

  it("an account with nobody and no echo is empty: there is nothing to hold a buff against", () => {
    for (const has of [accountHasOf(null, null, roverTwinOf), accountHasOf({}, [], roverTwinOf), accountHasOf(undefined, undefined)]) {
      expect(has.empty).toBe(true);
      expect(has.rover).toBe(false);
      expect(has.characters.size).toBe(0);
    }
  });

  it("counts echoes by set and by kind, and one echo makes the account not empty", () => {
    const has = accountHasOf({}, [{ echoSet: "Rejuvenating Glow", echo: "Bell-Borne Geochelone" }, { echoSet: "Rejuvenating Glow", echo: "Fallacy of No Return" }, {}], roverTwinOf);
    expect(has.empty).toBe(false);
    expect(has.sets.get("Rejuvenating Glow")).toBe(2);
    expect(has.echoes.get("Fallacy of No Return")).toBe(1);
  });

  it("knows a Rover is on the account, under either gender's key", () => {
    const has = accountHasOf({ RoverAeroMale: owned("EmeraldofGenesis"), Verina: owned(), Unbuilt: {} }, [], roverTwinOf);
    expect(has.characters.has("Unbuilt")).toBe(false);
    expect(has.rover).toBe(true);
    expect(has.empty).toBe(false);
    // the index names the kit by the female key: the male Rover's record answers for it, as one record
    expect(has.characters.get("RoverAeroFemale")).toBe(has.characters.get("RoverAeroMale"));
    const none = accountHasOf({ Verina: owned() }, [], roverTwinOf);
    expect(none.rover).toBe(false);
    expect(none.empty).toBe(false);
  });
});

describe("the index options and a kit's traits", () => {
  it("builds the index with the kits' modes, a Rover once and the roster's gate", () => {
    const opts = indexOptions((k) => k !== "Hidden");
    expect(opts.inRoster!("Hidden")).toBe(false);
    expect(opts.twinOf).toBe(roverTwinOf);
    expect(opts.allModes).toBe(ALL_MODES);
    expect(opts.modesOf!("Lynae")).toEqual(["Tune Rupture", "Tune Strain"]);
  });

  it("answers for a kit with no mode and no Unison", () => {
    expect(traitsOf("Verina")).toEqual({ modes: [], shiftings: [], unison: { gains: false, boon: false } });
    expect(traitsOf("Suoming").unison.boon).toBe(true);
  });
});
