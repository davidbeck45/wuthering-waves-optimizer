// Wuthering Tools+: display names for registry keys (the /my-rankings audit found "EverbrightPolestar" and
// "RoverAeroFemale" on screen).
import { describe, expect, it } from "vitest";
import { characterDisplayName, characterMeta, characterShortName, characterSortName, elementColor, isRosterCharacter, roverName, teamLabel, weaponDisplayName, weaponIconUrl, weaponMeta } from "./names";

describe("display names", () => {
  it("names characters the way the pickers do, every Rover form alike", () => {
    expect(characterDisplayName("Aemeath")).toBe("Aemeath");
    expect(characterDisplayName("RoverAeroFemale")).toBe("Rover Aero (Female)");
    expect(characterDisplayName("RoverAeroMale")).toBe("Rover Aero (Male)");
    expect(characterDisplayName("Roverelectrofemale")).toBe("Rover Electro (Female)");
    expect(characterDisplayName("Roverelectromale")).toBe("Rover Electro (Male)");
    expect(characterDisplayName("LuukHerssen")).toBe("Luuk Herssen");
    expect(characterDisplayName("NotACharacter")).toBe("NotACharacter");
    expect(characterDisplayName(null)).toBe("");
    expect(characterShortName("RoverSpectroMale")).toBe("Spectro Rover");
    expect(characterShortName("Roverelectrofemale")).toBe("Electro Rover");
    // the calculator's title: the male form's own data say "RoverAeroFemale"
    expect(roverName("RoverAeroMale")).toBe("Aero Rover");
    expect(roverName("Roverelectromale")).toBe("Electro Rover");
    expect(roverName("Aemeath")).toBeUndefined();
    expect(characterShortName("YangyangXuanling")).toBe("Xuanling");
  });

  it("keeps the Rovers together, under R, in a list sorted by short name", () => {
    const keys = ["Sanhua", "RoverSpectroMale", "Aalto", "RoverAeroFemale", "Qiuyuan", "Encore"];
    expect(keys.sort((a, b) => characterSortName(a).localeCompare(characterSortName(b))).map(characterShortName)).toEqual(["Aalto", "Encore", "Qiuyuan", "Aero Rover", "Spectro Rover", "Sanhua"]);
  });

  it("reads element and rarity, and draws portraits only for roster characters", () => {
    expect(characterMeta("Aemeath")).toMatchObject({ element: "Fusion", rarity: 5 });
    expect(characterMeta("Sanhua")).toMatchObject({ element: "Glacio", rarity: 4 });
    expect(characterMeta("Nobody")).toBeNull();
    expect(elementColor("Havoc")).toMatch(/^#/);
    expect(elementColor(null)).toContain("oklch");
    expect(isRosterCharacter("Aemeath")).toBe(true);
    expect(isRosterCharacter("Suoming")).toBe(true); // released 2026-10 (Ryan #655–#672)
    expect(isRosterCharacter("Lily")).toBe(true); // released with 3.8 (Ryan #685, merged 2026-11-16)
    expect(isRosterCharacter("Nobody")).toBe(false); // a kit the app has no folder for: Lily, until that merge
  });

  it("names weapons from the registry with their rarity and art", () => {
    expect(weaponDisplayName("EverbrightPolestar")).toBe("Everbright Polestar");
    expect(weaponDisplayName("DefiersThorn")).toBe("Defier's Thorn");
    expect(weaponMeta("EverbrightPolestar")).toMatchObject({ rarity: 5, type: "Swords" });
    expect(weaponMeta("Variation")?.rarity).toBe(4);
    expect(weaponDisplayName("SomeNewBlade")).toBe("Some New Blade");
    expect(weaponDisplayName(null)).toBe("");
    expect(weaponIconUrl("RedSpring")).toMatch(/\/weapons\/RedSpring\.png$/);
  });

  it("labels a team the same way on every plus page: main DPS first, short names", () => {
    expect(teamLabel(["Mornye", "Lynae", "Aemeath"], "Aemeath")).toBe("Aemeath · Mornye + Lynae");
    expect(teamLabel(["Mornye", "Lynae", "Aemeath"])).toBe("Mornye · Lynae · Aemeath");
    expect(teamLabel(["Mornye", null, "Aemeath"], "Lynae")).toBe("Mornye · Aemeath");
    expect(teamLabel(["Aemeath"], "Aemeath")).toBe("Aemeath");
    expect(teamLabel(["RoverAeroFemale", "Sanhua", "Cartethyia"], "Cartethyia")).toBe("Cartethyia · Aero Rover + Sanhua");
  });
});
