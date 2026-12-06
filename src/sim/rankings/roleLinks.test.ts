import { describe, expect, it } from "vitest";
import { legacyRoleHash, markRoles } from "./roleLinks";

// a stand-in for his team list: who leads some team, and at which costs (Lupa only once S6, for the cost rule)
const LEADERS: Record<string, (cost: string) => boolean> = {
  Cartethyia: () => true,
  Phrolova: () => true,
  Lupa: (cost) => cost === "s6r5",
};
// the controller's rule: a bare name only; a build ("PhrolovaR1") is his own r= and reads as written
const leads = (token: string, cost: string): boolean => LEADERS[token]?.(cost) ?? false;
const read = (hash: string): string => legacyRoleHash(hash, leads);

describe("a /rankings link written before Riley's roles (87afee7)", () => {
  it("a bare main DPS becomes m=", () => {
    expect(read("#r=Cartethyia")).toBe("#m=Cartethyia");
    expect(read("#tc=s6r5&r=Cartethyia")).toBe("#m=Cartethyia&tc=s6r5");
  });
  it("a bare support stays r=", () => {
    expect(read("#r=Mornye")).toBe("#r=Mornye");
    expect(read("#tc=mine&r=Verina&sb=m")).toBe("#tc=mine&r=Verina&sb=m");
  });
  it("a resonator who leads and supports reads as the main DPS (rule a)", () => {
    expect(read("#r=Phrolova")).toBe("#m=Phrolova");
  });
  it("the lead is read at the link's own Team Cost", () => {
    expect(read("#r=Lupa")).toBe("#r=Lupa");
    expect(read("#tc=s6r5&r=Lupa")).toBe("#m=Lupa&tc=s6r5");
  });
  it("a Without hides in both roles", () => {
    expect(read("#x=Phrolova")).toBe("#xm=Phrolova&xr=Phrolova");
    expect(read("#tc=mine&r=Mornye&x=Phrolova,Lily")).toBe("#r=Mornye&xm=Phrolova,Lily&xr=Phrolova,Lily&tc=mine");
  });
  it("two names are read one by one", () => {
    expect(read("#r=Cartethyia,Mornye")).toBe("#m=Cartethyia&r=Mornye");
    expect(read("#r=Cartethyia,Phrolova")).toBe("#m=Cartethyia,Phrolova");
  });
  it("a team's names with two who lead: the one who leads the others is the main DPS, the rest subs", () => {
    // Phrolova leads teams with Cantarella beside; Cantarella leads none with Phrolova
    const ledWith = (main: string, others: string[]): number => (main === "Phrolova" && others.includes("Cantarella") ? 3 : 0);
    const both = (token: string, cost: string): boolean => token === "Cantarella" || leads(token, cost);
    expect(legacyRoleHash("#tc=mine&r=Cantarella,Phrolova,Mornye", both, ledWith)).toBe("#m=Phrolova&r=Cantarella,Mornye&tc=mine");
    // no team of either with the others: both stay main DPS (either's teams), as one name each would
    expect(legacyRoleHash("#r=Cartethyia,Phrolova", leads, () => 0)).toBe("#m=Cartethyia,Phrolova");
  });
  it("a name with a build is his own teammate filter (his syncHash writes it) and reads as written", () => {
    expect(read("#tc=s2m&r=PhrolovaS2R1")).toBe("#tc=s2m&r=PhrolovaS2R1");
    expect(read("#r=PhrolovaR1,Cartethyia")).toBe("#m=Cartethyia&r=PhrolovaR1");
  });
  it("an unreleased name (no team of the app's list) stays r=, for the page's own unreleased rule to drop", () => {
    expect(read("#r=Anna")).toBe("#r=Anna");
  });
  it("a link already in roles is read as written", () => {
    expect(read("#m=Cartethyia&r=Phrolova")).toBe("#m=Cartethyia&r=Phrolova");
    expect(read("#r=Phrolova&xr=Lily")).toBe("#r=Phrolova&xr=Lily");
    expect(read("#tc=s6r5")).toBe("#tc=s6r5");
    expect(read("")).toBe("");
  });
  it("plus's mark keeps a teammate r= as written, on every read", () => {
    const chip = markRoles(new URLSearchParams("r=Phrolova"));
    expect(chip.toString()).toBe("r=Phrolova&rl=1");
    expect(read(`#${chip}`)).toBe("#r=Phrolova&rl=1");
    expect(read(read(`#${chip}`))).toBe("#r=Phrolova&rl=1");
    // a link with one of his role params needs no mark
    expect(markRoles(new URLSearchParams("m=Cartethyia&r=Phrolova")).has("rl")).toBe(false);
  });
});
