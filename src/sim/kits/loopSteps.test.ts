import { describe, expect, it } from "vitest";
import kitsFile from "./data/kits.json";
import { loopChanges, type KitsFile } from "./kits";
import { castOf, castsText, loopSteps, movementText, movesText, openerText } from "./loopSteps";

const kits = Object.values((kitsFile as unknown as KitsFile).kits);
const text = (casts: string[], echo?: string) => loopSteps(casts, echo).steps.map((s) => [s.press + (s.forte ? " (Forte)" : ""), movesText(s)].filter(Boolean).join(": "));
/** words of the engine's that no player reads: a marker, a resolver, an echo as a press, a variant's own tag */
const INNER_WORDS = /Marker|Resolver|Echo - |\(S\d|Success|\bLib\b|Swap|position \d/;

describe("the loop as steps", () => {
  it("joins the stages of one chain and the presses of one button, and counts what comes twice", () => {
    expect(text(["Basic - Waltz 2 ×2", "Basic - Waltz 3 ×2", "Basic - Waltz: Finale ×2", "Forte Skill - Eclipse ×1", "Skill - Thorncage ×1", "Basic - Waltz 1 ×1"])).toEqual([
      "Basic Attack: Waltz 2 to 3 ×2, Waltz: Finale ×2",
      "Resonance Skill (Forte): Eclipse",
      "Resonance Skill: Thorncage",
      "Basic Attack: Waltz 1",
    ]);
    expect(text(["Basic - Waltz 1 ×1", "Basic - Waltz 2 ×1", "Basic - Waltz 3 ×1", "Basic - Waltz 4 ×2"])).toEqual(["Basic Attack: Waltz 1 to 3, Waltz 4 ×2"]);
    expect(text(["Forte Basic - Slash: Dawn ×1", "Forte Basic - Slash: Dusk ×1"])).toEqual(["Basic Attack (Forte): Slash: Dawn, Dusk"]);
    expect(text(["Basic - Recreation (S6) ×7", "Basic - Recreation (S6 Fail) ×1"])).toEqual(["Basic Attack: Recreation ×8"]);
  });

  it("has one Echo Skill, where the build's own main echo stands, and no markers", () => {
    const casts = ["Echo - X ×1", "Dash Marker ×3", "Skill - A ×1", "Echo - Y 1 ×1", "Jump Marker ×1"];
    expect(text(casts)).toEqual(["Echo Skill", "Resonance Skill: A"]);
    expect(text(casts, "Y")).toEqual(["Resonance Skill: A", "Echo Skill"]);
    expect(movementText(loopSteps(casts))).toBe("The loop also has dashes and jumps between these.");
    expect(movementText(loopSteps(["Skill - A ×1"]))).toBe("");
    expect(text(["Echo - X ×2"])).toEqual(["Echo Skill: ×2"]);
  });

  it("Anna's loop has seven steps and none of the echoes of other builds", () => {
    const anna = kits.find((k) => k.name === "Anna")!.loadouts.find((l) => l.id === "ANNA_RUPTURE")!;
    expect(text(anna.loops["0"]!, anna.pick!.mainEcho)).toEqual([
      "Resonance Skill: Rosette Voracity",
      "Echo Skill",
      "Resonance Liberation: Moonlit Kiss",
      "Resonance Skill (Forte): Pyre of Desire",
      "Resonance Skill: Voracity: Thorncage",
      "Basic Attack: Crescent Moon Waltz 2 to 4",
      "Resonance Skill (Forte): Voracity: Eclipse",
    ]);
  });

  it("every cast of every loop on the shipped table is a press this app can name", () => {
    const unknown = new Set<string>();
    for (const kit of kits)
      for (const l of kit.loadouts)
        for (const cast of [...Object.values(l.loops).flat(), ...l.changes.flatMap((c) => [...c.added, ...c.removed])]) {
          if (!castOf(cast.replace(/ ×\d+$/, ""))) unknown.add(`${kit.name}: ${cast}`);
        }
    expect([...unknown]).toEqual([]);
  });

  it("no brief prints one of the engine's own words, in a loop or in what a sequence changes", () => {
    for (const kit of kits) {
      for (const l of kit.loadouts)
        for (const casts of Object.values(l.loops)) {
          const lines = text(casts, l.pick?.mainEcho);
          expect(lines.length, kit.name).toBeGreaterThan(1);
          for (const line of lines) expect(line, `${kit.name} ${l.id}`).not.toMatch(INNER_WORDS);
          expect(lines.filter((x) => x.startsWith("Echo Skill")).length, kit.name).toBe(casts.some((c) => c.startsWith("Echo - ")) ? 1 : 0);
        }
      for (const c of loopChanges(kit)) for (const d of c.details) expect(d.detail, kit.name).not.toMatch(INNER_WORDS);
    }
  });

  it("says what a sequence adds and drops in the same words", () => {
    expect(castsText(["Dash Marker ×1"])).toBe("");
    expect(castsText(["Basic - Pero, Easy 4 ×1"])).toBe("Basic Attack (Pero, Easy 4)");
    expect(openerText("opener: adds Basic - Form 3 ×1, Basic - Form 4 ×1, drops Skill - Bubble ×1, Jump Marker ×1; first visit: drops Dash Marker ×1")).toBe(
      "opener: adds Basic Attack (Form 3 to 4), drops Resonance Skill (Bubble)",
    );
    expect(openerText("start of combat (position 3): adds Basic - A 1 ×1, Swap ×1")).toBe("start of combat, third on the field: adds Basic Attack (A 1)");
  });
});
