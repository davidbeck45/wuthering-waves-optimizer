import { describe, expect, it } from "vitest";
import { CHARACTER_LINK_IDS, characterLinks } from "./characterLinks";

describe("characterLinks: every plus tool that takes one character", () => {
  it("set up, with a team: every tool, in the shared order, each address naming them", () => {
    const l = characterLinks("Aemeath", true, { team: ["Aemeath", "Chisa", "Denia"] });
    expect(l.map((x) => x.id)).toEqual(CHARACTER_LINK_IDS);
    const to = Object.fromEntries(l.map((x) => [x.id, x.to]));
    expect(to.build).toBe("/build-team?members=Aemeath,Chisa,Denia&only=Aemeath");
    expect(to.rotation).toBe("/rotation#chars=Aemeath,Chisa,Denia");
    expect(to.cost).toBe("/account?focus=Aemeath&section=cost");
    expect(to.weapons).toBe("/weapons?focus=Aemeath");
    expect(to["echo-lab"]).toBe("/echo-lab?tab=reroll&character=Aemeath");
    expect(to.buffs).toBe("/buffs?for=Aemeath");
  });

  it("set up, no full team: no team tools (a team of two or with an empty slot carries nothing)", () => {
    expect(characterLinks("Aemeath", true).map((x) => x.id)).toEqual(["cost", "weapons", "echo-lab", "buffs"]);
    expect(characterLinks("Aemeath", true, { team: ["Aemeath", null, "Chisa"] }).map((x) => x.id)).toEqual(["cost", "weapons", "echo-lab", "buffs"]);
  });

  it("not set up (no weapon): only the Buff finder, which lists what anyone can receive", () => {
    expect(characterLinks("Aemeath", false, { team: ["Aemeath", "Chisa", "Denia"] }).map((x) => x.id)).toEqual(["buffs"]);
  });

  it("omit leaves out what the page already shows", () => {
    expect(characterLinks("Aemeath", true, { omit: ["cost", "buffs"] }).map((x) => x.id)).toEqual(["weapons", "echo-lab"]);
  });

  it("encodes a key that needs it", () => {
    expect(characterLinks("A B", true)[1]!.to).toBe("/weapons?focus=A%20B");
  });
});
